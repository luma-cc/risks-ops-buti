import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { confereSoma, DESPESAS, TAXAS, DIFERENCA_CIC, linhasTabela, pctAtrib, pctCategoria, textoIncompleto, type JanelasMes } from "@/lib/atribuicao";
import { FUNDOS_PERFORMANCE } from "@/config/performanceFundos";

const out = JSON.parse(readFileSync("public/data/performance/2026-10/janelas.json", "utf8")) as JanelasMes;

describe("atribuição — tabela", () => {
  it("ordena por Mês decrescente, Ano como desempate e negativos por último", () => {
    const l = linhasTabela({
      mes: { retorno: 0, categorias: { [TAXAS]: 1, [DESPESAS]: 2, [DIFERENCA_CIC]: 3, Hedge: -0.01, Caixa: 0, B: 0.02, A: 0.02, C: 0.03 } },
      ano: { retorno: 0, categorias: { A: 0.1, B: 0.2 } },
    });
    expect(l).toEqual(["C", "B", "A", "Caixa", "Hedge", DESPESAS, TAXAS, DIFERENCA_CIC]);
  });
  it("CIC mantém a sequência MASTER, inclusive categorias ausentes, e acrescenta as exclusivas ao fim", () => {
    const master = linhasTabela({ mes: { retorno: 0, categorias: { A: 0.03, B: 0.02, C: -0.01, [DESPESAS]: 0 } } });
    const cic = { mes: { retorno: 0, categorias: { B: 0.05, A: -0.01, Extra: 0.1, [DIFERENCA_CIC]: -0.001 } } };
    expect(linhasTabela(cic, master)).toEqual(["A", "B", "C", "Extra", DIFERENCA_CIC]);
    expect(pctCategoria(cic.mes, "C")).toBe("0,00%");
  });
  it("contribuição ausente ou nula vira zero somente em janela completa", () => {
    expect(pctCategoria({ retorno: 0, completa: true, categorias: {} }, "Caixa")).toBe("0,00%");
    expect(pctCategoria({ retorno: 0, categorias: { Caixa: null } }, "Caixa")).toBe("0,00%");
    expect(pctCategoria({ retorno: 0, completa: false, categorias: { Caixa: 0 } }, "Caixa")).toBe("—");
    expect(pctCategoria(undefined, "Caixa")).toBe("—");
  });
  it("arredondamento para zero nunca exibe sinal negativo", () => {
    expect(pctAtrib(-0.000001)).toBe("0,00%");
    expect(pctAtrib(-0)).toBe("0,00%");
    expect(pctAtrib(0)).toBe("0,00%");
    expect(pctAtrib(-0.0001)).toBe("-0,01%");
  });
  it("detecta soma diferente do total acima de 0,005 p.p.", () => {
    expect(confereSoma({ retorno: 0.01, categorias: { a: 0.006, b: 0.004 } })).toBe(true);
    expect(confereSoma({ retorno: 0.01, categorias: { a: 0.006, b: 0.0041 } })).toBe(false);
  });
  it("põe a diferença do CIC depois de Taxas somente quando presente em alguma janela", () => {
    expect(linhasTabela({
      mes: { retorno: 0, categorias: { Caixa: 0, "Despesas ADM.": 0, "Taxas e provisões (fora do Lote45)": 0 } },
      ano: { retorno: 0, categorias: { [DIFERENCA_CIC]: -0.001 } },
    })).toEqual(["Caixa", "Despesas ADM.", "Taxas e provisões (fora do Lote45)", DIFERENCA_CIC]);
    expect(linhasTabela({ mes: { retorno: 0, categorias: { Caixa: 0 } } })).not.toContain(DIFERENCA_CIC);
  });
  it("janela incompleta não é conferida e mostra X de Y meses", () => {
    const j = { retorno: 1, categorias: {}, completa: false, meses: 10, meses_esperados: 12 };
    expect(confereSoma(j)).toBe(true);
    expect(textoIncompleto(j)).toBe("Histórico incompleto (10 de 12 meses)");
  });
  it("formata % com 2 casas e vírgula, — sem valor", () => {
    expect(pctAtrib(0.01072)).toBe("1,07%");
    expect(pctAtrib(undefined)).toBe("—");
  });
  it("Long Biased é fundo único: lê Long_Biased_FIA e nunca o ex-master Long_Biased_FIAx", () => {
    const lb = FUNDOS_PERFORMANCE.find((f) => f.nome === "Long Biased");
    expect(lb?.blocos.map((b) => b.tag)).toEqual(["Long_Biased_FIA"]);
    expect(JSON.stringify(FUNDOS_PERFORMANCE)).not.toContain("Long_Biased_FIAx");
    expect(out.fundos["Long_Biased_FIA"]).toBeDefined();
  });
  it("em 2026-10 todas as janelas completas fecham com o Total", () => {
    for (const f of Object.values(out.fundos)) for (const j of Object.values(f)) expect(confereSoma(j)).toBe(true);
  });
});

describe("cadastro — blocos por aba", () => {
  it.each([
    ["Plus CP", [["PLUS_CP_RF", "Plus CP"]]],
    ["Top CP", [["TOP_CP_RF", "MASTER"], ["TOP_CP_CIC", "CIC"]]],
    ["Top Prev", [["TOP_PREV_FIFE", "MASTER"], ["TOP_PREV_ICATU", "ICATU"]]],
    ["Debêntures INFRA", [["Debentures_INFRA_RF", null]]],
    ["Fundamental", [["Fundamental_FIA", "MASTER"], ["Fundamental_CIC", "CIC"]]],
    ["Long Biased", [["Long_Biased_FIA", null]]],
    ["Excellence", [["Excellence_FIM", "MASTER"], ["Excellence_CIC", "CIC"]]],
    ["Excellence Prev", [["Excellence_PREV_FIM", "MASTER"], ["Excellence_PREV_CIC", "CIC"]]],
    ["Vila", [["Vila_FIM_CP", null]]],
    ["Jabuticaba", [["Jabuticaba_FIM", null]]],
  ])("%s tem as tags e os rótulos solicitados na ordem", (nome, blocos) => {
    expect(FUNDOS_PERFORMANCE.find((f) => f.nome === nome)?.blocos.map((b) => [b.tag, b.rotulo ?? null])).toEqual(blocos);
  });
});

import { nomeBenchmark, rotuloBenchmarkJanela } from "@/lib/atribuicao";
describe("benchmark do fundo", () => {
  it("usa nome e retorno do JSON e '—' sem benchmark", () => {
    const j = { mes: { retorno: 0, categorias: {}, benchmark: { nome: "IMA-B 5", retorno: 0.0123 } } };
    expect(nomeBenchmark(j)).toBe("IMA-B 5");
    expect(rotuloBenchmarkJanela(j.mes)).toBe("IMA-B 5 1,23%");
    expect(rotuloBenchmarkJanela({ retorno: 0, categorias: {} })).toBe("—");
    expect(nomeBenchmark({ mes: { retorno: 0, categorias: {} } })).toBeNull();
  });
});

import { JANELAS as JANELAS_NOVAS } from "@/lib/atribuicao";
describe("janelas", () => {
  it("ordem mes, ano, 6m, 12m, 24m sem 'inicio'", () => {
    expect([...JANELAS_NOVAS]).toEqual(["mes", "ano", "6m", "12m", "24m"]);
  });
});
