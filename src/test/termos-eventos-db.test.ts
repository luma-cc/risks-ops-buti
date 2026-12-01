// @vitest-environment node
import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
const url = process.env["SUPABASE_DB_URL"];
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(async () => { await sql?.end(); });
const rollback = new Error("rollback");
async function transacao(run: (tx: postgres.TransactionSql) => Promise<void>) {
  if (!sql) throw new Error("Conexão de teste ausente");
  try { await sql.begin(async (tx) => { await run(tx); throw rollback; }); } catch (e) { if (e !== rollback) throw e; }
}
describe.skipIf(!url)("Termos: controles reais no banco", () => {
  it("admin validation and table policies protect processing and parameters; anonymous access is revoked", async () => {
    await transacao(async (tx) => {
      const [func] = await tx`select has_function_privilege('authenticated','public.cotas_admin()','EXECUTE') as autorizado,has_function_privilege('anon','public.cotas_admin()','EXECUTE') as anon`;
      expect(func).toEqual({ autorizado: true, anon: false });
      await tx`insert into public.termos_processamentos(hash,snapshots,eventos,trocas,conferencia) values('teste-transacional-termos','[]','[]','[]','[]')`;
      const registros = await tx`select hash from public.termos_processamentos where hash='teste-transacional-termos'`; expect(registros).toHaveLength(1);
      await tx`insert into public.termos_corretagem_parametros(corretora) values('teste-termos')`;
      const [p] = await tx`select percentual_divisao,vale_vencimento,rebate,custo_b3 from public.termos_corretagem_parametros where corretora='teste-termos'`;
      expect(p?.["percentual_divisao"]).toBeNull(); expect(p?.["vale_vencimento"]).toBeNull(); expect(Number(p?.["custo_b3"])).toBe(0.0908); expect(p?.["rebate"]).toBeNull();
      const [edicao] = await tx`select has_table_privilege('authenticated','public.termos_corretagem_parametros','UPDATE') as ok`; expect(edicao?.["ok"]).toBe(true);
      for (const tabela of ["termos_processamentos", "termos_corretagem_parametros"]) {
        const [g] = await tx`select has_table_privilege('anon',${`public.${tabela}`},'SELECT') as anon,has_table_privilege('authenticated',${`public.${tabela}`},'DELETE') as apagar`;
        expect(g).toEqual({ anon: false, apagar: false });
        const policies = await tx`select qual,with_check from pg_policies where schemaname='public' and tablename=${tabela}`;
        expect(policies.length).toBeGreaterThanOrEqual(2);
        for (const policy of policies) expect(String(policy["qual"] ?? policy["with_check"])).toContain("cotas_admin()");
      }
    });
  });
  it("excludes broker 186 from parameters", async () => {
    let recusado = false;
    try { await transacao(async (tx) => { await tx`insert into public.termos_corretagem_parametros(corretora) values('186')`; }); } catch (e) { recusado = (e as { code?: string }).code === "23514"; }
    expect(recusado).toBe(true);
  });
  it("refuses non-Genial events in Genial batches", async () => {
    let recusado = false;
    try { await transacao(async (tx) => { await tx`insert into public.termos_genial_lotes(inicio,fim,chaves,eventos) values('2026-11-01','2026-11-02',array['teste'], '[{"corretora_cod":"107"}]')`; }); } catch (e) { recusado = (e as { code?: string }).code === "P0001"; }
    expect(recusado).toBe(true);
  });
  it("keeps processing immutable for the application's execution role", async () => {
    let recusado = false;
    try { await transacao(async (tx) => {
      await tx`insert into public.termos_processamentos(hash,snapshots,eventos,trocas,conferencia) values('teste-imutavel-termos','[]','[]','[]','[]')`;
      await tx`update public.termos_processamentos set eventos='[1]' where hash='teste-imutavel-termos'`;
    }); } catch (e) { recusado = ["P0001", "42501"].includes((e as { code?: string }).code ?? ""); }
    expect(recusado).toBe(true);
  });
});