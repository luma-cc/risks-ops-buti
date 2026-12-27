// Pure, client-safe rules of the Cotas module (validation, SharePoint path, XML header).
import { XMLParser, XMLValidator } from "fast-xml-parser";
export const DOMINIO_COTAS = "butiainvestimentos.com.br";
/** Document library on the tenant root site (no /sites/ path). */
export const BIBLIOTECA_COTAS = "OPERACOES";
export const PASTA_COTAS = ["Reportes", "Cotas"] as const;
export const PAPEIS_COTAS = ["admin", "operador", "leitor"] as const;
export type PapelCotas = (typeof PAPEIS_COTAS)[number];
export const CAMPOS_CABECALHO = [
  "nome", "cnpj", "dtposicao", "valorcota", "quantidade", "patliq",
  "valorativos", "valorreceber", "valorpagar", "vlcotasemitir", "vlcotasresgatar",
] as const;
export type CabecalhoCotas = Record<(typeof CAMPOS_CABECALHO)[number], string | null>;

/** True for a real calendar date written AAAA-MM-DD. */
export function dataValida(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [a = 0, m = 0, d = 0] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
export const codigoValido = (s: unknown): s is string => typeof s === "string" && s.length <= 100 && /^[A-Za-z0-9_-]+$/.test(s);

/** Folder segments for a date: Reportes/Cotas/AAAA/MM/DD. */
export function segmentosPasta(data: string): string[] {
  if (!dataValida(data)) throw new Error("Data inválida");
  const [a = "", m = "", d = ""] = data.split("-");
  return [...PASTA_COTAS, a, m, d];
}
export const caminhoPasta = (data: string) => segmentosPasta(data).join("/");

/** dd/mm/aaaa ⇄ AAAA-MM-DD. */
export function brParaIso(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return dataValida(iso) ? iso : null;
}
export const isoParaBr = (s: string) => s.split("-").reverse().join("/");

/** Last weekday before `hojeIso` (holidays not considered). */
export function ultimoDiaUtil(hojeIso: string, feriados: readonly string[] = []): string {
  const [a = 0, m = 1, d = 1] = hojeIso.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  do dt.setUTCDate(dt.getUTCDate() - 1); while ([0, 6].includes(dt.getUTCDay()) || feriados.includes(dt.toISOString().slice(0, 10)));
  return dt.toISOString().slice(0, 10);
}
export const hojeSaoPaulo = (agora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);

/** Lowercase, no accents, only letters/digits → used to match folder and site names. */
export const normalizarNome = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const emailCotasValido = (s: string) => new RegExp(`^[a-z0-9._%+-]+@${DOMINIO_COTAS.replace(/\./g, "\\.")}$`).test(s.trim().toLowerCase());

/** Decodes ISO-8859-1 bytes and returns only the header fields; the rest of the file is ignored. */
export function lerCabecalhoXml(bytes: Uint8Array): CabecalhoCotas {
  const texto = new TextDecoder("iso-8859-1").decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(texto) || XMLValidator.validate(texto) !== true) throw new Error("XML inválido ou com declaração de entidades não permitida.");
  const xml: unknown = new XMLParser({ parseTagValue: false, ignoreAttributes: true, trimValues: true }).parse(texto);
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  if (!obj(xml)) throw new Error("XML sem fundo/header.");
  const raiz = Object.values(xml).find((v) => obj(v) && "fundo" in v);
  const fundo = xml["fundo"] ?? (obj(raiz) ? raiz["fundo"] : null);
  const bloco = obj(fundo) ? fundo["header"] : null;
  if (!obj(bloco)) throw new Error("XML deve conter exatamente um fundo/header.");
  const out = {} as CabecalhoCotas;
  for (const c of CAMPOS_CABECALHO) {
    const valor = bloco[c];
    out[c] = typeof valor === "string" ? valor : null;
  }
  return out;
}

/** Only the app's own addresses may receive invitation links; anything else falls back to the published one. */
export const ORIGENS_CONVITE = ["https://ops-and-risks.lovable.app", "https://id-preview--99c0cfa7-b266-44ee-970a-1317b28e33e3.lovable.app"] as const;
export const origemConvite = (origem: string | null | undefined): string => ORIGENS_CONVITE.find((o) => o === origem) ?? ORIGENS_CONVITE[0];

/** Manual XML upload limit (real files are under 300 KB). */
export const TAMANHO_MAX_XML = 5 * 1024 * 1024;
export const BASE64_MAX_XML = Math.ceil(TAMANHO_MAX_XML / 3) * 4;
