// Helpers puros do modelo de lâmina do marketing.
import { CASCATA_OMITIR_SE_AVISO } from "@/config/cascata";
export type V = number | null | undefined;

export const COR = {
  escuro: "#06255A", principal: "#004AAD", medio: "#4E86CB", claro: "#8FB3E0", gelo: "#C9D9EE",
  card: "#F1F2F2", texto: "#1A1A1A", cinza: "#8A8F99", grade: "#E6E8EC", negativo: "#B3261E",
};
export const PALETA = [COR.escuro, COR.principal, COR.medio, COR.claro, COR.gelo, "#E3EBF5"];
/** 8 tons de azul do marinho ao bem claro, sem repetição, para a rosca de setores. */
export const PALETA_SETORES = ["#06255A", "#004AAD", "#2F6FC4", "#4E86CB", "#6FA0D8", "#8FB3E0", "#AEC8E8", "#C9D9EE"];
export const CINZA_OUTROS = "#C9CDD4";
/** Cor da fatia/legenda da rosca de setores: "Outros" (ou residuo) sempre cinza fixo. */
export function corSetor(item: { nome: string; residuo?: boolean }, indice: number) {
  if (item.residuo || item.nome.trim().toLowerCase() === "outros") return CINZA_OUTROS;
  return PALETA_SETORES[indice % PALETA_SETORES.length]!;
}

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
  composicao?: { itens: { nome: string; participacao: V; residuo?: boolean }[]; sem_legenda?: boolean; total_exposicao?: V; titulo?: string | null } | null;
  graficos?: { papel?: string; titulo_na_aba?: string | null }[] | null;
  grafico_performance?: { tipo: string; datas: string[]; series: { nome: string; valores: V[] }[]; nota?: string; pl?: { nome?: string; valores: V[] } | null; nota_estilo?: string } | null;
  secoes_texto?: Secao[]; destaque?: string | null;
  notas?: string[];
  validacao?: { ok?: boolean }; campos_manuais_pendentes?: unknown[];
  cascata?: Partial<Record<"mensal" | "12m", JanelaCascata | null>> | null;
  indicadores_estruturais?: IndicadoresEstruturais | null;
  notas_evento?: string[] | null;
}
export interface GrupoIndicador { id: string; rotulo: string; itens: { categoria: string; valor: V; valor_bruto?: V }[]; soma?: V; normalizado?: boolean; soma_original?: V; base?: string }
export interface IndicadoresEstruturais { titulo?: string; grupos: GrupoIndicador[] }
export interface JanelaCascata { itens: { categoria: string; valor: V; ajuste?: boolean }[]; total?: V; benchmark?: { nome: string; valor: V } | null; aviso?: string | null; erro?: string | null }
export type ChaveCascata = "mensal" | "12m";

/** A window is drawable when it has items and, while omission is on, no warning/error. */
export function cascataDisponivel(j: JanelaCascata | null | undefined, omitirSeAviso = CASCATA_OMITIR_SE_AVISO) {
  if (!j?.itens?.length) return false;
  return !(omitirSeAviso && (j.aviso || j.erro));
}
/** Windows with items that were hidden only because of a warning/error (screen-only notice). */
export function cascatasOmitidas(l: LaminaMkt, omitirSeAviso = CASCATA_OMITIR_SE_AVISO): ChaveCascata[] {
  return (["mensal", "12m"] as const).filter((k) => {
    const j = l.cascata?.[k];
    return Boolean(j?.itens?.length) && !cascataDisponivel(j, omitirSeAviso);
  });
}
export interface PassoCascata { nome: string; valor: number; faixa: [number, number]; tipo: "positivo" | "negativo" | "ajuste" | "total" }
/** Running waterfall: each item starts where the previous ended; the Total bar spans 0→total. */
export function serieCascata(j: JanelaCascata): PassoCascata[] {
  let acc = 0;
  const passos: PassoCascata[] = j.itens.filter((i) => i.valor != null).map((i) => {
    const v = i.valor as number;
    const ini = acc; acc += v;
    return { nome: i.categoria, valor: v, faixa: [Math.min(ini, acc), Math.max(ini, acc)], tipo: i.ajuste ? "ajuste" : v < 0 ? "negativo" : "positivo" };
  });
  const total = j.total ?? acc;
  passos.push({ nome: "Total", valor: total, faixa: [Math.min(0, total), Math.max(0, total)], tipo: "total" });
  return passos;
}

/** Availability controls the complete block, including its heading and grid track. */
export function blocosMarketing(l: LaminaMkt) {
  return {
    rentabilidades: Boolean(l.rentabilidade_anual?.anos?.length || l.rentabilidade_mensal?.some((a) => a.exibir_na_lamina)),
    performance: Boolean(l.grafico_performance?.datas?.length && l.grafico_performance.series?.length),
    perfil: Boolean(l.perfil_risco_retorno?.colunas?.length && ((l.perfil_risco_retorno.linhas?.length ?? 0) + (l.perfil_risco_retorno.extras?.length ?? 0))),
    concentracao: Boolean(l.concentracao_faixa_risco?.faixas?.length),
    composicao: Boolean(l.composicao?.itens?.length),
    risco: l.fundo.nivel_risco_1_a_5 != null,
    morningstar: l.fundo.morningstar_estrelas != null,
    cascataMensal: cascataDisponivel(l.cascata?.mensal),
    cascata12m: cascataDisponivel(l.cascata?.["12m"]),
    indicadoresEstruturais: Boolean(l.indicadores_estruturais?.grupos?.some((g) => g.itens?.length)),
  };
}

/** Count the JSON's data columns and all rows, including the separate wealth block. */
export function variantePagina1(l: LaminaMkt): "atual" | "empilhada" {
  const p = l.perfil_risco_retorno;
  if (!p) return "atual";
  return p.colunas.length > 2 || (p.linhas?.length ?? 0) + (p.extras?.length ?? 0) >= 14 ? "empilhada" : "atual";
}

const nf = (d: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const MENOS = "\u2212";
const sinal = (s: string, v: number) => (v < 0 ? MENOS + s.replace("-", "") : s);
/** null → "—"; frações em % com 2 casas; negativo com "−". */
export const pct = (v: V, casas = 2) => (v == null ? "—" : sinal(`${nf(casas).format(v * 100)}%`, v));
/** Values already in percent (37.36 → "37,36%"): never scaled, never normalized; shows `valor`, not `valor_bruto`. */
export const pctDireto = (v: V, casas = 2) => (v == null ? "—" : sinal(`${nf(casas).format(v)}%`, v));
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

/* ---------- Gráficos de série única dos fundos exclusivos (layout natural) ---------- */
export const TIPOS_NATURAIS = ["nivel", "cota_ajustada", "vol_ewma"] as const;
/** Sheets whose performance chart is level / adjusted quota / EWMA volatility use the natural-height layout. */
export function layoutNatural(l: LaminaMkt) {
  return (TIPOS_NATURAIS as readonly string[]).includes(l.grafico_performance?.tipo ?? "");
}
export function tituloPerformance(tipo: string | undefined) {
  return tipo === "cota_ajustada" ? "COTA AJUSTADA" : tipo === "vol_ewma" ? "VOLATILIDADE (EWMA)" : "PERFORMANCE";
}
const virg = (v: number, c: number) => v.toFixed(c).replace(".", ",");
/** Y-axis label per chart type: level 1 decimal, quota R$ 2 decimals, EWMA fraction as % with 1 decimal. */
export function formatoEixoPerformance(tipo: string | undefined, v: number) {
  if (tipo === "nivel") return virg(v, 1);
  if (tipo === "cota_ajustada") return virg(v, 2);
  if (tipo === "vol_ewma") return `${virg(v * 100, 1)}%`;
  return null;
}
/** Weekly sampling for drawing: keeps the last point of each ISO week and always the final point (the competence). */
export function amostrarIndices(datas: string[], limite = 600): number[] {
  if (datas.length <= limite) return datas.map((_, i) => i);
  const semana = (d: string) => Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000 / 7 + 4 / 7);
  const r: number[] = [];
  datas.forEach((d, i) => { const prox = datas[i + 1]; if (prox == null || semana(prox) !== semana(d)) r.push(i); });
  return r;
}
/** Composition heading for natural sheets: composicao.titulo, else the legacy graficos[] title, else default (zero-width chars removed). */
export function tituloComposicao(l: LaminaMkt) {
  const limpar = (v?: string | null) => v?.replace(/[\u200b\s]+/g, " ").trim();
  const t = limpar(l.composicao?.titulo) || limpar(l.graficos?.find((g) => g.papel === "composicao")?.titulo_na_aba);
  return (t || "Exposição por setor").toUpperCase();
}
/** Tiny composition shares keep a visible non-zero value: extra decimals (up to 4) instead of rounding to 0,00%. */
export function pctComposicao(v: V) {
  if (v == null || v === 0 || Math.abs(v) >= 0.0001) return pct(v);
  return pct(v, Math.min(4, Math.ceil(-Math.log10(Math.abs(v) * 100)) + 1));
}

/** Benchmark CDI (exact name in fundo.benchmark): only these sheets get the "% do CDI" row. */
export const benchmarkEhCdi = (benchmark: string | null | undefined) => (benchmark ?? "").trim().toUpperCase() === "CDI";
/** Fund return ÷ CDI return on the same period, unrounded; null (shown "—") when CDI is zero, negative or missing. */
export function pctDoCdi(fundo: V, cdi: V): number | null {
  if (fundo == null || cdi == null || !Number.isFinite(fundo) || !Number.isFinite(cdi) || cdi <= 0) return null;
  return fundo / cdi;
}
