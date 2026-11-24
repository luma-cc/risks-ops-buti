import { type IndicadoresEstruturais } from "./mkt";

export const ORDEM_INDICADORES = ["concentracao", "governanca", "market_cap", "liquidez"];
export const CATEGORIAS_INDICADORES = ["TOP 5 ações", "Novo Mercado", "Demais ações", "Nível 1", "Caixa", "Nível 2", "> 5 bi R$", "< 5 bi R$", "> 5 mi R$", "< 5 mi R$", "Outros"];
const ORDEM: Record<string, string[]> = {
  concentracao: ["TOP 5 ações", "Demais ações", "Caixa"],
  governanca: ["Novo Mercado", "Nível 1", "Nível 2", "Outros"],
  market_cap: ["Caixa", "> 5 bi R$", "< 5 bi R$"],
  liquidez: ["Caixa", "> 5 mi R$", "< 5 mi R$"],
};

/** Copy literal JSON values, without rescaling or using raw exposure. */
export function serieIndicadores(dados: IndicadoresEstruturais) {
  return [...dados.grupos].filter((g) => g.itens?.length).sort((a, b) => ORDEM_INDICADORES.indexOf(a.id) - ORDEM_INDICADORES.indexOf(b.id)).map((g) => {
    const itens = [...g.itens].sort((a, b) => (ORDEM[g.id]?.indexOf(a.categoria) ?? 0) - (ORDEM[g.id]?.indexOf(b.categoria) ?? 0));
    const valores: Record<string, number | null | undefined> = {};
    itens.forEach((i) => { valores[i.categoria] = i.valor; });
    return { id: g.id, nome: g.rotulo, itens, valores };
  });
}