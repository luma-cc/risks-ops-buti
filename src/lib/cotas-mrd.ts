// Pure mrd.xlsx rules (market data file). No I/O; the server reader supplies cell grids.
import { brParaIso, dataValida } from "./cotas";
import { textoNormal } from "./cotas-extrato";

export interface Celula { v: string; t: "n" | "s" | "e" | "b" | "vazio" }
export type Grade = Celula[][];
export const SERIES_MRD = ["cdi", "ibovespa", "ida_ipca_infra", "ima_geral", "ima_b_5", "ipca"] as const;
export type SerieMrd = (typeof SERIES_MRD)[number];
export const LIMITES_PADRAO: Partial<Record<SerieMrd, number>> = { ibovespa: 0.05, ida_ipca_infra: 0.015, ima_geral: 0.015, ima_b_5: 0.015 };
export const arquivoMrd = (nome: string) => /^mrd\.xlsx$/i.test(nome);
export const chaveApelido = (nome: string) => textoNormal(nome).replace(/\s+/g, " ").trim();

/** Most recent mrd.xlsx of a folder (case-insensitive name); null when none. */
export function escolherMrd<T extends { nome: string; modificado: string; arquivo: boolean }>(itens: readonly T[]): T | null {
  return itens.filter((i) => i.arquivo && arquivoMrd(i.nome)).sort((a, b) => b.modificado.localeCompare(a.modificado))[0] ?? null;
}

const vazia = (c: Celula | undefined) => !c || c.t === "vazio" || (c.t === "s" && c.v.trim() === "");
const cab = (s: string) => textoNormal(s).replace(/\s+/g, " ").trim();
function coluna(linha: Celula[], nome: string, prefixo = false) {
  const alvo = cab(nome);
  return linha.findIndex((c) => c?.t === "s" && (prefixo ? cab(c.v).startsWith(alvo) : cab(c.v) === alvo));
}
export function serialParaIso(n: number) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return d.toISOString().slice(0, 10);
}
function dataCelula(c: Celula): string | null {
  if (c.t === "n" && /^\d+(\.\d+)?$/.test(c.v)) return serialParaIso(Number(c.v));
  if (c.t === "s") { const s = c.v.trim(); if (/^\d{4}-\d{2}-\d{2}/.test(s) && dataValida(s.slice(0, 10))) return s.slice(0, 10); if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) { const iso = brParaIso(s); return iso && dataValida(iso) ? iso : null; } }
  return null;
}
function numeroCelula(c: Celula): number | null {
  if (c.t !== "n") return null;
  const n = Number(c.v); return Number.isFinite(n) ? n : null;
}
const motivoCelula = (c: Celula | undefined) => vazia(c) ? "célula vazia" : c!.t === "e" ? `erro ${c!.v}` : c!.t === "s" ? `texto "${c!.v.slice(0, 40)}"` : "valor inválido";

export interface LinhaIndiceMrd { nome: string; data: string; valor: number }
export type Leitura<T> = { ok: true; linhas: T[] } | { ok: false; erro: string };

/** "indices" tab: columns by header name in row 1; any empty/text/error value rejects the whole tab. */
export function lerAbaIndices(g: Grade): Leitura<LinhaIndiceMrd> {
  const h = g[0] ?? [];
  const cN = coluna(h, "Asset's Name"), cD = coluna(h, "Date"), cV = coluna(h, "NAV/Closing Price Adjusted for Corporate Actions");
  const faltam = [cN < 0 && "Asset's Name", cD < 0 && "Date", cV < 0 && "NAV/Closing Price Adjusted for Corporate Actions"].filter(Boolean);
  if (faltam.length) return { ok: false, erro: `Aba "indices": cabeçalho não encontrado na linha 1: ${faltam.join(", ")}.` };
  const linhas: LinhaIndiceMrd[] = [];
  for (let i = 1; i < g.length; i++) {
    const r = g[i] ?? [], n = r[cN], d = r[cD], v = r[cV];
    if (vazia(n) && vazia(d) && vazia(v)) continue;
    if (vazia(n) || n!.t !== "s") return { ok: false, erro: `Aba "indices", linha ${i + 1}: nome do ativo ${motivoCelula(n)}.` };
    const data = d ? dataCelula(d) : null;
    if (!data) return { ok: false, erro: `Aba "indices", linha ${i + 1}: data ${motivoCelula(d)}.` };
    const valor = v ? numeroCelula(v) : null;
    if (valor === null) return { ok: false, erro: `Aba "indices", linha ${i + 1} (${n!.v}): valor ${motivoCelula(v)}.` };
    linhas.push({ nome: n!.v.trim(), data, valor });
  }
  if (!linhas.length) return { ok: false, erro: `Aba "indices" sem linhas de dados.` };
  return { ok: true, linhas };
}

export interface LinhaSelic { data: string; taxa: number }
/** "selic" tab: "Date" + rate column (header starting "NAV/Closing Price"); formula columns are never read. */
export function lerAbaSelic(g: Grade): Leitura<LinhaSelic> {
  const h = g[0] ?? [];
  const cD = coluna(h, "Date"), cV = coluna(h, "NAV/Closing Price", true);
  if (cD < 0 || cV < 0) return { ok: false, erro: `Aba "selic": cabeçalho "Date" ou "NAV/Closing Price..." não encontrado na linha 1.` };
  const linhas: LinhaSelic[] = [];
  for (let i = 1; i < g.length; i++) {
    const r = g[i] ?? [], d = r[cD], v = r[cV];
    if (vazia(d) && vazia(v)) continue;
    const data = d ? dataCelula(d) : null;
    if (!data) return { ok: false, erro: `Aba "selic", linha ${i + 1}: data ${motivoCelula(d)}.` };
    const taxa = v ? numeroCelula(v) : null;
    if (taxa === null) return { ok: false, erro: `Aba "selic", linha ${i + 1}: taxa ${motivoCelula(v)}.` };
    if (taxa <= -1 || taxa >= 1) return { ok: false, erro: `Aba "selic", linha ${i + 1}: taxa ${taxa} fora do formato decimal (ex.: 0,0765).` };
    linhas.push({ data, taxa });
  }
  return { ok: true, linhas };
}
export const fatorSelicDiario = (taxa: number) => Math.pow(1 + taxa, 1 / 252);

export interface Apelido { apelido: string; tipo: "indice" | "fundo"; alvo: string }
export interface FundoCadastro { cod_carteira: string; cod_arquivo: string; cod_quantum?: string | null; apelido?: string | null }
export interface Mapeamento {
  indices: { data: string; serie: SerieMrd; valor: number }[];
  cotas: { data: string; cod_carteira: string; cota: number }[];
  naoMapeados: { nome: string; linhas: number; sugestao: string | null }[];
  avisos: string[];
}
const ehExMasterLongBiased = (nome: string) => {
  const n = chaveApelido(nome);
  return n === "LONG BIASED FIAX" || n.includes("LONG BIASED MASTER");
};
const SINONIMOS: Record<string, string> = { ACOES: "FIA", MULTIMERCADO: "FIM", PREVIDENCIA: "PREV", PREVIDENCIARIO: "PREV", DEBENTURES: "DEB", INFRAESTRUTURA: "INFRA", EXTERIOR: "IE" };
const IGNORAR = new Set(["BUTIA", "FI", "FIF", "RESP", "LIMITADA", "DE", "EM", "NO", "INVESTIMENTO", "SEG", "CREDITO", "PRIVADO"]);
const tokens = (s: string) => new Set(textoNormal(s).split(/[^A-Z0-9]+/).filter((t) => t && !IGNORAR.has(t)).map((t) => SINONIMOS[t] ?? t));
const DISCRIMINANTES = ["CIC", "PREV"];
/** Most likely registered fund: overlap with cod_carteira tokens, minus extra tokens and CIC/PREV mismatches; cod_arquivo breaks ties. Admin confirms. */
export function sugerirFundo(nome: string, fundos: readonly FundoCadastro[]): string | null {
  const a = tokens(nome.replace(/RENDA FIXA/gi, "RF"));
  let melhor: { cod: string; nota: number; desempate: number } | null = null;
  for (const f of fundos) {
    const b = tokens(f.cod_carteira.replace(/_/g, " ")), arq = tokens(f.cod_arquivo.replace(/[_ ]/g, " "));
    let comum = 0, extras = 0, desempate = 0;
    for (const t of b) if (a.has(t)) comum++; else extras++;
    for (const t of arq) if (a.has(t)) desempate++;
    const nota = comum - extras - DISCRIMINANTES.filter((t) => a.has(t) !== b.has(t)).length;
    if (comum > 0 && (!melhor || nota > melhor.nota || (nota === melhor.nota && desempate > melhor.desempate))) melhor = { cod: f.cod_carteira, nota, desempate };
  }
  return melhor?.cod ?? null;
}
export function mapearIndices(linhas: readonly LinhaIndiceMrd[], apelidos: readonly Apelido[], fundos: readonly FundoCadastro[]): Mapeamento {
  const porChave = new Map(apelidos.map((a) => [a.apelido, a]));
  const cods = new Set(fundos.map((f) => f.cod_carteira));
  const out: Mapeamento = { indices: [], cotas: [], naoMapeados: [], avisos: [] };
  const sem = new Map<string, number>();
  const quantum = new Map(fundos.filter((f) => f.cod_quantum).map((f) => [chaveApelido(f.cod_quantum!), f.cod_carteira]));
  const apelidosSemQuantum = new Map(fundos.filter((f) => !f.cod_quantum && f.apelido).map((f) => [chaveApelido(f.apelido!), f.cod_carteira]));
  const avisos = new Set<string>();
  for (const l of linhas) {
    const chave = chaveApelido(l.nome), a = porChave.get(chave);
    if (ehExMasterLongBiased(l.nome)) {
      sem.set(l.nome, (sem.get(l.nome) ?? 0) + 1);
      avisos.add(`${l.nome}: ex-master Long_Biased_FIAx ignorado; o fundo correto é Long_Biased_FIA.`);
    } else if (a?.tipo === "indice" && (SERIES_MRD as readonly string[]).includes(a.alvo)) out.indices.push({ data: l.data, serie: a.alvo as SerieMrd, valor: l.valor });
    else if (a?.tipo === "fundo" && cods.has(a.alvo) && !ehExMasterLongBiased(a.alvo)) out.cotas.push({ data: l.data, cod_carteira: a.alvo, cota: l.valor });
    else if (quantum.has(chave)) out.cotas.push({ data: l.data, cod_carteira: quantum.get(chave)!, cota: l.valor });
    else if (apelidosSemQuantum.has(chave)) out.cotas.push({ data: l.data, cod_carteira: apelidosSemQuantum.get(chave)!, cota: l.valor });
    else sem.set(l.nome, (sem.get(l.nome) ?? 0) + 1);
  }
  out.naoMapeados = [...sem].map(([nome, n]) => ({ nome, linhas: n, sugestao: ehExMasterLongBiased(nome) ? null : sugerirFundo(nome, fundos) })).sort((x, y) => x.nome.localeCompare(y.nome));
  out.avisos = [...avisos];
  return out;
}

export type LinhaIndices = { data: string } & Partial<Record<SerieMrd, number | null>>;
export interface AlertaIndice { serie: SerieMrd; data: string; tipo: "cdi_parado" | "variacao" | "sem_dado"; mensagem: string }
/** Warnings only (never block): CDI not growing, daily move above the series limit, missing value on the last business day. */
export function alertasIndices(linhas: readonly LinhaIndices[], limites: Partial<Record<SerieMrd, number>>, ultimoDiaUtil: string, nomes: Record<SerieMrd, string>): AlertaIndice[] {
  const ord = [...linhas].sort((a, b) => a.data.localeCompare(b.data));
  const out: AlertaIndice[] = [];
  for (const s of SERIES_MRD) {
    const pts = ord.filter((l) => typeof l[s] === "number").map((l) => ({ data: l.data, v: l[s] as number }));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      if (s === "cdi" && b.v <= a.v) out.push({ serie: s, data: b.data, tipo: "cdi_parado", mensagem: `CDI não cresceu de ${a.data} para ${b.data}.` });
      const lim = limites[s];
      if (lim !== undefined && a.v !== 0 && Math.abs(b.v / a.v - 1) > lim) out.push({ serie: s, data: b.data, tipo: "variacao", mensagem: `${nomes[s]} variou ${((b.v / a.v - 1) * 100).toFixed(2).replace(".", ",")}% em ${b.data} (limite ${(lim * 100).toFixed(1).replace(".", ",")}%).` });
    }
    if (!ord.some((l) => l.data === ultimoDiaUtil && typeof l[s] === "number")) out.push({ serie: s, data: ultimoDiaUtil, tipo: "sem_dado", mensagem: `${nomes[s]} sem dado no último dia útil (${ultimoDiaUtil}).` });
  }
  return out;
}
