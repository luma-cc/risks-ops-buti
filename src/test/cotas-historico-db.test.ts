// @vitest-environment node
import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
const url = process.env["SUPABASE_DB_URL"];
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
const rollback = new Error("Rollback de teste");
afterAll(async () => { await sql?.end(); });
async function transacao(run: (tx: postgres.TransactionSql) => Promise<void>) {
  if (!sql) throw new Error("Conexão de teste ausente.");
  try { await sql.begin(async (tx) => { await run(tx); throw rollback; }); }
  catch (e) { if (e !== rollback) throw e; }
}
describe.skipIf(!url)("Histórico — regras no banco, com rollback", () => {
  it("carga idempotente, XML preserva fluxos, nova versão prevalece e guarda diferenças", async () => {
    await transacao(async (tx) => {
      const [f] = await tx`select id,cnpj,cod_carteira from public.fundos where cod_carteira='PLUS_CP_RF'`;
      if (!f) throw new Error("Cadastro de teste ausente.");
      const data = "1900-01-02", codigo = String(f["cod_carteira"]);
      await tx`insert into public.cotas_hist_excel(data,cod_carteira,captacao,resgate,pl,qtd_cotas,cota) values(${data},${codigo},500,200,1000,null,1) on conflict do nothing`;
      const duplicado = await tx`insert into public.cotas_hist_excel(data,cod_carteira,captacao,resgate,pl,qtd_cotas,cota) values(${data},${codigo},500,200,1000,null,1) on conflict do nothing returning data`;
      expect(duplicado).toHaveLength(0);
      const [original] = await tx`select qtd_cotas from public.cotas_hist where data=${data} and cod_carteira=${codigo}`;
      expect(original?.["qtd_cotas"]).toBeNull();
      for (const versao of [1, 2]) {
        const hash = String(versao).padStart(64, "0");
        await tx`insert into public.cotas_versoes(fundo_id,data,dtposicao,cnpj,nome,valorcota,quantidade,patliq,valorativos,valorreceber,valorpagar,vlcotasemitir,vlcotasresgatar,hash,xml_path,versao,alertas,importado_por,origem,data_pasta)
        values(${f["id"]},${data},'19000102',${f["cnpj"]},${codigo},${versao + 1},600,${(versao + 1) * 600},1200,0,0,99999,88888,${hash},${`${f["id"]}/${data}/${hash}.xml`},${versao},'[]'::jsonb,'00000000-0000-0000-0000-000000000001','manual',${data})`;
      }
      const [atual] = await tx`select * from public.cotas_hist where data=${data} and cod_carteira=${codigo}`;
      expect(Number(atual?.["cota"])).toBe(3);
      expect(Number(atual?.["qtd_cotas"])).toBe(600);
      expect(Number(atual?.["pl"])).toBe(1800);
      expect(Number(atual?.["captacao"])).toBe(500);
      expect(Number(atual?.["resgate"])).toBe(200);
      expect(atual?.["origem"]).toBe("XML");
      expect(atual?.["xml_versao"]).toBe(2);
      const [base] = await tx`select cota,qtd_cotas from public.cotas_hist_excel where data=${data} and cod_carteira=${codigo}`;
      expect(Number(base?.["cota"])).toBe(1);
      expect(base?.["qtd_cotas"]).toBeNull();
      const conf = await tx`select * from public.cotas_hist_conferencias where data=${data} and cod_carteira=${codigo} order by xml_versao`;
      expect(conf).toHaveLength(2);
      expect(Number(conf[1]?.["diferenca_pl"])).toBe(800);
      expect(conf[1]?.["diferenca_qtd_cotas"]).toBeNull();
      expect(conf[1]?.["divergente"]).toBe(true);
    });
  });
  it("as cinco leituras exigem papel administrativo e não permitem escrita autenticada", async () => {
    await transacao(async (tx) => {
      for (const tabela of ["cotas_hist", "cotas_hist_excel", "indices", "cotas_hist_consulta", "cotas_hist_conferencias"]) {
        const [grant] = await tx`select has_table_privilege('authenticated',${`public.${tabela}`},'SELECT') as leitura,has_table_privilege('authenticated',${`public.${tabela}`},'INSERT') as escrita,has_table_privilege('anon',${`public.${tabela}`},'SELECT') as anon`;
        expect(grant).toEqual({ leitura: true, escrita: false, anon: false });
        if (tabela !== "cotas_hist_consulta") {
          const [policy] = await tx`select qual,roles from pg_policies where schemaname='public' and tablename=${tabela}`;
          expect(policy?.["qual"]).toMatch(/^(\( SELECT )?cotas_admin\(\)( AS cotas_admin\))?$/);
          expect(policy?.["roles"]).toEqual(["authenticated"]);
        }
      }
      const [view] = await tx`select reloptions from pg_class where oid='public.cotas_hist_consulta'::regclass`;
      expect(view?.["reloptions"]).toContain("security_invoker=true");
    });
  });
});