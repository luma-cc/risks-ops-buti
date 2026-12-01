import { queryOptions } from "@tanstack/react-query";
import { DATA_TERMOS } from "@/config/dados";
// Termos data is pre-computed in JSON; the app only filters, sorts and formats.

export interface Faixa { id: string; rotulo: string; ate_dias: number | null }
export interface Celula { valor: number; contratos: number }
export interface Entrada { data_operacao: string; preco_spot: number | null }
export interface Contrato {
  contrato: string; fundo: string; corretora: number | string; corretora_nome?: string | null; ativo: string; vencimento: string; dias: number;
  faixa: string; cor: "curto" | "longo"; qtd: number; preco: number; valor: number;
  entrada: Entrada | null; origem: string;
}
export interface Vencimento { vencimento: string; dias: number; valor: number; contratos: number; por_fundo: Record<string, number> }
export interface ALiquidar { data_operacao: string; ativo: string; corretora: number | string; corretora_nome?: string | null; preco: number; qtd_restante: number; vencimento: string; preco_spot: number | null; liquidacao: string }
export interface EmAberto {
  data_ref: string; limite_cor_dias: number; faixas: Faixa[]; fundos: string[]; contratos: Contrato[];
  por_faixa: Record<string, Record<string, Celula>>; por_vencimento: Vencimento[]; a_liquidar: ALiquidar[];
  totais: { valor: number; contratos: number; sem_entrada: number; a_investigar?: number };
}
export const ARQUIVOS_TERMOS = ["manifest.json", "em_aberto.json", "eventos.json", "entradas.json", "alocacao.json"] as const;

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

export interface Evento {
  data: string; tipo: string; fundo: string; corretora: number | string; corretora_nome?: string | null; ativo: string; vencimento: string;
  qtd: number | null; valor: number | null; contratos: number | null; fonte: string; aproximada: boolean;
  data_anterior?: string; data_snapshot?: string; estado?: string; contrato?: string; contrato_original?: string | undefined; legado?: string | null;
}
export interface Eventos { consolidado: Evento[]; ultimo_evento?: string | null }
export interface EntradaBase {
  id: string; data_operacao: string; fundo: string; ativo: string; vencimento: string; qtd: number | null; qtd_aberta: number | null;
  preco_termo: number | null; preco_spot: number | null; status: string; status_fonte: string; data_evento: string | null;
}
export interface Entradas { data_ref: string; ordem_status?: string[]; entradas: EntradaBase[]; por_status: Record<string, number> }
export const TIPOS_EVENTO = ["Vencimento", "Antecipação total", "Antecipação parcial"] as const;
/** Plural display label for a status (cards and filter options only; data values and row badges stay singular). */
export const ROTULO_STATUS_PLURAL: Record<string, string> = {
  Novo: "Novos", Aberto: "Abertos", "Aberto (antecipação parcial)": "Abertos (antecipação parcial)", Antecipado: "Antecipados", Vencido: "Vencidos",
};
export const rotuloStatusPlural = (s: string) => ROTULO_STATUS_PLURAL[s] ?? s;
/** Broker display: the name, with the code as tooltip; only the code when the name is missing or equal to it. */
export function corretoraExibida(codigo: number | string | null | undefined, nome?: string | null): { texto: string; dica?: string } {
  const cod = codigo == null ? "" : String(codigo);
  const n = (nome ?? "").trim();
  return n && n !== cod ? { texto: n, dica: cod } : { texto: cod || "—" };
}
const textoCorretora = (codigo: number | string | null | undefined, nome?: string | null) => corretoraExibida(codigo, nome).texto;
export const STATUS_PADRAO = ["Aberto", "Aberto (antecipação parcial)"];
export const TAM_PAGINA_ENTRADAS = 50;

/** Shift an "AAAA-MM-DD" date by n days using UTC arithmetic (no local timezone). */
export function somarDias(iso: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const t = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]! + n));
  return t.toISOString().slice(0, 10);
}
export interface FiltroEventos { de: string; ate: string; tipos: string[]; fundos: string[] }
export const filtrarEventos = (ev: Evento[], f: FiltroEventos) => ev
  .filter((e) => (!f.de || e.data >= f.de) && (!f.ate || e.data <= f.ate) && (!f.tipos.length || f.tipos.includes(e.tipo)) && (!f.fundos.length || f.fundos.includes(e.fundo)))
  .sort((a, b) => b.data.localeCompare(a.data));
export const DICA_STATUS: Record<string, string> = { Novo: "Operação recente, ainda não apareceu no ADM (D-1)" };
/** Position of a status in ordem_status; unknown statuses go last. */
export const posStatus = (s: string, ordem: string[] = []) => { const i = ordem.indexOf(s); return i < 0 ? ordem.length : i; };
/** Sort statuses by ordem_status (stable for those missing from the list, which go last). */
export const ordenarStatus = (lista: string[], ordem: string[] = []) => [...lista].sort((a, b) => posStatus(a, ordem) - posStatus(b, ordem));
export interface FiltroEntradas { ativo: string; fundos: string[]; status: string[] }
export const filtrarEntradas = (en: EntradaBase[], f: FiltroEntradas, ordem: string[] = []) => en
  .filter((e) => (!f.ativo || e.ativo.toLowerCase().includes(f.ativo.trim().toLowerCase())) && (!f.fundos.length || f.fundos.includes(e.fundo)) && (!f.status.length || f.status.includes(e.status)))
  .sort((a, b) => posStatus(a.status, ordem) - posStatus(b.status, ordem) || b.data_operacao.localeCompare(a.data_operacao));

export const ORIGENS = [
  { id: "entrada", rotulo: "Com entrada", selo: "" },
  { id: "anterior_a_base", rotulo: "Anterior à base", selo: "Anterior à base" },
  { id: "sem_entrada", rotulo: "Investigar", selo: "Investigar" },
] as const;
export const DICA_INVESTIGAR = "Contrato recente sem entrada na base; confira a origem";
/** Badge text for a contract origin: "" (entrada), "Anterior à base" or "Investigar". */
export const seloOrigem = (origem: string) => ORIGENS.find((o) => o.id === origem)?.selo ?? "";
export const contarOrigem = (cs: Contrato[], origem: string) => cs.filter((c) => c.origem === origem).length;

// Excel: pure table description; exceljs is loaded only on click (termos-excel-download.ts).
export type TipoCol = "texto" | "data" | "brl" | "qtd" | "preco" | "preco4";
export interface TabelaExcel { nome: string; colunas: { titulo: string; tipo: TipoCol }[]; linhas: (string | number | null)[][] }
export const nomeArquivoTermos = (secao: "EmAberto" | "Eventos" | "Entradas", dataRef: string) => `Termos_${secao}_${dataRef}.xlsx`;
export const tabelaContratos = (cs: Contrato[]): TabelaExcel => ({
  nome: "Contratos",
  colunas: [["Fundo", "texto"], ["Ativo", "texto"], ["Vencimento", "data"], ["Dias", "qtd"], ["Qtd", "qtd"], ["Preço", "preco"], ["Valor", "brl"], ["Corretora", "texto"], ["Data da operação", "data"], ["Preço à vista", "preco4"], ["Origem", "texto"]].map(([titulo, tipo]) => ({ titulo: titulo!, tipo: tipo as TipoCol })),
  linhas: cs.map((c) => [c.fundo, c.ativo, c.vencimento, c.dias, c.qtd, c.preco, c.valor, textoCorretora(c.corretora, c.corretora_nome), c.entrada?.data_operacao ?? null, c.entrada?.preco_spot ?? null, seloOrigem(c.origem)]),
});
export const tabelaEventos = (ev: Evento[]): TabelaExcel => ({
  nome: "Eventos",
  colunas: [["Data", "data"], ["Tipo", "texto"], ["Fundo", "texto"], ["Ativo", "texto"], ["Vencimento", "data"], ["Corretora", "texto"], ["Qtd", "qtd"], ["Valor", "brl"], ["Nº de contratos", "qtd"], ["Data aproximada", "texto"], ["Fonte", "texto"]].map(([titulo, tipo]) => ({ titulo: titulo!, tipo: tipo as TipoCol })),
  linhas: ev.map((e) => [e.data, e.tipo, e.fundo, e.ativo, e.vencimento, textoCorretora(e.corretora, e.corretora_nome), e.qtd, e.valor, e.contratos, e.aproximada ? "Sim" : "Não", e.fonte]),
});
export const tabelaEntradas = (en: EntradaBase[]): TabelaExcel => ({
  nome: "Entradas",
  colunas: [["Data da operação", "data"], ["Fundo", "texto"], ["Ativo", "texto"], ["Vencimento", "data"], ["Qtd", "qtd"], ["Qtd aberta", "qtd"], ["Preço termo", "preco"], ["Preço à vista", "preco4"], ["Status", "texto"], ["Status inferido", "texto"], ["Data do evento", "data"]].map(([titulo, tipo]) => ({ titulo: titulo!, tipo: tipo as TipoCol })),
  linhas: en.map((e) => [e.data_operacao, e.fundo, e.ativo, e.vencimento, e.qtd, e.qtd_aberta, e.preco_termo, e.preco_spot, e.status, e.status_fonte === "inferido" ? "Sim" : "Não", e.data_evento || null]),
});
