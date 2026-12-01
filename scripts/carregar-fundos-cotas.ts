import ExcelJS from "exceljs";
import postgres from "postgres";
import { lerCadastroSupport } from "../src/lib/cotas-fundos";

const [arquivo] = process.argv.slice(2);
const url = process.env["SUPABASE_DB_URL"];
if (!arquivo || !url) throw new Error("Informe o base_laminas_hist.xlsx e a conexão de dados gerenciada.");
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(arquivo);
const support = workbook.getWorksheet("support");
if (!support) throw new Error('Planilha sem a aba "support".');
const linhas = support.getRows(1, support.rowCount).map((row) => Array.isArray(row.values) ? row.values.slice(1) : []);
const { fundos, ignorados } = lerCadastroSupport(linhas);
if (!fundos.length) throw new Error("Support sem fundos para carregar.");
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const agora = new Date().toISOString();
  await sql.begin(async (tx) => {
    for (const f of fundos) {
      await tx`insert into public.fundos ${tx({ ...f, atualizado_em: agora })}
        on conflict (cod_carteira) do update set ${tx({ ...f, atualizado_em: agora })}`;
    }
  });
  console.log(JSON.stringify({ fundos: fundos.length, ativos: fundos.filter((f) => f.cod_arquivo).length, inativos: fundos.filter((f) => !f.cod_arquivo).length, semCodQuantum: fundos.filter((f) => !f.cod_quantum).map((f) => f.cod_carteira), administradoresPreenchidos: fundos.filter((f) => f.administrador).length, exMasterIgnorado: ignorados }));
} finally { await sql.end(); }
