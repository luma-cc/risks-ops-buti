import Decimal from "decimal.js";
import { brParaIso, dataValida, ultimoDiaUtil } from "./cotas";

export interface LinhaExtrato { nome: string; conta: string; estrutura: string; cnpj: string; codigoCvm: string; data: string; lancamento: string; financeiro: string; saldo: string; tipo: "Aplicação" | "Resgate" | "Outros" }
export interface BlocoExtrato { cnpj: string; data: string; arquivo: string; pasta: string; referencia: string; linhas: LinhaExtrato[] }
export const textoNormal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
export function classificarLancamento(s: string): LinhaExtrato["tipo"] {
  const t = textoNormal(s);
  return t.includes("AQUISICAO DE COTAS") ? "Aplicação" : t.includes("RESGATE DE COTAS") ? "Resgate" : "Outros";
}
export const arquivoExtrato = (nome: string) => /^CaixaExtrato[^/\\]*\.xlsx$/i.test(nome);
export function referenciaArquivo(arquivo: string, modificado: string): string {
  const m = /(\d{14})(?=\D|$)/.exec(arquivo);
  if (m?.[1]) {
    const s = m[1], iso = `${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}T${s.slice(8,10)}:${s.slice(10,12)}:${s.slice(12,14)}-03:00`;
    if (dataValida(iso.slice(0,10)) && Number.isFinite(Date.parse(iso))) return new Date(iso).toISOString();
  }
  if (!Number.isFinite(Date.parse(modificado))) throw new Error("Arquivo sem data de referência válida.");
  return new Date(modificado).toISOString();
}
export function dataLocalExtrato(referencia: string): string {
  if (!Number.isFinite(Date.parse(referencia))) throw new Error("Data de exportação inválida.");
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(referencia));
}
/** Competência padrão: último dia útil anterior à data local de exportação, nunca D0. */
export function dataCobExtrato(referencia: string, feriados: readonly string[] = []): string {
  return ultimoDiaUtil(dataLocalExtrato(referencia), feriados);
}
export function dataHoraExtrato(referencia: string): string {
  if (!Number.isFinite(Date.parse(referencia))) return "—";
  const partes = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(referencia));
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("day")}/${parte("month")} ${parte("hour")}:${parte("minute")}`;
}
export function dataExtrato(s: string): string {
  const t = s.trim();
  if (dataValida(t.slice(0,10))) return t.slice(0,10);
  const br = brParaIso(t.slice(0,10)); if (br) return br;
  if (/^\d+(\.\d+)?$/.test(t)) {
    const iso = new Date(Date.UTC(1899,11,30) + Math.floor(Number(t)) * 86400000).toISOString().slice(0,10);
    if (dataValida(iso)) return iso;
  }
  throw new Error(`Data de movimentação inválida: ${s}`);
}
export function linhasDoExtrato(tabela: string[][], ativos: readonly string[]): LinhaExtrato[] {
  const colunas = ["NOME", "CONTA", "ESTRUTURA", "CNPJ", "CODIGO CVM", "DATA", "LANCAMENTO", "FINANCEIRO", "SALDO"];
  const aliases: Record<string,string> = { "NOME DA CLASSE/SUBCLASSE":"NOME", "CONTA DA CLASSE/SUBCLASSE":"CONTA", "ESTRUTURA DO FUNDO":"ESTRUTURA", "CNPJ DA CLASSE":"CNPJ", "FINANCEIRO (R$)":"FINANCEIRO", "SALDO (R$)":"SALDO" };
  const normalizar = (v: string) => { const t = textoNormal(v.trim()); return aliases[t] ?? t; };
  const indice = tabela.findIndex((r) => colunas.every((c) => r.some((v) => normalizar(v) === c)));
  const header = tabela[indice]; if (!header) throw new Error("Extrato sem as nove colunas esperadas.");
  const pos = colunas.map((c) => header.findIndex((v) => normalizar(v) === c));
  const saida: LinhaExtrato[] = [];
  for (const row of tabela.slice(indice+1)) {
    const get = (i: number) => row[pos[i] ?? -1] ?? "";
    const cnpj = get(3).replace(/\D/g, "").padStart(14,"0");
    if (!ativos.includes(cnpj)) continue;
    const numero = (s: string) => { const v = s.trim().includes(",") ? s.replace(/\./g,"").replace(",",".") : s.trim(); if (!v || !new Decimal(v).isFinite()) throw new Error("Valor inválido no extrato."); return new Decimal(v).toString(); };
    const lancamento = get(6);
    saida.push({ nome: get(0), conta: get(1), estrutura: get(2), cnpj, codigoCvm: get(4), data: dataExtrato(get(5)), lancamento, financeiro: numero(get(7)), saldo: numero(get(8)), tipo: classificarLancamento(lancamento) });
  }
  return saida;
}
export function extratosRecentes<T extends Pick<BlocoExtrato,"cnpj"|"data"|"referencia"|"arquivo"|"pasta">>(blocos: T[]): T[] {
  const mapa = new Map<string,T>();
  for (const b of blocos) { const k = `${b.cnpj}/${b.data}`, a = mapa.get(k); if (!a || Date.parse(b.referencia) > Date.parse(a.referencia) || (b.referencia === a.referencia && `${b.arquivo}/${b.pasta}` > `${a.arquivo}/${a.pasta}`)) mapa.set(k,b); }
  return [...mapa.values()];
}
export function resumoExtrato(b: BlocoExtrato) {
  const soma = (tipo: LinhaExtrato["tipo"]) => b.linhas.filter((r) => r.tipo === tipo).reduce((s,r) => s.plus(r.financeiro), new Decimal(0)).toNumber();
  return { aplicacoes: soma("Aplicação"), resgates: soma("Resgate"), outros: soma("Outros"), saldo: Number(b.linhas.at(-1)?.saldo ?? 0), quantidade: b.linhas.length };
}
export function csvExtrato(linhas: unknown[][]) {
  return "\uFEFF" + linhas.map((r) => r.map((v) => { let s = v == null ? "" : String(v); if (/^[=+@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g,'""')}"`; }).join(";")).join("\r\n");
}