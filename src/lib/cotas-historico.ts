import Decimal from "decimal.js";
import { dataValida } from "./cotas";
import { ehLongBiasedExMaster } from "./cotas-importacao";
import type { Database } from "@/integrations/supabase/types";

export type LinhaHist = Database["public"]["Tables"]["cotas_hist"]["Row"];
export type LinhaIndice = Database["public"]["Tables"]["indices"]["Row"];
export type ConsultaHist = Database["public"]["Views"]["cotas_hist_consulta"]["Row"];
export type FundoHist = Database["public"]["Functions"]["cotas_hist_fundos"]["Returns"][number];
export const TAM_PAGINA_HIST = 100;
export const CAMPOS_INDICES = ["cdi", "ibovespa", "ida_ipca_infra", "ima_geral", "ima_b_5", "ipca"] as const;
export const NOMES_INDICES = ["CDI", "Ibovespa", "IDA-IPCA Infra", "IMA Geral", "IMA-B 5", "IPCA"] as const;
export const ORDEM_HIST = ["PLUS_CP_RF", "TOP_CP_RF", "TOP_CP_CIC", "TOP_PREV_FIFE", "TOP_PREV_ICATU", "Debentures_INFRA_RF", "Excellence_FIM", "Excellence_CIC", "Excellence_PREV_FIM", "Excellence_PREV_CIC", "Fundamental_FIA", "Fundamental_CIC", "Long_Biased_FIA", "Multicap_FIA", "Multicap_CIC", "Alpha_8_FIA", "Campeche_FIA", "Jabuticaba_FIM", "MAMC_FIA", "Vila_FIM_CP"] as const;
export function faixaHist(pagina: number, tamanho = TAM_PAGINA_HIST) {
  if (!Number.isInteger(pagina) || pagina < 0) throw new Error("Página inválida.");
  return { inicio: pagina * tamanho, fim: (pagina + 1) * tamanho - 1 };
}
/** XML replaces only the three position fields; realized flows belong to the original load. */
export function mesclarXmlHist(atual: LinhaHist, xml: { cota: number; qtd_cotas: number | null; pl: number; versao: number }): LinhaHist {
  if (atual.xml_versao !== null && xml.versao <= atual.xml_versao) return atual;
  return { ...atual, cota: xml.cota, qtd_cotas: xml.qtd_cotas, pl: xml.pl, origem: "XML", xml_versao: xml.versao };
}
export function diferencasHist(excel: Pick<LinhaHist, "cota" | "qtd_cotas" | "pl">, xml: Pick<LinhaHist, "cota" | "qtd_cotas" | "pl">) {
  const cota = new Decimal(xml.cota).minus(excel.cota), pl = new Decimal(xml.pl).minus(excel.pl);
  const qtd = excel.qtd_cotas === null || xml.qtd_cotas === null ? null : new Decimal(xml.qtd_cotas).minus(excel.qtd_cotas);
  return { cota: cota.toNumber(), pl: pl.toNumber(), qtd: qtd?.toNumber() ?? null, divergente: cota.abs().gt("0.0000001") || pl.abs().gt("0.01") || (qtd !== null && !qtd.isZero()) };
}
/** Strict initial-load parser: keep decimal strings intact until PostgreSQL converts them. */
export function lerCargaHist(texto: string, indices = false): Record<string, string | null>[] {
  const campos = indices ? ["data", ...CAMPOS_INDICES] : ["data", "cod_carteira", "captacao", "resgate", "pl", "qtd_cotas", "cota"];
  const linhas = texto.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (linhas.shift() !== campos.join(";")) throw new Error("Cabeçalho CSV inválido.");
  const unicas = new Map<string, Record<string, string | null>>();
  for (const linha of linhas) {
    const valores = linha.split(";");
    if (valores.length !== campos.length) throw new Error("Linha CSV inválida.");
    const row: Record<string, string | null> = {};
    campos.forEach((campo, i) => { row[campo] = valores[i] || null; });
    if (!row["data"] || !dataValida(row["data"])) throw new Error("Data CSV inválida.");
    if (!indices && (!row["cod_carteira"] || !/^[A-Za-z0-9_]+$/.test(row["cod_carteira"]) || row["pl"] === null || row["cota"] === null)) throw new Error("Posição CSV inválida.");
    if (row["cod_carteira"] && ehLongBiasedExMaster(row["cod_carteira"])) continue;
    for (const campo of campos.filter((c) => !["data", "cod_carteira"].includes(c))) {
      const v = row[campo];
      if (v !== null && v !== undefined && (!/^-?\d+(?:\.\d+)?$/.test(v) || !new Decimal(v).isFinite())) throw new Error(`Número CSV inválido: ${campo}.`);
    }
    const chave = `${row["data"]}/${row["cod_carteira"] ?? ""}`;
    const anterior = unicas.get(chave);
    if (anterior && JSON.stringify(anterior) !== JSON.stringify(row)) throw new Error("Duplicidade CSV com valores diferentes.");
    unicas.set(chave, row);
  }
  return [...unicas.values()];
}
export function montarHistExcel(fundos: FundoHist[], hist: LinhaHist[], indices: LinhaIndice[]) {
  const cadastro = new Map(fundos.map((f) => [f.cod_carteira, f]));
  const datas = [...new Set([...hist.map((h) => h.data), ...indices.map((i) => i.data)])].sort();
  const posicoes = new Map(hist.map((h) => [`${h.data}/${h.cod_carteira}`, h]));
  const benchmarks = new Map(indices.map((i) => [i.data, i]));
  const cnpjs: (string | null)[] = Array.from({ length: 8 }, () => null);
  const nomes: (string | null)[] = [...cnpjs];
  const campos: (string | null)[] = ["Date", ...NOMES_INDICES, null];
  for (const codigo of ORDEM_HIST) {
    const cnpj = cadastro.get(codigo)?.cnpj;
    cnpjs.push(cnpj && /^\d{14}$/.test(cnpj) ? cnpj : null, null, null, null, null);
    nomes.push(codigo, null, null, null, null);
    campos.push("Captação", "Resgate", "PL", "Qdd Cotas", "Cota");
  }
  const linhas: (string | number | null)[][] = [cnpjs, nomes, campos];
  for (const data of datas) {
    const ind = benchmarks.get(data);
    const row: (string | number | null)[] = [data, ...CAMPOS_INDICES.map((k) => ind?.[k] ?? null), null];
    for (const codigo of ORDEM_HIST) {
      const h = posicoes.get(`${data}/${codigo}`);
      row.push(h?.captacao ?? null, h?.resgate ?? null, h?.pl ?? null, h?.qtd_cotas ?? null, h?.cota ?? null);
    }
    linhas.push(row);
  }
  return { linhas, cnpjsAusentes: ORDEM_HIST.filter((c) => !/^\d{14}$/.test(cadastro.get(c)?.cnpj ?? "")) };
}