// @vitest-environment node
import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
const url = process.env["SUPABASE_DB_URL"];
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
const rollback = new Error("Rollback do cadastro de teste");
afterAll(async () => { await sql?.end(); });
async function transacao(run: (tx: postgres.TransactionSql) => Promise<void>) {
  if (!sql) throw new Error("Conexão de teste ausente.");
  try { await sql.begin(async tx => { await run(tx); throw rollback; }); }
  catch (e) { if (e !== rollback) throw e; }
}
describe.skipIf(!url)("Cadastro — recarga confirmada com rollback", () => {
  it("recusa execução do agente de importação e não concede execução anônima", async () => {
    await transacao(async tx => {
      await tx`select set_config('request.jwt.claims','{}',true)`;
      await expect(tx.savepoint(async t => { await t`select public.cadastro_recarregar('[]'::jsonb,null)`; })).rejects.toThrow("permission denied");
      const [grants] = await tx`select has_function_privilege('anon','public.cadastro_recarregar(jsonb,timestamptz)','EXECUTE') as anon, has_function_privilege('authenticated','public.cadastro_recarregar(jsonb,timestamptz)','EXECUTE') as autenticado`;
      expect(grants).toEqual({ anon: false, autenticado: true });
    });
  });
});
