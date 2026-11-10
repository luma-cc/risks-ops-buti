import type { Manifest, ManifestFundo } from "./laminas";
import { fundosDoManifest } from "./laminas";

export const GRUPO_TODAS = "todas";
export const GRUPO_MFO = "mfo-exclusivos";

export const slugClasse = (classe: string) =>
  classe.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Sort by `ordem` when present, otherwise keep manifest order. */
export function ordenar(fundos: ManifestFundo[]): ManifestFundo[] {
  return fundos
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.ordem ?? Infinity) - (b.f.ordem ?? Infinity) || a.i - b.i)
    .map((x) => x.f);
}

export interface Grupo { slug: string; titulo: string; fundos: ManifestFundo[] }

/** Menu groups derived from the manifest: Todas, one per class (first-appearance order), MFO. Empty groups hidden. */
export function gruposDoManifest(fundosMes: ManifestFundo[]): Grupo[] {
  const fundos = ordenar(fundosMes);
  const classes: string[] = [];
  for (const f of fundosMes) if (f.classe && !classes.includes(f.classe)) classes.push(f.classe);
  const grupos: Grupo[] = [{ slug: GRUPO_TODAS, titulo: "Todas", fundos }];
  for (const c of classes) grupos.push({ slug: slugClasse(c), titulo: c, fundos: fundos.filter((f) => f.classe === c) });
  grupos.push({ slug: GRUPO_MFO, titulo: "MFO / Exclusivos", fundos: fundos.filter((f) => f.mfo_exclusivo) });
  return grupos.filter((g) => g.fundos.length > 0);
}

export function grupoPorSlug(m: Manifest, comp: string, slug: string): Grupo | undefined {
  return gruposDoManifest(fundosDoManifest(m, comp)).find((g) => g.slug === slug);
}

export function rotuloMes(comp: string): string {
  const [a, mm] = comp.split("-").map(Number);
  if (!a || !mm) return comp;
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, mm - 1, 15)));
}
