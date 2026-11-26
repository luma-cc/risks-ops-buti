import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { confereSoma, linhasTabela, pctAtrib, textoIncompleto, type JanelasMes } from "@/lib/atribuicao";
import { FUNDOS_PERFORMANCE } from "@/config/performanceFundos";

const out = JSON.parse(readFileSync("public/data/performance/2026-10/janelas.json", "utf8")) as JanelasMes;

describe("atribuição — tabela", () => {
  it("ordena categorias A→Z e põe Despesas ADM. e Taxas no fim", () => {
    const l = linhasTabela({ mes: { retorno: 0, categorias: { [ "Taxas e provisões (fora do Lote45)"]: 0, "Despesas ADM.": 0, Hedge: 0, Caixa: 0 } } });
    expect(l).toEqual(["Caixa", "Hedge", "Despesas ADM.", "Taxas e provisões (fora do Lote45)"]);
  });
  it("detecta soma diferente do total acima de 0,005 p.p.", () => {
    expect(confereSoma({ retorno: 0.01, categorias: { a: 0.006, b: 0.004 } })).toBe(true);
    expect(confereSoma({ retorno: 0.01, categorias: { a: 0.006, b: 0.0041 } })).toBe(false);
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
  it("Long Biased está no cadastro mas não no JSON de outubro (fica em atualização)", () => {
    expect(FUNDOS_PERFORMANCE.some((f) => f.tag === "Long_Biased_FIAx")).toBe(true);
    expect(out.fundos["Long_Biased_FIAx"]).toBeUndefined();
  });
  it("em 2026-10 todas as janelas completas fecham com o Total", () => {
    for (const f of Object.values(out.fundos)) for (const j of Object.values(f)) expect(confereSoma(j)).toBe(true);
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
