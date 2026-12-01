import { diasUteis } from "./termos-adm";
import { proximoDiaUtil, tickerBase, type LinhaGenial, type Selic } from "./genial";

export const CUSTO_B3_PADRAO = 0.0908;
/** Division, maturity and rebate are stored for the later Genial reversal check; they never affect the result. */
export interface ParametroCorretagem { corretora: string; custo_b3: number; percentual_divisao: number | null; vale_vencimento: boolean | null; rebate: number | null }
export const parametroPadrao = (corretora: string): ParametroCorretagem => ({ corretora, custo_b3: CUSTO_B3_PADRAO, percentual_divisao: null, vale_vencimento: null, rebate: null });
export interface BaseCorretagem { contrato: string; corretora: string; ativo: string; data_operacao: string | null; data_liquidacao: string; tipo: string; qtd: number; preco_spot: number | null; preco_termo: number | null; ida_planilha: number | null }
export interface CalculoCorretagem extends BaseCorretagem {
  d2: string | null; fin_pregao: number | null; taxa: number | null; valor_credito: number | null; ida: number | null; ida_estimado: boolean;
  dif_ida: number | null; taxa_carrego: number | null; custo_carrego: number | null; resultado: number | null; lacunas: string[];
}
export const diaUtilMais = (iso: string, n: number, feriados: Set<string>) => { let d = iso; for (let i = 0; i < n; i++) d = proximoDiaUtil(d, feriados); return d; };

/** valor crédito − IDA × (CDI liquidação ÷ CDI D+2). Missing CDI days are reported, never estimated. */
export function calcularCorretagem(b: BaseCorretagem, p: ParametroCorretagem, indices: { data: string; cdi: number | null }[], feriados: Set<string>): CalculoCorretagem | null {
  if (b.corretora === "186") return null;
  const lacunas: string[] = [], f = new Map(indices.map((i) => [i.data, Number(i.cdi)]));
  const fin = b.preco_spot != null ? b.qtd * b.preco_spot : null;
  const valor_credito = b.preco_termo != null ? b.qtd * b.preco_termo : null;
  const taxa = b.preco_spot && b.preco_termo != null ? (b.preco_termo / b.preco_spot - 1) * 100 : null;
  const idaB3 = fin != null ? fin * (1 + p.custo_b3 / 100) : null;
  const ida = b.ida_planilha ?? idaB3;
  const d2 = b.data_operacao ? diaUtilMais(b.data_operacao, 2, feriados) : null;
  if (!b.data_operacao) lacunas.push("Data da operação ausente");
  if (fin == null) lacunas.push("FIN PREGÃO ausente (preço à vista)");
  if (valor_credito == null) lacunas.push("Preço a termo ausente");
  if (d2) {
    if (d2 > b.data_liquidacao) lacunas.push("Liquidação anterior a D+2");
    else for (const data of new Set([d2, ...diasUteis(d2, b.data_liquidacao, feriados), b.data_liquidacao]))
      if (!(Number(f.get(data)) > 0)) lacunas.push(`CDI ausente em ${data}`);
  }
  const fi = d2 ? f.get(d2) : undefined, ff = f.get(b.data_liquidacao);
  const taxa_carrego = !lacunas.length && fi && ff ? ff / fi : null;
  const custo_carrego = taxa_carrego != null && ida != null ? ida * taxa_carrego : null;
  const resultado = custo_carrego != null && valor_credito != null ? valor_credito - custo_carrego : null;
  return { ...b, d2, fin_pregao: fin, taxa, valor_credito, ida, ida_estimado: b.ida_planilha == null, dif_ida: b.ida_planilha != null && idaB3 != null ? b.ida_planilha - idaB3 : null, taxa_carrego, custo_carrego, resultado, lacunas };
}

/** IDA from the latest Genial sheet line with same trade date and ticker, prorated by quantity. */
export function idaDaPlanilha(linhas: LinhaGenial[], data_operacao: string | null, ativo: string, qtd: number): number | null {
  if (!data_operacao) return null;
  const ls = linhas.filter((l) => l.data === data_operacao && tickerBase(l.papel) === tickerBase(ativo) && l.qtde > 0 && l.ida > 0);
  const l = ls.find((x) => x.qtde === qtd) ?? (ls.length === 1 ? ls[0] : undefined);
  return l ? l.ida * qtd / l.qtde : null;
}

/** Compares carry rates (scale-free) between the index table and the Genial "selic" accumulated column. */
export function diferencaSelic(c: CalculoCorretagem, selic: Selic): number | null {
  if (c.taxa_carrego == null || !c.d2) return null;
  const s = new Map(selic), a = s.get(c.d2), b = s.get(c.data_liquidacao);
  return a && b ? c.taxa_carrego - b / a : null;
}

export function resumirCorretagem(ls: CalculoCorretagem[], por: "corretora" | "mes") {
  const m = new Map<string, { grupo: string; calculados: number; pendentes: number; estimados: number; resultado: number }>();
  for (const l of ls) {
    const k = por === "corretora" ? l.corretora : `${l.data_liquidacao.slice(0, 7)} · ${l.corretora}`;
    const g = m.get(k) ?? { grupo: k, calculados: 0, pendentes: 0, estimados: 0, resultado: 0 };
    if (l.resultado == null) g.pendentes++; else { g.calculados++; g.resultado += l.resultado; if (l.ida_estimado) g.estimados++; }
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.grupo.localeCompare(b.grupo));
}
