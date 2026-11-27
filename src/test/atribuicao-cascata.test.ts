import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEMAIS_CATEGORIAS, JANELAS_CASCATA, montarCascata } from "@/lib/atribuicao-cascata";
import { DESPESAS, DIFERENCA_CIC, TAXAS, type JanelasMes } from "@/lib/atribuicao";
import { FUNDOS_PERFORMANCE } from "@/config/performanceFundos";

describe("cascatas de atribuição", () => {
  it("seleciona top 7 por valor absoluto e os exibe por contribuição decrescente", () => {
    const c = montarCascata({ retorno: 0.05, categorias: { A: 0.09, B: -0.08, C: 0.07, D: -0.06, E: 0.05, F: -0.04, G: 0.03, H: -0.02, I: 0.01 } });
    expect(c.barras.slice(0, 7).map((b) => b.nome)).toEqual(["A", "C", "E", "G", "F", "D", "B"]);
    expect(c.barras[7]?.nome).toBe(DEMAIS_CATEGORIAS);
    expect(c.barras[7]?.valor).toBeCloseTo(-0.01, 12);
    expect(c.confere).toBe(true);
    expect(c.barras.some((b) => b.nome === "Outros")).toBe(false);
  });
  it("sem categorias restantes não cria Demais categorias", () => {
    expect(montarCascata({ retorno: 0.01, categorias: { A: 0.01 } }).barras.map((b) => b.nome)).toEqual(["A", "Total"]);
  });
  it.each([0.000099, -0.000099])("taxa %s abaixo de 0,01 p.p. é somada a Demais categorias", (taxa) => {
    const c = montarCascata({ retorno: 0.01 + taxa, categorias: { A: 0.01, [TAXAS]: taxa } });
    expect(c.barras.map((b) => b.nome)).toEqual(["A", DEMAIS_CATEGORIAS, "Total"]);
    expect(c.barras[1]?.valor).toBe(taxa);
    expect(c.confere).toBe(true);
  });
  it("taxa exatamente 0,01 p.p. permanece após despesas", () => {
    const c = montarCascata({ retorno: 0.0089, categorias: { A: 0.01, [DESPESAS]: -0.001, [TAXAS]: -0.0001 } });
    expect(c.barras.map((b) => b.nome)).toEqual(["A", DESPESAS, TAXAS, "Total"]);
    expect(c.confere).toBe(true);
  });
  it("CIC usa Diferença e preserva também as taxas do master em Demais categorias", () => {
    const c = montarCascata({ retorno: 0.00950001, categorias: { A: 0.01, [TAXAS]: 0.00000001, [DIFERENCA_CIC]: -0.0005 } }, true);
    expect(c.barras.map((b) => b.nome)).toEqual(["A", DEMAIS_CATEGORIAS, DIFERENCA_CIC, "Total"]);
    expect(c.confere).toBe(true);
    const omitida = montarCascata({ retorno: 0.010001, categorias: { A: 0.01, [DIFERENCA_CIC]: 0.000001 } }, true);
    expect(omitida.barras[1]?.valor).toBe(0.000001);
    expect(omitida.barras.some((b) => b.nome === DIFERENCA_CIC)).toBe(false);
  });
  it("barras flutuantes são encadeadas e Total parte de zero", () => {
    const c = montarCascata({ retorno: 0.015, categorias: { A: 0.02, B: -0.005 } });
    expect(c.barras[0]?.faixa).toEqual([0, 0.02]);
    expect(c.barras[1]?.inicio).toBe(0.02);
    expect(c.barras[1]?.fim).toBe(0.015);
    expect(c.barras[1]?.tipo).toBe("negativo");
    expect(c.barras[2]?.inicio).toBe(0);
    expect(c.barras[2]?.valor).toBe(0.015);
  });
  it("confere soma com tolerância 1e-6 e sinaliza divergência", () => {
    expect(montarCascata({ retorno: 0.0100009, categorias: { A: 0.01 } }).confere).toBe(true);
    expect(montarCascata({ retorno: 0.0100011, categorias: { A: 0.01 } }).confere).toBe(false);
  });
  it("janela incompleta não monta barras", () => {
    expect(montarCascata({ retorno: 0.01, categorias: { A: 0.01 }, completa: false })).toEqual({ estado: "incompleta", barras: [], soma: 0, confere: true });
    expect(montarCascata(undefined).estado).toBe("ausente");
    expect(JANELAS_CASCATA).toEqual(["mes", "ano", "12m"]);
  });
  it("todos os blocos reais de outubro fecham com Total após agrupamento", () => {
    const dados = JSON.parse(readFileSync("public/data/performance/2026-10/janelas.json", "utf8")) as JanelasMes;
    for (const fundo of FUNDOS_PERFORMANCE) for (const bloco of fundo.blocos) for (const k of JANELAS_CASCATA) {
      const c = montarCascata(dados.fundos[bloco.tag]?.[k], bloco.rotulo === "CIC" || bloco.rotulo === "ICATU");
      if (c.estado === "disponivel") expect(c.confere, `${bloco.tag}/${k}`).toBe(true);
    }
  });
});