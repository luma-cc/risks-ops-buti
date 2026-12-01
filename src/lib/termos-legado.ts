// Legacy cut-off and "Aceito (legado)" overlays: pure helpers, never change source rows.
export const DATA_CORTE_PADRAO = "2026-11-27";
export type ListaAceite = "genial" | "conferencia" | "trocas" | "datas";
export interface Aceite { lista: ListaAceite; chave: string; ate: string | null; observacao: string; aceito_em: string; aceito_por: string }
export type MarcaLegado = "pre-app" | "validado pelo adm" | null;
export const ROTULO_ACEITO = "Aceito (legado)";

/** Items up to the cut-off: "validado pelo adm" when confirmed by an admin snapshot, else "pre-app". */
export const marcaLegado = (data: string | null | undefined, corte: string, validado: boolean): MarcaLegado =>
  validado ? "validado pelo adm" : data && data <= corte ? "pre-app" : null;

/** Acceptance for a row: exact key, or a bulk ("*") acceptance covering its date. */
export function aceiteDe(aceites: Aceite[], lista: ListaAceite, chave: string, data?: string | null): Aceite | null {
  return aceites.find((a) => a.lista === lista && a.chave === chave)
    ?? aceites.find((a) => a.lista === lista && a.chave === "*" && !!a.ate && !!data && data <= a.ate) ?? null;
}
export const chaveDivergencia = (d: { tipo: string; data: string; papel: string; linha?: number | undefined; contratos?: string[] | undefined }) =>
  [d.tipo, d.data, d.papel, d.linha ?? "", (d.contratos ?? []).join(" ")].join("|");
export const chaveSaldo = (uploadId: string) => `saldo|${uploadId}`;

export type FiltroAceite = "pendentes" | "aceitos" | "todos";
export const filtrarAceite = <T,>(xs: T[], f: FiltroAceite, aceito: (x: T) => boolean) =>
  xs.filter((x) => f === "todos" || (f === "aceitos") === aceito(x));

// Estoque x Entradas
export interface LinhaEstoque { contrato: string; ativo: string; qtd: number; vencimento: string; corretora: string; conta?: string }
export interface EntradaEstoque { id: string; data_operacao: string; ativo: string; vencimento: string; fundo?: string; qtd_aberta?: number | null; status?: string; contratos: string[]; corretora?: string | number | null }
export interface OperacaoGenial { data: string; papel: string; qtde: number; liquidacao: string; encerrado: boolean }
export const tickerRaiz = (s: string) => s.toUpperCase().replace(/T$/, "").replace(/\s+/g, "");

export function reconciliarEstoque(p: {
  snapshot: LinhaEstoque[]; entradas: EntradaEstoque[]; contratosComEvento: Set<string>; genial: OperacaoGenial[];
}) {
  const comEntrada = new Set(p.entradas.flatMap((e) => e.contratos));
  const noSnap = new Set(p.snapshot.map((l) => l.contrato));
  const semEntrada = p.snapshot.filter((l) => !comEntrada.has(l.contrato));
  const sumiram = p.entradas.filter((e) => (e.status ?? "").startsWith("Aberto") && (e.qtd_aberta ?? 1) > 0
    && !e.contratos.some((c) => noSnap.has(c)) && !e.contratos.some((c) => p.contratosComEvento.has(c)));
  const chaveOp = (ativo: string, venc: string, data?: string) => `${tickerRaiz(ativo)}|${venc}${data ? `|${data}` : ""}`;
  const abertos = new Set(p.snapshot.map((l) => chaveOp(l.ativo, l.vencimento)));
  const entradasChave = new Set(p.entradas.map((e) => chaveOp(e.ativo, e.vencimento, e.data_operacao)));
  const genialSemPar = p.genial.filter((g) => !g.encerrado && !abertos.has(chaveOp(g.papel, g.liquidacao)) && !entradasChave.has(chaveOp(g.papel, g.liquidacao, g.data)));
  return { semEntrada, sumiram, genialSemPar };
}

/** What blocks the brokerage calculation for an open contract (empty = valid stock). */
export function impedimentosCorretagem(c: { vencimento: string; preco?: number | null; corretora?: string | number | null; entrada: { data_operacao?: string | null; preco_spot?: number | null } | null }, dataSnapshot: string): string[] {
  const out: string[] = [];
  if (c.vencimento < dataSnapshot) out.push("Vencimento anterior ao snapshot");
  if (!c.entrada) out.push("Sem entrada correspondente");
  else {
    if (c.entrada.preco_spot == null) out.push("Sem preço à vista");
    if (!c.entrada.data_operacao) out.push("Sem data da operação");
  }
  if (c.preco == null) out.push("Sem preço a termo");
  if (c.corretora == null || String(c.corretora).trim() === "") out.push("Sem corretora");
  return out;
}
export function csvLinhas(cab: string[], rows: unknown[][]) {
  const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  return "\uFEFF" + [cab, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}
