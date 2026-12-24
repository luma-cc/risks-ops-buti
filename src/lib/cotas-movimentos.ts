import Decimal from "decimal.js";
import { dataValida } from "./cotas";

/** Columns of movimentos_diario_final.csv, in file order. */
export const CAMPOS_MOV = ["data", "base_data", "fundo", "distribuidor", "fluxo_interno", "recursos_casa", "cotista_exclusivo", "cotista_fundo", "categoria", "valor", "cotas", "n", "origem_dado"] as const;
export const BASES_MOV = ["cotizacao", "impacto"] as const;
export const CATEGORIAS_MOV = ["aplicacao", "resgate", "resgate_total", "come_cotas"] as const;
export const ORIGENS_MOV = ["real", "derivado_hist"] as const;
export type BaseMov = (typeof BASES_MOV)[number];
export type CategoriaMov = (typeof CATEGORIAS_MOV)[number];
export type Granularidade = "day" | "month" | "year";
/** One CSV row ready for the database, positional (same order as CAMPOS_MOV). */
export type LinhaMovLote = [string, string, string, string, boolean, boolean, boolean, string, string, string, string, number, string];
export interface ResumoCargaMov { linhas: number; primeira: string | null; ultima: string | null; fundos: number; por_origem: Record<string, number> }
export const TAM_LOTE_MOV = 3000;
export const AVISO_DERIVADO = "TOP_PREV_ICATU: série derivada do histórico (líquida, uso mensal/anual)";
export const SEM_DISTRIBUIDOR = "Sem distribuidor";

const NUMERO = /^-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?$/;
function booleano(v: string, campo: string, linha: number): boolean {
  if (v === "True") return true;
  if (v === "False") return false;
  throw new Error(`Linha ${linha}: ${campo} deve ser True ou False.`);
}

/** Strict reader: `;` separator, UTF-8 BOM, decimal point. Numbers stay as text so PostgreSQL keeps every digit. */
export function lerMovimentos(texto: string): { linhas: LinhaMovLote[]; resumo: ResumoCargaMov } {
  const brutas = texto.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (brutas.length && brutas[brutas.length - 1]?.trim() === "") brutas.pop();
  if (brutas[0]?.trim() !== CAMPOS_MOV.join(";")) throw new Error(`Cabeçalho inválido. Esperado: ${CAMPOS_MOV.join(";")}`);
  const linhas: LinhaMovLote[] = [];
  const fundos = new Set<string>(), porOrigem: Record<string, number> = {};
  let primeira: string | null = null, ultima: string | null = null;
  for (let i = 1; i < brutas.length; i++) {
    const bruta = brutas[i] ?? "";
    if (bruta.trim() === "") continue;
    const v = bruta.split(";").map((s) => s.trim()), n = i + 1;
    if (v.length !== CAMPOS_MOV.length) throw new Error(`Linha ${n}: ${v.length} colunas, esperado ${CAMPOS_MOV.length}.`);
    const [data = "", base = "", fundo = "", distribuidor = "", interno = "", casa = "", exclusivo = "", cotista = "", categoria = "", valor = "", cotas = "", qtd = "", origem = ""] = v;
    if (!dataValida(data)) throw new Error(`Linha ${n}: data inválida (use AAAA-MM-DD).`);
    if (!(BASES_MOV as readonly string[]).includes(base)) throw new Error(`Linha ${n}: base_data "${base}" desconhecida.`);
    if (!fundo) throw new Error(`Linha ${n}: fundo em branco.`);
    if (!(CATEGORIAS_MOV as readonly string[]).includes(categoria)) throw new Error(`Linha ${n}: categoria "${categoria}" desconhecida.`);
    if (!(ORIGENS_MOV as readonly string[]).includes(origem)) throw new Error(`Linha ${n}: origem_dado "${origem}" desconhecida.`);
    if (!NUMERO.test(valor) || !new Decimal(valor).isFinite()) throw new Error(`Linha ${n}: valor inválido (use ponto decimal).`);
    if (new Decimal(valor).isNegative()) throw new Error(`Linha ${n}: valor negativo; o arquivo deve trazer valores sempre positivos.`);
    if (cotas !== "" && (!NUMERO.test(cotas) || !new Decimal(cotas).isFinite())) throw new Error(`Linha ${n}: cotas inválidas.`);
    if (qtd !== "" && (!NUMERO.test(qtd) || !new Decimal(qtd).isInteger())) throw new Error(`Linha ${n}: n deve ser inteiro.`);
    linhas.push([data, base, fundo, distribuidor, booleano(interno, "fluxo_interno", n), booleano(casa, "recursos_casa", n), booleano(exclusivo, "cotista_exclusivo", n), cotista, categoria, new Decimal(valor).toFixed(), cotas === "" ? "" : new Decimal(cotas).toFixed(), qtd === "" ? 0 : new Decimal(qtd).toNumber(), origem]);
    fundos.add(fundo);
    porOrigem[origem] = (porOrigem[origem] ?? 0) + 1;
    if (primeira === null || data < primeira) primeira = data;
    if (ultima === null || data > ultima) ultima = data;
  }
  if (!linhas.length) throw new Error("Arquivo sem linhas de movimentação.");
  return { linhas, resumo: { linhas: linhas.length, primeira, ultima, fundos: fundos.size, por_origem: porOrigem } };
}
export function lotesMov<T>(linhas: readonly T[], tamanho = TAM_LOTE_MOV): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < linhas.length; i += tamanho) lotes.push(linhas.slice(i, i + tamanho));
  return lotes;
}

// ---------- Painel (already aggregated by the database) ----------
export interface CelulaSerie { periodo: string; categoria: CategoriaMov; interno: boolean; valor: number; n: number; n_deriv: number }
export interface CelulaChave { chave: string; categoria: CategoriaMov; interno: boolean; valor: number; exclusivo: number; casa: number; n: number; n_deriv: number }
export interface PainelMov {
  hoje: string; serie: CelulaSerie[]; fundos: CelulaChave[]; distribuidores: CelulaChave[];
  anterior: { categoria: CategoriaMov; valor: number }[];
  programadas: { data: string; fundo: string; categoria: CategoriaMov; valor: number }[]; programadas_total: number;
}
export interface OpcoesMov {
  hoje: string;
  carga: { arquivo: string; concluido_em: string | null; importado_por: string; resumo: ResumoCargaMov } | null;
  fundos: { fundo: string; visao: string; derivado: boolean }[]; distribuidores: string[];
}
export interface AumMov {
  completo: string | null; tem_movimentos: boolean;
  serie: { data: string; bruto: number; deducao: number; liquido: number; teto: boolean }[];
  ponta: { fundo: string; pl: number }[];
  dupla: { investidor: string; fundo: string; cotas: number; valor: number; pl_investidor: number | null; teto: boolean }[];
}
export interface Totais { captacao: number; resgate: number; liquida: number; comeCotas: number; liquidaAposComeCotas: number; n: number; nDeriv: number }
const ZERO: Totais = { captacao: 0, resgate: 0, liquida: 0, comeCotas: 0, liquidaAposComeCotas: 0, n: 0, nDeriv: 0 };

/**
 * Rules, always in this order: internal flow never counts; come-cotas is its own series;
 * captação = aplicacao; resgate = resgate + resgate_total; líquida = captação − resgate.
 */
export function somar(celulas: readonly { categoria: CategoriaMov; interno?: boolean; valor: number; n?: number; n_deriv?: number }[], interno = false): Totais {
  const t = { ...ZERO };
  for (const c of celulas) {
    if ((c.interno ?? false) !== interno) continue;
    if (c.categoria === "aplicacao") t.captacao += Number(c.valor);
    else if (c.categoria === "come_cotas") t.comeCotas += Number(c.valor);
    else t.resgate += Number(c.valor);
    t.n += Number(c.n ?? 0); t.nDeriv += Number(c.n_deriv ?? 0);
  }
  t.liquida = t.captacao - t.resgate;
  t.liquidaAposComeCotas = t.liquida - t.comeCotas;
  return t;
}
export interface PontoSerie extends Totais { periodo: string; acumulada: number; acumuladaAposComeCotas: number; resgateNegativo: number; internoCaptacao: number; internoResgateNegativo: number }
export function montarSerie(serie: readonly CelulaSerie[]): PontoSerie[] {
  const porPeriodo = new Map<string, CelulaSerie[]>();
  for (const c of serie) { const l = porPeriodo.get(c.periodo); if (l) l.push(c); else porPeriodo.set(c.periodo, [c]); }
  let acumulada = 0, aposCc = 0;
  return [...porPeriodo.keys()].sort().map((periodo) => {
    const celulas = porPeriodo.get(periodo) ?? [], t = somar(celulas), i = somar(celulas, true);
    acumulada += t.liquida; aposCc += t.liquidaAposComeCotas;
    return { periodo, ...t, acumulada, acumuladaAposComeCotas: aposCc, resgateNegativo: -t.resgate, internoCaptacao: i.captacao, internoResgateNegativo: -i.resgate };
  });
}
export interface LinhaDetalhe extends Totais { chave: string; exclusivo: number; casa: number; interno: Totais }
export function montarDetalhe(celulas: readonly CelulaChave[]): LinhaDetalhe[] {
  const grupos = new Map<string, CelulaChave[]>();
  for (const c of celulas) { const l = grupos.get(c.chave); if (l) l.push(c); else grupos.set(c.chave, [c]); }
  return [...grupos.entries()].map(([chave, cs]) => {
    const externas = cs.filter((c) => !c.interno);
    return { chave, ...somar(cs), exclusivo: externas.reduce((s, c) => s + Number(c.exclusivo), 0), casa: externas.reduce((s, c) => s + Number(c.casa), 0), interno: somar(cs, true) };
  });
}
/** Top N by absolute net flow; the rest collapses into "Outros". */
export function topComOutros(linhas: readonly LinhaDetalhe[], n = 10): { chave: string; liquida: number; outros: boolean }[] {
  const ordenadas = linhas.filter((l) => l.captacao !== 0 || l.resgate !== 0).sort((a, b) => Math.abs(b.liquida) - Math.abs(a.liquida));
  const topo = ordenadas.slice(0, n).map((l) => ({ chave: l.chave, liquida: l.liquida, outros: false }));
  const resto = ordenadas.slice(n);
  return resto.length ? [...topo, { chave: "Outros", liquida: resto.reduce((s, l) => s + l.liquida, 0), outros: true }] : topo;
}

// ---------- Período e formatação ----------
export type AtalhoPeriodo = "YTD" | "12M" | "ano-1" | "ano-2" | "Tudo";
export function periodoAtalho(atalho: AtalhoPeriodo, hoje: string, primeira = "2015-01-01"): { inicio: string; fim: string } {
  const ano = Number(hoje.slice(0, 4));
  if (atalho === "YTD") return { inicio: `${ano}-01-01`, fim: hoje };
  if (atalho === "ano-1") return { inicio: `${ano - 1}-01-01`, fim: `${ano - 1}-12-31` };
  if (atalho === "ano-2") return { inicio: `${ano - 2}-01-01`, fim: `${ano - 2}-12-31` };
  if (atalho === "Tudo") return { inicio: primeira, fim: hoje };
  const d = new Date(`${hoje}T12:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() - 1); d.setUTCDate(d.getUTCDate() + 1);
  return { inicio: d.toISOString().slice(0, 10), fim: hoje };
}
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function rotuloPeriodo(iso: string, gran: Granularidade): string {
  const [a = "", m = "", d = ""] = iso.split("-");
  return gran === "year" ? a : gran === "month" ? `${MESES[Number(m) - 1] ?? m}/${a.slice(2)}` : `${d}/${m}/${a}`;
}
/** R$ mi, one decimal, pt-BR; negatives use the "−" sign. */
export function formatoMi(valor: number, sinalPositivo = false): string {
  const mi = Math.round(valor / 1e5) / 10;
  const abs = Math.abs(mi).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return mi < 0 ? `−${abs}` : sinalPositivo && mi > 0 ? `+${abs}` : abs;
}
export function variacaoAnual(atual: number, anterior: number): string {
  if (!anterior) return "sem base no ano anterior";
  const pct = (atual - anterior) / Math.abs(anterior) * 100;
  const abs = Math.abs(pct).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${pct < 0 ? "−" : "+"}${abs}%`;
}
/** CNPJ is stored as text; shown as 00.000.000/0000-00, left-padded to 14 digits. */
export function formatarCnpj(valor: string | null | undefined): string {
  const d = (valor ?? "").replace(/\D/g, "");
  if (!d || d.length > 14) return valor ?? "";
  const p = d.padStart(14, "0");
  return `${p.slice(0, 2)}.${p.slice(2, 5)}.${p.slice(5, 8)}/${p.slice(8, 12)}-${p.slice(12)}`;
}
export const nomeCategoria: Record<CategoriaMov, string> = { aplicacao: "Aplicação", resgate: "Resgate", resgate_total: "Resgate total", come_cotas: "Come-cotas" };
