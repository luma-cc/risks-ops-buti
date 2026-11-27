import { DESPESAS, DIFERENCA_CIC, incompleta, TAXAS, type Janela } from "@/lib/atribuicao";

export const JANELAS_CASCATA = ["mes", "ano", "12m"] as const;
export const LIMITE_CATEGORIAS_CASCATA = 7;
export const LIMIAR_TAXA_CASCATA = 0.0001; // 0,01 ponto percentual em retorno decimal
export const TOLERANCIA_CASCATA = 1e-6;
export const DEMAIS_CATEGORIAS = "Demais categorias";
export interface BarraAtribuicao {
  nome: string;
  valor: number;
  inicio: number;
  fim: number;
  faixa: [number, number];
  tipo: "positivo" | "negativo" | "total";
}
export interface CascataAtribuicao {
  estado: "disponivel" | "incompleta" | "ausente";
  barras: BarraAtribuicao[];
  soma: number;
  confere: boolean;
}

/** Presentation aggregation only: every JSON contribution is retained, including omitted fees. */
export function montarCascata(j: Janela | undefined, feeder = false): CascataAtribuicao {
  if (!j || incompleta(j)) return { estado: j ? "incompleta" : "ausente", barras: [], soma: 0, confere: true };
  const categorias = j.categorias ?? {};
  const fixas = [DESPESAS, TAXAS, DIFERENCA_CIC];
  const regulares = Object.entries(categorias).filter(([nome]) => !fixas.includes(nome))
    .map(([nome, valor]) => ({ nome, valor: valor ?? 0 }))
    .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor) || a.nome.localeCompare(b.nome, "pt-BR"));
  const principais = regulares.slice(0, LIMITE_CATEGORIAS_CASCATA)
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt-BR"));
  const restantes = regulares.slice(LIMITE_CATEGORIAS_CASCATA);
  const taxa = feeder ? DIFERENCA_CIC : TAXAS;
  const taxaAlternativa = feeder ? TAXAS : DIFERENCA_CIC;
  const temTaxa = Object.hasOwn(categorias, taxa);
  const valorTaxa = categorias[taxa] ?? 0;
  const omitirTaxa = temTaxa && Math.abs(valorTaxa) < LIMIAR_TAXA_CASCATA;
  // A CIC can also carry the master's fee: retain it in the remainder, never discard it.
  if (Object.hasOwn(categorias, taxaAlternativa)) restantes.push({ nome: taxaAlternativa, valor: categorias[taxaAlternativa] ?? 0 });
  if (omitirTaxa) restantes.push({ nome: taxa, valor: valorTaxa });
  if (restantes.length) principais.push({ nome: DEMAIS_CATEGORIAS, valor: restantes.reduce((s, c) => s + c.valor, 0) });
  if (Object.hasOwn(categorias, DESPESAS)) principais.push({ nome: DESPESAS, valor: categorias[DESPESAS] ?? 0 });
  if (temTaxa && !omitirTaxa) principais.push({ nome: taxa, valor: valorTaxa });
  let soma = 0;
  const barras: BarraAtribuicao[] = principais.map(({ nome, valor }) => {
    const inicio = soma;
    soma += valor;
    return { nome, valor, inicio, fim: soma, faixa: [Math.min(inicio, soma), Math.max(inicio, soma)], tipo: valor < 0 ? "negativo" : "positivo" };
  });
  if (j.retorno != null) barras.push({ nome: "Total", valor: j.retorno, inicio: 0, fim: j.retorno, faixa: [Math.min(0, j.retorno), Math.max(0, j.retorno)], tipo: "total" });
  return { estado: "disponivel", barras, soma, confere: j.retorno != null && Math.abs(soma - j.retorno) <= TOLERANCIA_CASCATA };
}