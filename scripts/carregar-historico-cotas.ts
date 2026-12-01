import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { lerCargaHist } from "../src/lib/cotas-historico";

const [arquivoHist, arquivoIndices] = process.argv.slice(2);
const url = process.env["SUPABASE_DB_URL"];
if (!arquivoHist || !arquivoIndices || !url) throw new Error("Informe os dois CSVs e a conexão de dados gerenciada.");
const textoHist = await readFile(arquivoHist, "utf8");
const ignoradas = textoHist.split(/\r?\n/).slice(1).filter((linha) => linha.split(";")[1]?.toLowerCase() === "long_biased_fiax").length;
if (ignoradas) console.warn(`${ignoradas} linhas Long_Biased_FIAx ignoradas: ex-master incorporado; o fundo correto é Long_Biased_FIA.`);
const cargas = [lerCargaHist(textoHist), lerCargaHist(await readFile(arquivoIndices, "utf8"), true)];
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  for (const [i, rows] of cargas.entries()) {
    const tabela = i === 0 ? "cotas_hist_excel" : "indices";
    const contagens: Record<string, number> = {};
    for (let offset = 0; offset < rows.length; offset += 1000) {
      const lote = rows.slice(offset, offset + 1000);
      const inseridas = await sql`insert into public.${sql(tabela)} ${sql(lote)} on conflict do nothing returning *`;
      for (const row of inseridas) {
        const codigo = i === 0 ? String(row["cod_carteira"]) : "Índices";
        contagens[codigo] = (contagens[codigo] ?? 0) + 1;
      }
      console.log(`${tabela}: lote ${Math.floor(offset / 1000) + 1}, ${inseridas.length} linhas novas`);
    }
    console.log(JSON.stringify({ tabela, linhasArquivo: rows.length, inseridas: contagens }));
  }
} finally { await sql.end(); }