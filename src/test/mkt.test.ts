import { describe, expect, it } from "vitest";
import { avisoLegal } from "@/config/textosFixos";
import { pct, premiosExibidos, separarTextos, valoresPerfil } from "@/lib/mkt";
import { TEXTO_MINIMO, TEXTO_PREFERIDO } from "@/lib/mkt-layout";

describe("lâmina marketing", () => {
  it("107 meses acima do CDI pertencem ao fundo", () => {
    expect(valoresPerfil({ id: "meses_acima", rotulo: "Meses acima", fundo: null, por_benchmark: { CDI: 107 } })).toMatchObject({ fundo: 107, por_benchmark: {} });
  });
  it("24 meses abaixo do CDI pertencem ao fundo", () => {
    expect(valoresPerfil({ id: "meses_abaixo", rotulo: "Meses abaixo", fundo: null, por_benchmark: { CDI: 24 } })).toMatchObject({ fundo: 24, por_benchmark: {} });
  });
  it("texto prefere 9,5 pt e não reduz abaixo de 7,5 pt", () => {
    expect(TEXTO_PREFERIDO).toBeCloseTo(12.6666667);
    expect(TEXTO_MINIMO).toBe(10);
  });
  it("aviso de debêntures não traz a frase de impostos", () => {
    expect(avisoLegal("debentures-infra-rf")).not.toContain("não é líquida de impostos");
    expect(avisoLegal("top-cp-cic")).toContain("A rentabilidade divulgada não é líquida de impostos.");
  });
  it("null vira travessão e negativo usa sinal de menos", () => {
    expect(pct(null)).toBe("—");
    expect(pct(-0.0253)).toBe("\u22122,53%");
  });
  it("prêmios do mais antigo ao mais recente, no máximo 5 mais recentes", () => {
    const p = ["Dezembro/2018", "Outubro/2017", "Agosto 2021", "Março/2016", "Agosto 2018", "Agosto 2022"].map((data) => ({ premio: "x", data }));
    expect(premiosExibidos(p).map((x) => x.data)).toEqual(["Outubro/2017", "Agosto 2018", "Dezembro/2018", "Agosto 2021", "Agosto 2022"]);
  });
  it("separa I.R. e alerta de crédito do texto do Top CP", () => {
    const r = separarTextos([
      { lado: "esquerda", titulo: "RESGATES", texto: "Cota de D+0, recursos em D+1.\nO fundo investido poderá adquirir ativos..." },
      { lado: "direita", titulo: "TAXA DE ADMINISTRAÇÃO", texto: "0,5% a.a.\nI.R.\nO Imposto incidirá.\nI- 22,5% em aplicação com prazo de até 180 dias;\nIV- 15% em aplicação com prazo acima de 720 dias.\nNão há garantia." },
    ]);
    expect(r.alerta).toMatch(/^O fundo investido poderá adquirir/);
    expect(r.secoes[0]?.texto).toBe("Cota de D+0, recursos em D+1.");
    expect(r.secoes[1]?.texto).toBe("0,5% a.a.");
    expect(r.ir?.tabela).toEqual([
      { item: "I", pct: "22,5%", texto: "em aplicação com prazo de até 180 dias" },
      { item: "IV", pct: "15%", texto: "em aplicação com prazo acima de 720 dias" },
    ]);
  });
});

import { pctDoCdi as _pctDoCdi, benchmarkEhCdi as _benchCdi } from "@/lib/mkt";
describe("% do CDI", () => {
  it("divides unrounded fund return by CDI return", () => { expect(_pctDoCdi(0.0518590000000001, 0.038826057296957206)).toBeCloseTo(1.33567, 4); });
  it("returns null when CDI is zero, negative or missing", () => {
    expect(_pctDoCdi(0.01, 0)).toBeNull(); expect(_pctDoCdi(0.01, -0.002)).toBeNull(); expect(_pctDoCdi(0.01, null)).toBeNull();
  });
  it("only applies to CDI benchmark", () => { expect(_benchCdi("CDI")).toBe(true); expect(_benchCdi("Ibovespa")).toBe(false); expect(_benchCdi("IMA-B5")).toBe(false); });
});
