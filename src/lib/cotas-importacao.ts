import Decimal from "decimal.js";
import { CAMPOS_CABECALHO, dataValida, lerCabecalhoXml, ultimoDiaUtil } from "./cotas";
import type { Database } from "@/integrations/supabase/types";

export const VISOES_COTAS = ["MFO", "Renda fixa", "Multimercado", "Ações"] as const;
export type FundoCotas = Database["public"]["Tables"]["fundos"]["Row"];
export type VersaoCotas = Database["public"]["Tables"]["cotas_versoes"]["Row"];
export type CabecalhoImportacao = Record<(typeof CAMPOS_CABECALHO)[number], string>;
export interface AlertaCotas { codigo: string; mensagem: string; diferenca?: string; tolerancia?: string }
export interface ResultadoArquivo { arquivo: string; resultado: "Importado" | "Igual" | "Nova versão" | "Rejeitado" | "Não cadastrado"; motivo?: string; versao?: number }
export const CODIGO_LONG_BIASED_EX_MASTER = "Long_Biased_FIAx";
export const ehLongBiasedExMaster = (codigo: string) => codigo.trim().toLowerCase() === CODIGO_LONG_BIASED_EX_MASTER.toLowerCase();
export function ignorarLongBiasedExMaster(arquivo: string): ResultadoArquivo | null {
  const codigo = arquivo.replace(/\.xml$/i, "");
  return ehLongBiasedExMaster(codigo) ? { arquivo, resultado: "Não cadastrado", motivo: "Long_Biased_FIAx ignorado: ex-master incorporado em 29/10/2026; o fundo correto é Long_Biased_FIA." } : null;
}
export const ehDiaUtil = (data: string, feriados: readonly string[] = []) => dataValida(data) && ![0, 6].includes(new Date(`${data}T12:00:00Z`).getUTCDay()) && !feriados.includes(data);
export function diasPeriodo(inicio: string, fim: string, limite?: number): string[] {
  if (!dataValida(inicio) || !dataValida(fim) || inicio > fim) throw new Error("Informe um período válido, com início até o fim.");
  const quantidade = Math.round((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86400000) + 1;
  if (limite && quantidade > limite) throw new Error(`Selecione no máximo ${limite} dias por execução.`);
  return Array.from({ length: quantidade }, (_, i) => new Date(Date.parse(`${inicio}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10));
}
export function identificarFundo(arquivo: string, fundos: FundoCotas[]) {
  if (!/^[A-Za-z0-9_-]+\.xml$/i.test(arquivo)) return undefined;
  const codigo = arquivo.slice(0, -4);
  return fundos.find((f) => !!f.cod_arquivo && f.cod_carteira.toLowerCase() === codigo.toLowerCase());
}
export function prepararCabecalho(bytes: Uint8Array, fundo: Pick<FundoCotas, "cnpj">): CabecalhoImportacao {
  const cab = lerCabecalhoXml(bytes);
  const cnpj = cab.cnpj?.replace(/\D/g, "");
  if (cnpj !== fundo.cnpj) throw new Error(`CNPJ divergente: XML ${cnpj ?? "ausente"}; cadastro ${fundo.cnpj}.`);
  const out = {} as CabecalhoImportacao;
  for (const campo of CAMPOS_CABECALHO) {
    const valor = cab[campo];
    if (valor === null || valor === "") throw new Error(`Cabeçalho sem ${campo}.`);
    out[campo] = campo === "cnpj" ? cnpj : valor;
    if (!["nome", "cnpj", "dtposicao"].includes(campo) && (!/^-?\d+(?:\.\d+)?$/.test(valor) || !new Decimal(valor).isFinite())) throw new Error(`Número inválido em ${campo}: use ponto decimal.`);
  }
  const data = dataCabecalho(out);
  if (!/^\d{8}$/.test(out.dtposicao) || !dataValida(data)) throw new Error("dtposicao inválida: use AAAAMMDD.");
  return out;
}
export const dataCabecalho = (cab: CabecalhoImportacao) => `${cab.dtposicao.slice(0, 4)}-${cab.dtposicao.slice(4, 6)}-${cab.dtposicao.slice(6, 8)}`;
export function conferirCabecalho(cab: CabecalhoImportacao, dataPasta: string): AlertaCotas[] {
  const alertas: AlertaCotas[] = [];
  const pl = new Decimal(cab.patliq);
  // These XML fields are used ONLY in the reconciliation, never as realized flows.
  const calculado = new Decimal(cab.valorativos).plus(cab.valorreceber).minus(cab.valorpagar).minus(cab.vlcotasemitir).minus(cab.vlcotasresgatar);
  const diferenca = pl.minus(calculado).abs();
  if (diferenca.gt("0.05")) alertas.push({ codigo: "PL", mensagem: "PL difere de ativos + a receber − a pagar − a emitir − a resgatar (XML).", diferenca: diferenca.toFixed(2), tolerancia: "0.05" });
  const tolerancia = Decimal.max(1, new Decimal(cab.quantidade).abs().times("0.0000002"));
  const difCota = new Decimal(cab.valorcota).times(cab.quantidade).minus(pl).abs();
  if (difCota.gt(tolerancia)) alertas.push({ codigo: "COTA_PL", mensagem: "Cota × quantidade difere do PL além da tolerância.", diferenca: difCota.toFixed(7), tolerancia: tolerancia.toString() });
  if (dataCabecalho(cab) !== dataPasta) alertas.push({ codigo: "DATA", mensagem: `Data do XML ${dataCabecalho(cab)} diferente da pasta escolhida ${dataPasta}.` });
  return alertas;
}
export async function hashConteudo(bytes: Uint8Array): Promise<string> {
  const copia = new Uint8Array(bytes.length); copia.set(bytes);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", copia)), (n) => n.toString(16).padStart(2, "0")).join("");
}
export function decidirVersao(hash: string, anteriores: Pick<VersaoCotas, "hash" | "versao">[]) {
  const igual = anteriores.find((v) => v.hash === hash);
  if (igual) return { resultado: "Igual" as const, versao: igual.versao };
  const ultima = Math.max(0, ...anteriores.map((v) => v.versao));
  return { resultado: ultima ? "Nova versão" as const : "Importado" as const, versao: ultima + 1 };
}
export function ultimaVersao<T extends Pick<VersaoCotas, "data" | "fundo_id" | "versao">>(versoes: T[]): T[] {
  const mapa = new Map<string, T>();
  for (const v of versoes) { const key = `${v.data}/${v.fundo_id}`; if ((mapa.get(key)?.versao ?? 0) < v.versao) mapa.set(key, v); }
  return [...mapa.values()];
}
export function alertasVersao(v?: Pick<VersaoCotas, "alertas">): AlertaCotas[] {
  return Array.isArray(v?.alertas) ? v.alertas.filter((a): a is { codigo: string; mensagem: string } => !!a && typeof a === "object" && !Array.isArray(a) && typeof a["codigo"] === "string" && typeof a["mensagem"] === "string") : [];
}
export function statusFundo(fundo: Pick<FundoCotas, "esperado_diario"> & Partial<Pick<FundoCotas, "encerramento">>, data: string, versao?: Pick<VersaoCotas, "alertas">, feriados: readonly string[] = []) {
  if (fundo.encerramento && data > fundo.encerramento) return "Encerrado";
  if (!ehDiaUtil(data, feriados)) return "Sem expediente";
  if (versao) return alertasVersao(versao).length ? "Com alerta" : "Recebido";
  return fundo.esperado_diario && ehDiaUtil(data) ? "Pendente" : "—";
}
export const variacao = (atual?: number, anterior?: number) => atual === undefined || anterior === undefined || anterior === 0 ? null : (atual / anterior - 1) * 100;
export function linhasDia(fundos: FundoCotas[], versoes: VersaoCotas[], data: string, visao: string, feriados: readonly string[] = []) {
  const atuais = ultimaVersao(versoes);
  return fundos.filter((f) => !!f.cod_arquivo && (visao === "Todas" || f.visao_butia === visao)).map((fundo) => {
    const atual = atuais.find((v) => v.fundo_id === fundo.id && v.data === data);
    const anterior = atuais.find((v) => v.fundo_id === fundo.id && v.data === ultimoDiaUtil(data, feriados));
    return { fundo, atual, status: statusFundo(fundo, data, atual, feriados), variacaoCota: variacao(atual?.valorcota, anterior?.valorcota), variacaoPl: variacao(atual?.patliq, anterior?.patliq) };
  });
}
export async function processarArquivosIsolados<T>(arquivos: T[], processar: (arquivo: T) => Promise<ResultadoArquivo>, nome: (arquivo: T) => string) {
  const resultados: ResultadoArquivo[] = [];
  for (const arquivo of arquivos) {
    try { resultados.push(await processar(arquivo)); }
    catch { resultados.push({ arquivo: nome(arquivo), resultado: "Rejeitado", motivo: "Falha de rede ou de processamento. Tente novamente este arquivo." }); }
  }
  return resultados;
}
export const semPasta = (status?: number) => status === 404;
export function csvSerie(fundos: FundoCotas[], versoes: VersaoCotas[], inicio: string, fim: string, visao: string, feriados: readonly string[] = []) {
  diasPeriodo(inicio, fim);
  const recentes = ultimaVersao(versoes);
  const escape = (v: unknown) => { const s = v == null ? "" : String(v); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const cab = ["data", "cod_carteira", "visao_butia", "valorcota", "quantidade", "patliq", "valorativos", "valorreceber", "valorpagar", "vlcotasemitir", "vlcotasresgatar", "status", "versao", "importado_em"];
  const linhas: unknown[][] = [cab];
  for (const data of diasPeriodo(inicio, fim)) for (const fundo of fundos.filter((f) => !!f.cod_arquivo && (visao === "Todas" || f.visao_butia === visao))) {
    const v = recentes.find((r) => r.data === data && r.fundo_id === fundo.id);
    const status = statusFundo(fundo, data, v, feriados);
    if (!v && status === "—") continue;
    linhas.push([data, fundo.cod_carteira, fundo.visao_butia, v?.valorcota, v?.quantidade, v?.patliq, v?.valorativos, v?.valorreceber, v?.valorpagar, v?.vlcotasemitir, v?.vlcotasresgatar, status, v?.versao, v?.importado_em]);
  }
  return linhas.map((l) => l.map(escape).join(";")).join("\r\n");
}
export const headCotas = (titulo: string, descricao: string) => ({ meta: [{ title: `${titulo} · Cotas · Butiá Ops & Risks` }, { name: "description", content: descricao }, { property: "og:title", content: `${titulo} · Cotas · Butiá Ops & Risks` }, { property: "og:description", content: descricao }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] });
