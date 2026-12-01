import { lerAbasXlsx } from "./cotas-mrd-xlsx.server";
import { lerAbaIndices, lerAbaSelic, mapearIndices, type Apelido, type FundoCadastro, type LinhaSelic, type Mapeamento } from "./cotas-mrd";

export interface ResultadoMrd extends Mapeamento { selic: LinhaSelic[]; erros: string[]; linhasIndices: number }
/** Reads mrd.xlsx bytes: a rejected tab contributes no rows and reports its message; the other tab still loads. */
export async function processarMrd(bytes: Uint8Array, apelidos: readonly Apelido[], fundos: readonly FundoCadastro[]): Promise<ResultadoMrd> {
  const abas = await lerAbasXlsx(bytes, ["indices", "selic"]);
  const erros: string[] = [];
  const r: ResultadoMrd = { indices: [], cotas: [], naoMapeados: [], avisos: [], selic: [], erros, linhasIndices: 0 };
  const gi = abas.get("indices");
  if (!gi) erros.push('Aba "indices" não encontrada.');
  else { const li = lerAbaIndices(gi); if (li.ok) { Object.assign(r, mapearIndices(li.linhas, apelidos, fundos)); r.linhasIndices = li.linhas.length; } else erros.push(li.erro); }
  const gs = abas.get("selic");
  if (!gs) erros.push('Aba "selic" não encontrada.');
  else { const ls = lerAbaSelic(gs); if (ls.ok) r.selic = ls.linhas; else erros.push(ls.erro); }
  return r;
}
