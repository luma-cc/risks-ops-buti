import { describe, expect, it } from "vitest";
import { serieIndicadores } from "@/lib/indicadores";
import { alturasGraficosEmpilhados } from "@/lib/mkt-layout";

describe("indicadores empilhados", () => {
  it("copia valor literal do JSON sem normalizar ou usar valor_bruto", () => {
    const serie = serieIndicadores({ grupos: [{ id: "market_cap", rotulo: "Market Cap", normalizado: true, itens: [{ categoria: "> 5 bi R$", valor: 88.49, valor_bruto: 86.31 }] }] });
    expect(serie[0]?.valores["> 5 bi R$"]).toBe(88.49);
  });
  it("ordena concentração de baixo para cima conforme solicitado", () => {
    const serie = serieIndicadores({ grupos: [{ id: "concentracao", rotulo: "Concentração", itens: [{ categoria: "Caixa", valor: 4.12 }, { categoria: "Demais ações", valor: 58.52 }, { categoria: "TOP 5 ações", valor: 37.36 }] }] });
    expect(serie[0]?.itens.map((i) => i.categoria)).toEqual(["TOP 5 ações", "Demais ações", "Caixa"]);
  });
  it("não cria colunas para grupos ausentes ou vazios", () => {
    expect(serieIndicadores({ grupos: [{ id: "liquidez", rotulo: "Liquidez", itens: [] }] })).toEqual([]);
  });
  it("mantém 200px para indicadores e 150px para cascata", () => {
    const alturas = alturasGraficosEmpilhados(350, [{ peso: 1, minimo: 200 }, { peso: 1, minimo: 150 }]);
    expect(alturas).toEqual([200, 150]);
  });
});