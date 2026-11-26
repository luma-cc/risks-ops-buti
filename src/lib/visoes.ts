import { queryOptions } from "@tanstack/react-query";
import type { Lamina, Manifest, ManifestFundo } from "./laminas";
import { urlDadosRaiz } from "./laminas";

export interface FundoVisao extends ManifestFundo {
  grupo_anbima?: string | null;
  classificacao_anbima?: string | null;
  /** false when the fund has no sheet in the chosen month. */
  disponivel: boolean;
}
export interface GrupoCategoria { id: string; nome: string; classe?: string; mfo_exclusivo?: boolean; grupo_anbima?: string }
export interface Visao { id: string; nome: string; grupos: GrupoCategoria[] }
export interface Categorias { visoes: Visao[] }
export interface GrupoVisao { id: string; nome: string; fundos: FundoVisao[] }

/** Display name of a group in a view, as defined in categorias.json (shared by Lâminas and other modules). */
export function nomeGrupo(cat: Categorias | undefined, visaoId: string, grupoId: string): string | undefined {
  return cat?.visoes.find((v) => v.id === visaoId)?.grupos.find((g) => g.id === grupoId)?.nome;
}

export const SEM_CATEGORIA = { id: "sem-categoria", nome: "Sem categoria" };

export const categoriasQuery = () =>
  queryOptions({
    queryKey: ["categorias"],
    queryFn: async () => {
      const r = await fetch(urlDadosRaiz("categorias.json"));
      if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) throw new Error("categorias.json não encontrado");
      return (await r.json()) as Categorias;
    },
    staleTime: 5 * 60_000,
  });

export function ordenar<T extends { ordem?: number | null }>(fundos: T[]): T[] {
  return fundos.map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.ordem ?? Infinity) - (b.f.ordem ?? Infinity) || a.i - b.i)
    .map((x) => x.f);
}

/** All funds known in the manifest; the chosen month's entry wins, others are marked unavailable. */
export function fundosParaMes(m: Manifest, mes: string): FundoVisao[] {
  const doMes = m.competencias.find((c) => c.id === mes)?.fundos ?? [];
  const r: FundoVisao[] = doMes.map((f) => ({ ...f, disponivel: true }));
  const vistos = new Set(r.map((f) => f.slug));
  const outras = [...m.competencias].sort((a, b) => b.id.localeCompare(a.id));
  for (const c of outras) for (const f of c.fundos) if (!vistos.has(f.slug)) { vistos.add(f.slug); r.push({ ...f, disponivel: false }); }
  return r;
}

function grupoDoFundo(v: Visao, f: FundoVisao): string | undefined {
  if (v.id === "anbima") return f.grupo_anbima ? v.grupos.find((g) => g.grupo_anbima === f.grupo_anbima)?.id : undefined;
  if (f.mfo_exclusivo) { const mfo = v.grupos.find((g) => g.mfo_exclusivo); if (mfo) return mfo.id; }
  return f.classe ? v.grupos.find((g) => g.classe && g.classe === f.classe)?.id : undefined;
}

/** Groups (categorias order) with their funds (manifest `ordem`); unmatched → "Sem categoria"; empty groups hidden. */
export function agruparPorVisao(cat: Categorias, m: Manifest, visaoId: string, mes: string): GrupoVisao[] | null {
  const v = cat.visoes.find((x) => x.id === visaoId);
  if (!v) return null;
  const fundos = ordenar(fundosParaMes(m, mes));
  const grupos: GrupoVisao[] = v.grupos.map((g) => ({ id: g.id, nome: g.nome, fundos: [] }));
  const sem: GrupoVisao = { ...SEM_CATEGORIA, fundos: [] };
  for (const f of fundos) {
    const id = grupoDoFundo(v, f);
    (grupos.find((g) => g.id === id) ?? sem).fundos.push(f);
  }
  return [...grupos, sem].filter((g) => g.fundos.length > 0);
}

/** Manifest internal name, preserving case; derive from official name only when empty. */
export function nomeCurto(f: { nome_interno?: string | null; nome_oficial?: string | null; slug: string }): string {
  const interno = f.nome_interno?.trim();
  if (interno) return interno.replace(/_/g, " ");
  const n = (f.nome_oficial ?? "").split(/\s+FUNDO\s+DE\s+INVESTIMENTO/i)[0]?.trim();
  if (!n) return f.slug;
  return n.toLocaleLowerCase("pt-BR").replace(/(^|\s)(\p{L})/gu, (_, s: string, c: string) => s + c.toLocaleUpperCase("pt-BR"));
}

/** Compact benchmark labels for the single-line return comparison. */
export function rotuloBenchmark(nome: string): string {
  const limpo = nome.trim();
  if (/^ibovespa$/i.test(limpo)) return "Ibov.";
  return limpo.length > 8 ? `${limpo.slice(0, 7).trimEnd()}.` : limpo;
}

/** 12-month return of fund and benchmark from the profile table. Benchmark omitted when the fund has none. */
export function retorno12(l: Lamina | null | undefined, temBenchmark: boolean): { fundo: number | null; benchmark?: number | null } | null {
  const linhas = (l?.perfil_risco_retorno?.linhas ?? []) as unknown as { id?: string; fundo?: number | null; por_benchmark?: Record<string, number | null> }[];
  const r = linhas.find((x) => x.id === "retorno_12");
  if (!r) return null;
  const fundo = r.fundo ?? null;
  if (!temBenchmark) return { fundo };
  return { fundo, benchmark: Object.values(r.por_benchmark ?? {})[0] ?? null };
}

export function rotuloMes(comp: string): string {
  const [a, mm] = comp.split("-").map(Number);
  if (!a || !mm) return comp;
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, mm - 1, 15)));
}
export function rotuloMesCurto(comp: string): string {
  const [a, mm] = comp.split("-").map(Number);
  if (!a || !mm) return comp;
  const m = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(a, mm - 1, 15))).replace(".", "");
  return `${m}/${a}`;
}
