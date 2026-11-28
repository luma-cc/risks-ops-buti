import { queryOptions } from "@tanstack/react-query";
import { DATA_TERMOS } from "@/config/dados";
// Termos data is pre-computed in JSON; the app only filters, sorts and formats.

export interface Faixa { id: string; rotulo: string; ate_dias: number | null }
export interface Celula { valor: number; contratos: number }
export interface Entrada { data_operacao: string; preco_spot: number | null }
export interface Contrato {
  contrato: string; fundo: string; corretora: number | string; ativo: string; vencimento: string; dias: number;
  faixa: string; cor: "curto" | "longo"; qtd: number; preco: number; valor: number;
  entrada: Entrada | null; origem: string;
}
export interface Vencimento { vencimento: string; dias: number; valor: number; contratos: number; por_fundo: Record<string, number> }
export interface ALiquidar { data_operacao: string; ativo: string; corretora: number | string; preco: number; qtd_restante: number; vencimento: string; preco_spot: number | null; liquidacao: string }
export interface EmAberto {
  data_ref: string; limite_cor_dias: number; faixas: Faixa[]; fundos: string[]; contratos: Contrato[];
  por_faixa: Record<string, Record<string, Celula>>; por_vencimento: Vencimento[]; a_liquidar: ALiquidar[];
  totais: { valor: number; contratos: number; sem_entrada: number };
}
export const ARQUIVOS_TERMOS = ["manifest.json", "em_aberto.json", "eventos.json", "entradas.json"] as const;

const url = (c: string) => {
  const b = import.meta.env.BASE_URL || "/";
  return `${b.endsWith("/") ? b : `${b}/`}${DATA_TERMOS.replace(/^\/+|\/+$/g, "")}/${c}`;
};
export async function carregarTermos(arquivo: string): Promise<unknown> {
  const r = await fetch(url(arquivo));
  if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) throw new Error(`Arquivo não encontrado: ${arquivo}`);
  return r.json();
}
export const termosQuery = (arquivo: (typeof ARQUIVOS_TERMOS)[number]) =>
  queryOptions({ queryKey: ["termos", arquivo], queryFn: () => carregarTermos(arquivo), staleTime: 300_000, retry: false });

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const preco = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const limpo = (s: string) => s.replace(/\u00a0/g, " ");
export const fmtBRL = (v: number | null | undefined) => (v == null ? "—" : limpo(brl.format(Object.is(Math.round(v * 100), -0) ? 0 : v)));
export const fmtQtd = (v: number | null | undefined) => (v == null ? "—" : inteiro.format(v));
export const fmtPreco = (v: number | null | undefined) => (v == null ? "—" : preco.format(v));
/** "AAAA-MM-DD" → "dd/mm/aaaa" by string parsing (no Date, so no timezone shift). */
export function fmtData(s: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
}
/** Short-term colour: days up to the limit (inclusive). A range with no upper bound is long. */
export const ehCurto = (dias: number | null | undefined, limite: number) => dias != null && dias <= limite;
