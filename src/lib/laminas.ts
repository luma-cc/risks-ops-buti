// Data layer: reads static JSON per competência from src/data/laminas/<AAAA-MM>/.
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

import manifestJson from "../data/laminas/manifest.json";

const indexFiles = import.meta.glob<{ default: IndexItem[] }>("../data/laminas/*/index.json");
const laminaFiles = import.meta.glob<{ default: Lamina }>(["../data/laminas/*/*.json", "!../data/laminas/*/index.json"]);

export interface ManifestFundo {
  slug: string;
  nome_oficial: string | null;
  classe: string | null;
  mfo_exclusivo: boolean;
  benchmark: string | null;
  erros: number;
}
interface Manifest {
  competencia_mais_recente: string;
  competencias: { id: string; competencia: string; fundos: ManifestFundo[] }[];
}
export const manifest = manifestJson as Manifest;

const pastas = () => Object.keys(indexFiles).map((p) => p.split("/").at(-2)!);

/** Months offered: those in the manifest that have a data folder (latest first). Falls back to folder scan. */
export function listarCompetencias(): [string, ...string[]] {
  const existentes = new Set(pastas());
  let lista = manifest.competencias.map((c) => c.id).filter((id) => existentes.has(id));
  if (!lista.length) lista = [...existentes];
  lista.sort().reverse();
  const recente = manifest.competencia_mais_recente;
  if (lista.includes(recente)) lista = [recente, ...lista.filter((c) => c !== recente)];
  return lista as [string, ...string[]];
}

export function fundosDoManifest(comp: string): ManifestFundo[] {
  return manifest.competencias.find((c) => c.id === comp)?.fundos ?? [];
}
export function fundoDoManifest(slug: string, comp: string) {
  return fundosDoManifest(comp).find((f) => f.slug === slug);
}

export const ORDEM_CLASSES = ["Renda Fixa / Crédito", "Previdência", "Multimercado", "Ações"];

export async function carregarIndex(comp: string): Promise<IndexItem[]> {
  const f = indexFiles[`../data/laminas/${comp}/index.json`];
  if (!f) throw new Error("Competência não encontrada");
  return (await f()).default;
}

export async function carregarLamina(slug: string, comp: string): Promise<Lamina | null> {
  const f = laminaFiles[`../data/laminas/${comp}/${slug}.json`];
  if (!f) return null;
  return (await f()).default;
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
