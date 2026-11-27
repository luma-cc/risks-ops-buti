import { queryOptions } from "@tanstack/react-query";
import { DATA_PERFORMANCE } from "@/config/dados";
// Attribution data is pre-computed in JSON; the app only orders, formats and checks sums.

export interface Janela {
  retorno: number | null;
  benchmark?: { nome?: string | null; retorno?: number | null } | null;
  categorias: Record<string, number | null>;
  completa?: boolean;
  meses?: number;
  meses_esperados?: number;
}
export const JANELAS = ["mes", "ano", "6m", "12m", "24m"] as const;
export type ChaveJanela = (typeof JANELAS)[number];
export type JanelasFundo = Partial<Record<ChaveJanela, Janela>>;
export interface JanelasMes { mes: string; fundos: Record<string, JanelasFundo> }
export interface AtribuicaoMes { mes: string; avisos?: string[]; erros?: string[] }
export interface ManifestPerformance { meses: { mes: string; fundos: string[]; avisos: number; erros: number }[] }

export const DESPESAS = "Despesas ADM.";
export const TAXAS = "Taxas e provisões (fora do Lote45)";
export const DIFERENCA_CIC = "Diferença master → CIC (taxas do CIC)";
export const TOLERANCIA_SOMA = 0.00005; // 0,005 p.p.

const url = (c: string) => {
  const b = import.meta.env.BASE_URL || "/";
  return `${b.endsWith("/") ? b : `${b}/`}${DATA_PERFORMANCE.replace(/^\/+|\/+$/g, "")}/${c}`;
};
async function getJson<T>(c: string): Promise<T | null> {
  const r = await fetch(url(c));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Falha ao carregar ${c}`);
  if (!(r.headers.get("content-type") ?? "").includes("json")) return null;
  return (await r.json()) as T;
}
export const manifestPerfQuery = () => queryOptions({ queryKey: ["perf", "manifest"], queryFn: () => getJson<ManifestPerformance>("manifest.json"), staleTime: 300_000 });
export const janelasQuery = (mes: string) => queryOptions({ queryKey: ["perf", mes, "janelas"], queryFn: () => getJson<JanelasMes>(`${mes}/janelas.json`), staleTime: 300_000, enabled: !!mes });
export const atribuicaoQuery = (mes: string) => queryOptions({ queryKey: ["perf", mes, "atribuicao"], queryFn: () => getJson<AtribuicaoMes>(`${mes}/atribuicao.json`), staleTime: 300_000, enabled: !!mes });

/** Regular categories follow month/year contributions or the master's sequence; fixed rows stay last. */
export function linhasTabela(j: JanelasFundo, ordemMaster: readonly string[] = []): string[] {
  const todas = new Set<string>();
  for (const k of JANELAS) Object.keys(j[k]?.categorias ?? {}).forEach((c) => todas.add(c));
  const finais = [DESPESAS, TAXAS, DIFERENCA_CIC];
  const referencia = [...new Set(ordemMaster)].filter((c) => !finais.includes(c));
  const normais = [...todas].filter((c) => !finais.includes(c) && !referencia.includes(c)).sort((a, b) =>
    (j.mes?.categorias[b] ?? 0) - (j.mes?.categorias[a] ?? 0)
    || (j.ano?.categorias[b] ?? 0) - (j.ano?.categorias[a] ?? 0)
    || a.localeCompare(b, "pt-BR"));
  return [...referencia, ...normais, ...finais.filter((c) => todas.has(c))];
}

export const incompleta = (j?: Janela) => !!j && j.completa === false;

/** True when the categories of a complete window add up to its total (±0,005 p.p.). */
export function confereSoma(j?: Janela): boolean {
  if (!j || incompleta(j) || j.retorno == null) return true;
  const soma = Object.values(j.categorias ?? {}).reduce<number>((s, v) => s + (v ?? 0), 0);
  return Math.abs(soma - j.retorno) <= TOLERANCIA_SOMA;
}

export const pctAtrib = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const texto = (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${texto === "-0,00" ? "0,00" : texto}%`;
};

/** Missing category contributions are zero only in existing complete windows. */
export function pctCategoria(j: Janela | undefined, categoria: string): string {
  return !j || incompleta(j) ? "—" : pctAtrib(j.categorias[categoria] ?? 0);
}

/** Benchmark name for the fund (first window that carries one); never a hardcoded index. */
export function nomeBenchmark(j: JanelasFundo): string | null {
  for (const k of JANELAS) { const n = j[k]?.benchmark?.nome; if (n) return n; }
  return null;
}
/** Text beside a waterfall title: "<benchmark> x,xx%" or "—". */
export function rotuloBenchmarkJanela(j?: Janela): string {
  const b = j?.benchmark;
  return b?.nome && b.retorno != null ? `${b.nome} ${pctAtrib(b.retorno)}` : "—";
}

export const textoIncompleto = (j?: Janela) => `Histórico incompleto (${j?.meses ?? 0} de ${j?.meses_esperados ?? "?"} meses)`;
