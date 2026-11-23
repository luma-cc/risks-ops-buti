// Data layer: fetches static JSON from public/data/ (manifest.json and <AAAA-MM>/<slug>.json) using BASE_URL.
// The app never computes returns — it only formats what's in the JSON.

export type Valor = number | null;

export interface IndexItem {
  slug: string;
  aba: string;
  cnpj: string;
  competencia: string;
  benchmark: string;
  graficos: string[];
  campos_manuais_pendentes: string[];
  erros: string[];
  avisos: string[];
}

export interface Grafico {
  papel: string;
  titulo_na_aba: string | null;
  tipo_excel?: string;
  datas?: string[];
  series?: { nome: string; tipo_serie?: string; escala?: string; valores: Valor[] }[];
  itens?: { nome: string; participacao: number }[];
  faixas?: string[];
  participacao?: number[];
  participacao_acumulada?: number[];
  categorias?: string[];
  perdido_na_versao_valor?: boolean;
  observacao?: string;
}

export interface Lamina {
  fundo: {
    slug: string;
    aba: string;
    cnpj: string;
    benchmark: string;
    nome_oficial: string | null;
    nivel_risco_1_a_5: number | null;
    morningstar_estrelas: number | null;
    premios: string[];
  };
  competencia: string;
  competencia_texto: string;
  rentabilidade_anual: { anos: number[]; linhas: { rotulo: string; valores: Record<string, Valor> }[] };
  rentabilidade_mensal: {
    ano: number;
    exibir_na_lamina: boolean;
    linhas: Record<string, { meses: Valor[]; ano: Valor; acumulado: Valor }>;
  }[];
  perfil_risco_retorno: { colunas: string[]; linhas: { rotulo: string; valores: Record<string, Valor> }[] } | null;
  patrimonio: { rotulo: string; valor: Valor }[];
  graficos: Grafico[];
  secoes_texto: { lado: string; titulo: string; texto: string }[];
  notas: string[];
  avisos: string[];
  campos_manuais_pendentes: string[];
}

import { queryOptions } from "@tanstack/react-query";

export interface ManifestFundo {
  slug: string;
  nome_interno?: string | null;
  nome_oficial: string | null;
  classe: string | null;
  mfo_exclusivo: boolean;
  benchmark: string | null;
  erros: number;
  ordem?: number | null;
  aba?: string | null;
}
export interface Manifest {
  competencia_mais_recente: string;
  competencias: { id: string; competencia: string; fundos: ManifestFundo[] }[];
}

const base = () => {
  const b = import.meta.env.BASE_URL || "/";
  return b.endsWith("/") ? b : `${b}/`;
};
export const urlDados = (caminho: string) => `${base()}data/${caminho}`;

async function getJson<T>(caminho: string): Promise<T | null> {
  const r = await fetch(urlDados(caminho));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Falha ao carregar ${caminho}`);
  const ct = r.headers.get("content-type") ?? "";
  if (!ct.includes("json")) return null; // SPA fallback html => missing file
  return (await r.json()) as T;
}

export const manifestQuery = () =>
  queryOptions({
    queryKey: ["manifest"],
    queryFn: async () => {
      const m = await getJson<Manifest>("manifest.json");
      if (!m) throw new Error("Manifest não encontrado");
      return m;
    },
    staleTime: 5 * 60_000,
  });

export const indexQuery = (comp: string) =>
  queryOptions({ queryKey: ["index", comp], queryFn: async () => (await getJson<IndexItem[]>(`${comp}/index.json`)) ?? [], staleTime: 5 * 60_000 });

export const laminaQuery = (slug: string, comp: string) =>
  queryOptions({ queryKey: ["lamina", comp, slug], queryFn: () => getJson<Lamina>(`${comp}/${slug}.json`), staleTime: 5 * 60_000 });

/** Months from the manifest, latest first (competencia_mais_recente on top). */
export function listarCompetencias(m: Manifest): string[] {
  const lista = m.competencias.map((c) => c.id).sort().reverse();
  const r = m.competencia_mais_recente;
  return lista.includes(r) ? [r, ...lista.filter((c) => c !== r)] : lista;
}

export function fundosDoManifest(m: Manifest, comp: string): ManifestFundo[] {
  return m.competencias.find((c) => c.id === comp)?.fundos ?? [];
}

export function nomeFundo(l: { nome_oficial?: string | null; aba: string }) {
  return l.nome_oficial || `Butiá ${l.aba}`;
}


// ---------- pt-BR formatting ----------
const pct = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export const fmtPct = (v: Valor | undefined) => (v == null ? "-" : `${pct.format(v * 100)}%`);
export const fmtBRL = (v: Valor | undefined) => (v == null ? "-" : brl.format(v));
export const fmtNum = (v: Valor | undefined) => (v == null ? "-" : num.format(v));

/** Rows whose label is a count (e.g. "Meses acima do CDI") are integers, not fractions. */
export function fmtPerfil(rotulo: string, v: Valor | undefined) {
  if (v == null) return "-";
  if (/^(meses|n[uú]mero|qtd)/i.test(rotulo)) return fmtNum(v);
  if (/(^PL|patrim)/i.test(rotulo)) return fmtBRL(v);
  return fmtPct(v);
}

export const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
