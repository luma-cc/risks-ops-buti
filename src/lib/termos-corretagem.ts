import { diasUteis } from "./termos-adm";
export interface ParametroCorretagem { corretora: string; percentual_divisao: number; vale_vencimento: boolean; vencimento_confirmado: boolean; rebate: number | null; rebate_unidade: string | null }
export const parametroPadrao = (corretora: string): ParametroCorretagem => ({ corretora, percentual_divisao: 50, vale_vencimento: true, vencimento_confirmado: false, rebate: null, rebate_unidade: null });
export interface BaseCorretagem { contrato: string; corretora: string; ativo: string; data_operacao: string | null; data_liquidacao: string; tipo: string; qtd: number; valor: number | null; juros_embutidos: number | null }
export interface CalculoCorretagem extends BaseCorretagem { carrego: number | null; resultado: number | null; valor_pagar: number | null; lacunas: string[]; rebate: number | null }
/** Literal requested formula. Never substitutes missing CDI days or invents a financing base. */
export function calcularCorretagem(b: BaseCorretagem, p: ParametroCorretagem, indices: { data: string; cdi: number | null }[], feriados: Set<string>): CalculoCorretagem | null {
  if (b.corretora === "186") return null;
  const lacunas: string[] = [], f = new Map(indices.map((i) => [i.data, i.cdi]));
  if (!b.data_operacao) lacunas.push("Data da operação ausente");
  if (b.valor == null || b.juros_embutidos == null) lacunas.push("Base financeira / juros embutidos pendentes de definição");
  if (b.tipo === "Vencimento" && !p.vencimento_confirmado) lacunas.push("Aplicação no vencimento a confirmar");
  if (b.tipo === "Vencimento" && !p.vale_vencimento && p.vencimento_confirmado) return { ...b, carrego: null, resultado: null, valor_pagar: null, rebate: p.rebate, lacunas: ["Não se aplica ao vencimento"] };
  if (b.data_operacao) {
    if (b.data_operacao > b.data_liquidacao) lacunas.push("Liquidação anterior à operação");
    for (const data of new Set([b.data_operacao, ...diasUteis(b.data_operacao, b.data_liquidacao, feriados), b.data_liquidacao]))
      if (!(Number(f.get(data)) > 0)) lacunas.push(`CDI ausente em ${data}`);
  }
  if (lacunas.length || !b.data_operacao || b.valor == null || b.juros_embutidos == null) return { ...b, carrego: null, resultado: null, valor_pagar: null, rebate: p.rebate, lacunas };
  const inicio = f.get(b.data_operacao), fim = f.get(b.data_liquidacao);
  if (inicio == null || fim == null) return { ...b, carrego: null, resultado: null, valor_pagar: null, rebate: p.rebate, lacunas: ["Fator CDI ausente"] };
  const carrego = b.valor * fim / inicio, resultado = carrego - b.juros_embutidos;
  return { ...b, carrego, resultado, valor_pagar: resultado * p.percentual_divisao / 100, rebate: p.rebate, lacunas };
}
export function resumirCorretagem(ls: CalculoCorretagem[], por: "corretora" | "mes") {
  const m = new Map<string, { grupo: string; calculados: number; pendentes: number; valor_pagar: number }>();
  for (const l of ls) {
    const k = por === "corretora" ? l.corretora : `${l.data_liquidacao.slice(0, 7)} · ${l.corretora}`;
    const g = m.get(k) ?? { grupo: k, calculados: 0, pendentes: 0, valor_pagar: 0 };
    if (l.valor_pagar == null) g.pendentes++; else { g.calculados++; g.valor_pagar += l.valor_pagar; } m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.grupo.localeCompare(b.grupo));
}