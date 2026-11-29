// Termos → Alocação: pure helpers. Data is pre-computed in public/data/termos/alocacao.json; the app only picks a combo.
export interface FundoTermo { fundo: string; pl: number | null }
export interface FundoBoleta { fundo: string; nome_boleta: string; conta: number | string }
export interface LinhaAlocacao { ativo: string; lado: string; quantidade: number; preco: number; corretora: number | string; tipo?: string }
export interface Ajuste { ativo_base?: string; ativo?: string; fundo: string; linha: number; delta: number }
export interface ChecksCombo { inteiros: boolean; soma: boolean; espelho: boolean; ajustes?: Ajuste[]; descasamentos?: unknown[] }
export interface Combo { pesos?: Record<string, number>; qtd: (number | null)[][]; checks: ChecksCombo }
export interface Alocacao {
  data_alocacao: string; pl_data: string; resumo?: { linhas?: number; linhas_termo?: number };
  fundos_termo: FundoTermo[]; fundos_boleta: FundoBoleta[]; linhas: LinhaAlocacao[]; combos: Record<string, Combo>;
}

/** Finds the combo whose key's fund set ("A+B") equals the selected set; never builds the key. */
export function escolherCombo(combos: Record<string, Combo> | null | undefined, marcados: string[]): { chave: string; combo: Combo } | null {
  if (!marcados.length || !combos) return null;
  const alvo = new Set(marcados);
  for (const [chave, combo] of Object.entries(combos)) {
    const s = new Set(chave.split("+").map((x) => x.trim()).filter(Boolean));
    if (s.size === alvo.size && [...s].every((f) => alvo.has(f))) return { chave, combo };
  }
  return null;
}

/** Accepts "20", "-12,5"; null when not a number in [-100, 100]. */
export function lerDevolucao(txt: string): number | null {
  const t = txt.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t);
  return v >= -100 && v <= 100 ? v : null;
}
/** Repasse especial = 100 − ((1 − r) / 1,1), r = percentual / 100. */
export const repasseEspecial = (pct: number) => 100 - (1 - pct / 100) / 1.1;
export const fmtRepasse = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

export const checksOk = (c: ChecksCombo | null | undefined) => !!c && c.inteiros && c.soma && c.espelho;
export const podeBaixar = (combo: Combo | null | undefined, devolucao: number | null) => !!combo && devolucao != null && Number.isFinite(devolucao) && devolucao >= -100 && devolucao <= 100 && checksOk(combo.checks);

const isoParaData = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const [, ano, mes, dia] = m ?? [];
  return ano && mes && dia ? new Date(Date.UTC(+ano, +mes - 1, +dia)) : null;
};
export const nomeArquivoAlocacao = (data: string) => `${data.slice(0, 10).replace(/-/g, "")}_alocacao_termos.xlsx`;

export type Celula = string | number | Date | null;
/** Rows of the "Alocacao" sheet: row 1 date + nome_boleta, row 2 headers + conta, then one row per line. */
export function linhasBoleta(a: Alocacao, combo: Combo, devolucao: number, marcados: string[]): Celula[][] {
  const fb = a.fundos_boleta ?? [];
  const idxTermo = fb.map((b) => marcados.includes(b.fundo) ? a.fundos_termo.findIndex((f) => f.fundo === b.fundo) : -1);
  const rep = repasseEspecial(devolucao);
  const r1: Celula[] = [isoParaData(a.data_alocacao), null, null, null, null, null, ...fb.map((b) => b.nome_boleta)];
  const r2: Celula[] = ["ATIVO", "LADO (C/V)", "QUANTIDADE", "PRECO", "COD.CORRETORA", "REPASSE ESPECIAL", ...fb.map((b) => (typeof b.conta === "number" ? b.conta : Number(b.conta)))];
  const corpo = a.linhas.map((l, i): Celula[] => [
    l.ativo, l.lado, l.quantidade, l.preco, String(l.corretora), rep,
    ...idxTermo.map((j) => (j < 0 ? null : (combo.qtd[i]?.[j] ?? null))),
  ]);
  return [r1, r2, ...corpo];
}
