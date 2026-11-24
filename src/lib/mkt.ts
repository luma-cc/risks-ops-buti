// Helpers puros do modelo de lâmina do marketing.
import { CASCATA_OMITIR_SE_AVISO } from "@/config/cascata";
export type V = number | null | undefined;

export const COR = {
  escuro: "#06255A", principal: "#004AAD", medio: "#4E86CB", claro: "#8FB3E0", gelo: "#C9D9EE",
  card: "#F1F2F2", texto: "#1A1A1A", cinza: "#8A8F99", grade: "#E6E8EC", negativo: "#B3261E",
};
export const PALETA = [COR.escuro, COR.principal, COR.medio, COR.claro, COR.gelo, "#E3EBF5"];

export interface Premio { premio: string; concedido_por?: string; data?: string }
export interface LinhaPerfil { id?: string; rotulo: string; fundo?: V; por_benchmark?: Record<string, V>; nota_ref?: string; formato?: string }
/** Counts describe the fund even when a legacy JSON puts them under its benchmark. */
export function valoresPerfil(linha: LinhaPerfil) {
  if (linha.id !== "meses_acima" && linha.id !== "meses_abaixo") return linha;
  const legado = Object.values(linha.por_benchmark ?? {}).find((v) => v != null);
  return { ...linha, fundo: linha.fundo ?? legado, por_benchmark: {} };
}
export interface Secao { lado: string; titulo: string; texto: string; irAqui?: boolean }
export interface LaminaMkt {
  fundo: { slug: string; aba: string; cnpj?: string; benchmark?: string; nivel_risco_1_a_5?: number | null; morningstar_estrelas?: number | null; premios?: Premio[] | null };
  competencia_texto?: string;
  rentabilidade_anual?: { anos: (number | string)[]; linhas: { rotulo: string; valores?: Record<string, V> }[] } | null;
  rentabilidade_meta?: { anos_parciais?: Record<string, string> };
  rentabilidade_mensal?: { ano: number; exibir_na_lamina: boolean; linhas: Record<string, { meses?: V[]; ano?: V; acumulado?: V }> }[] | null;
  perfil_risco_retorno?: { colunas: string[]; linhas: LinhaPerfil[]; extras?: LinhaPerfil[] } | null;
  nota_metodologica?: string; nota_metodologica_marca?: string;
  concentracao_faixa_risco?: { faixas: string[]; participacao: V[]; participacao_acumulada: V[] } | null;
  composicao?: { itens: { nome: string; participacao: V; residuo?: boolean }[]; sem_legenda?: boolean; total_exposicao?: V } | null;
  grafico_performance?: { tipo: string; datas: string[]; series: { nome: string; valores: V[] }[]; nota?: string; pl?: V[] } | null;
  secoes_texto?: Secao[]; destaque?: string | null;
  notas?: string[];
  validacao?: { ok?: boolean }; campos_manuais_pendentes?: unknown[];
  cascata?: Partial<Record<JanelaCascata, Cascata | null>> | null;
}

export type JanelaCascata = "mensal" | "12m";
export interface Cascata {
  itens: { categoria: string; valor: number; ajuste?: boolean }[];
  total: number | null;
  benchmark?: { nome: string; valor: V } | null;
  aviso?: string | null; erro?: string | null;
}
export const JANELAS_CASCATA: JanelaCascata[] = ["mensal", "12m"];
export type EstadoCascata = "ausente" | "omitida" | "ok";
/** Missing/empty windows behave as absent blocks; flagged windows are omitted only when configured. */
export function estadoCascata(c: Cascata | null | undefined, omitirSeAviso: boolean): EstadoCascata {
  if (!c?.itens?.length) return "ausente";
  if (omitirSeAviso && (c.erro != null || c.aviso != null)) return "omitida";
  return "ok";
}
export type TipoBarraCascata = "positivo" | "negativo" | "ajuste" | "total";
/** Each bar starts at the previous accumulated value; the final "Total" bar spans from zero. */
export function serieCascata(c: Cascata) {
  let acc = 0;
  const linhas = c.itens.map((it): { categoria: string; valor: number; inicio: number; fim: number; faixa: [number, number]; tipo: TipoBarraCascata } => {
    const inicio = acc;
    acc += it.valor;
    const tipo: TipoBarraCascata = it.ajuste ? "ajuste" : it.valor < 0 ? "negativo" : "positivo";
    return { categoria: it.categoria, valor: it.valor, inicio, fim: acc, faixa: [Math.min(inicio, acc), Math.max(inicio, acc)] as [number, number], tipo };
  });
  const total = c.total ?? acc;
  linhas.push({ categoria: "Total", valor: total, inicio: 0, fim: total, faixa: [Math.min(0, total), Math.max(0, total)], tipo: "total" });
  return linhas;
}

/** Availability controls the complete block, including its heading and grid track. */
export function blocosMarketing(l: LaminaMkt, omitirSeAviso = CASCATA_OMITIR_SE_AVISO) {
  return {
    rentabilidades: Boolean(l.rentabilidade_anual?.anos?.length || l.rentabilidade_mensal?.some((a) => a.exibir_na_lamina)),
    performance: Boolean(l.grafico_performance?.datas?.length && l.grafico_performance.series?.length),
    perfil: Boolean(l.perfil_risco_retorno?.colunas?.length && ((l.perfil_risco_retorno.linhas?.length ?? 0) + (l.perfil_risco_retorno.extras?.length ?? 0))),
    concentracao: Boolean(l.concentracao_faixa_risco?.faixas?.length),
    composicao: Boolean(l.composicao?.itens?.length),
    risco: l.fundo.nivel_risco_1_a_5 != null,
    morningstar: l.fundo.morningstar_estrelas != null,
    cascataMensal: estadoCascata(l.cascata?.mensal, omitirSeAviso) === "ok",
    cascata12m: estadoCascata(l.cascata?.["12m"], omitirSeAviso) === "ok",
  };
}

/** Count the JSON's data columns and all rows, including the separate wealth block. */
export function variantePagina1(l: LaminaMkt): "atual" | "empilhada" {
  // Attribution funds put their waterfalls in the stacked left column.
  if (l.cascata) return "empilhada";
  const p = l.perfil_risco_retorno;
  if (!p) return "atual";
  return p.colunas.length > 2 || (p.linhas?.length ?? 0) + (p.extras?.length ?? 0) >= 14 ? "empilhada" : "atual";
}

const nf = (d: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const MENOS = "\u2212";
const sinal = (s: string, v: number) => (v < 0 ? MENOS + s.replace("-", "") : s);
/** null → "—"; frações em % com 2 casas; negativo com "−". */
export const pct = (v: V, casas = 2) => (v == null ? "—" : sinal(`${nf(casas).format(v * 100)}%`, v));
export const inteiro = (v: V) => (v == null ? "—" : sinal(nf(0).format(v), v));
export const reais = (v: V) => (v == null ? "—" : sinal(`R$ ${nf(2).format(v)}`, v));
export const decimal = (v: V) => (v == null ? "—" : sinal(nf(2).format(v), v));
export function valorPerfil(linha: LinhaPerfil, v: V) {
  if (linha.formato === "numero") return decimal(v);
  return linha.id?.startsWith("meses") ? inteiro(v) : pct(v);
}

const MESES_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "Outubro/2017" ou "Outubro 2017" → 201710 (0 se não reconhecer). */
export function chaveData(d?: string) {
  const m = (d ?? "").toLowerCase().normalize("NFC").match(/([a-zç]+)\s*[/\s-]\s*(\d{4})/);
  if (!m) return 0;
  const i = MESES_PT.indexOf(m[1] ?? "");
  return Number(m[2]) * 100 + (i + 1);
}
/** Do mais antigo para o mais recente; no máximo os 5 mais recentes. */
export function premiosExibidos(p?: Premio[] | null) {
  return [...(p ?? [])].sort((a, b) => chaveData(a.data) - chaveData(b.data)).slice(-5);
}

export interface LinhaIR { item: string; texto: string; pct: string }
export interface BlocoIR { antes: string[]; tabela: LinhaIR[]; depois: string[] }
const RE_ALERTA = /O fundo investido poderá adquirir/;
const RE_IR = /^(IV|V|I{1,3})\s*[-–]\s*([\d.,]+\s*%)\s*(.*?)[;.]?\s*$/;

/** Separa do texto o bloco "I.R." (dentro de outra seção) e o alerta de crédito privado. */
export function separarTextos(secoes: Secao[] = [], destaque?: string | null) {
  let alerta = destaque?.trim() || null;
  let ir: BlocoIR | null = null;
  const lista = secoes.map((s) => {
    let linhas = (s.texto ?? "").split("\n");
    let irAqui = false;
    const separado = s.titulo.trim().toUpperCase() === "I.R.";
    const iIR = linhas.findIndex((x) => x.trim() === "I.R.");
    if ((separado || iIR >= 0) && !ir) {
      const resto = separado ? linhas : linhas.slice(iIR + 1);
      const b: BlocoIR = { antes: [], tabela: [], depois: [] };
      for (const x of resto) {
        const m = x.trim().match(RE_IR);
        if (m) b.tabela.push({ item: m[1] ?? "", pct: (m[2] ?? "").replace(/\s/g, ""), texto: m[3] ?? "" });
        else (b.tabela.length ? b.depois : b.antes).push(x);
      }
      ir = b;
      irAqui = true;
      linhas = separado ? [] : linhas.slice(0, iIR);
    }
    const iA = linhas.findIndex((x) => RE_ALERTA.test(x));
    if (iA >= 0) {
      if (!alerta) alerta = linhas.slice(iA).join(" ").trim();
      linhas = linhas.slice(0, iA);
    }
    return { ...s, texto: linhas.join("\n").trim(), irAqui };
  });
  return { secoes: lista.filter((s) => s.texto || s.irAqui || s.titulo.toUpperCase() === "RISCO"), ir: ir as BlocoIR | null, alerta };
}

export const precisaRevisar = (l: LaminaMkt) => l.validacao?.ok === false || (l.campos_manuais_pendentes?.length ?? 0) > 0;
