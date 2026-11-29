import { describe, expect, it } from "vitest";
import { escolherCombo, repasseEspecial, fmtRepasse, podeBaixar, lerDevolucao, linhasBoleta, nomeArquivoAlocacao, type Alocacao, type Combo } from "@/lib/alocacao";

const ok = { inteiros: true, soma: true, espelho: true };
const cAB: Combo = { qtd: [[10, 20], [null, 5]], checks: ok };
const cB: Combo = { qtd: [[null, 30], [null, 5]], checks: ok };
const a: Alocacao = {
  data_alocacao: "2026-11-27", pl_data: "2026-11-26",
  fundos_termo: [{ fundo: "A", pl: 1 }, { fundo: "B", pl: 2 }],
  fundos_boleta: [{ fundo: "B", nome_boleta: "Fundo B", conta: "123" }, { fundo: "X", nome_boleta: "Outro", conta: 9 }, { fundo: "A", nome_boleta: "Fundo A", conta: 456 }],
  linhas: [{ ativo: "PETR4", lado: "C", quantidade: 30, preco: 10.5, corretora: 3, tipo: "termo" }, { ativo: "VALE3", lado: "V", quantidade: 5, preco: 60, corretora: 72 }],
  combos: { "A+B": cAB, B: cB },
};

describe("alocação: combinação", () => {
  it("acha pelo conjunto, em qualquer ordem", () => {
    expect(escolherCombo(a.combos, ["B", "A"])?.chave).toBe("A+B");
    expect(escolherCombo(a.combos, ["B"])?.chave).toBe("B");
    expect(escolherCombo(a.combos, ["A"])).toBeNull();
    expect(escolherCombo(a.combos, [])).toBeNull();
  });
});
describe("alocação: repasse especial", () => {
  it.each([[20, "99,2727"], [100, "100,0000"], [0, "99,0909"], [-100, "98,1818"]])("%s → %s", (p, s) => expect(fmtRepasse(repasseEspecial(p))).toBe(s));
  it("lê vírgula e limita a faixa", () => {
    expect(lerDevolucao("12,5")).toBe(12.5);
    expect(lerDevolucao("101")).toBeNull();
    expect(lerDevolucao("abc")).toBeNull();
  });
});
describe("alocação: botão", () => {
  it("exige fundo, devolução válida e checks ok", () => {
    expect(podeBaixar(cAB, 20)).toBe(true);
    expect(podeBaixar(null, 20)).toBe(false);
    expect(podeBaixar(cAB, null)).toBe(false);
    expect(podeBaixar(cAB, 101)).toBe(false);
    expect(podeBaixar(cAB, -101)).toBe(false);
    expect(podeBaixar(cAB, NaN)).toBe(false);
    expect(podeBaixar({ ...cAB, checks: { ...ok, soma: false } }, 20)).toBe(false);
    expect(podeBaixar({ ...cAB, checks: { ...ok, inteiros: false } }, 20)).toBe(false);
    expect(podeBaixar({ ...cAB, checks: { ...ok, espelho: false } }, 20)).toBe(false);
  });
});
describe("alocação: Excel", () => {
  const l = linhasBoleta(a, cAB, 20, ["B", "A"]);
  it("linhas 1 e 2, tamanho", () => {
    const data = l[0]?.[0];
    expect(data instanceof Date ? data.toISOString().slice(0, 10) : null).toBe("2026-11-27");
    expect(l[0]?.slice(6)).toEqual(["Fundo B", "Outro", "Fundo A"]);
    expect(l[1]).toEqual(["ATIVO", "LADO (C/V)", "QUANTIDADE", "PRECO", "COD.CORRETORA", "REPASSE ESPECIAL", 123, 9, 456]);
    expect(l).toHaveLength(2 + a.linhas.length);
    l.forEach((r) => expect(r).toHaveLength(6 + a.fundos_boleta.length));
  });
  it("corpo com fundos na ordem da boleta e repasse sem arredondar", () => {
    expect(l[2]).toEqual(["PETR4", "C", 30, 10.5, "3", repasseEspecial(20), 20, null, 10]);
    expect(l[3]?.slice(6)).toEqual([5, null, null]);
    expect(nomeArquivoAlocacao("2026-11-27")).toBe("20261127_alocacao_termos.xlsx");
  });
  it("deixa vazias as colunas de fundos não marcados, mesmo com quantidade", () => {
    expect(linhasBoleta(a, cAB, 20, ["B"])[2]?.slice(6)).toEqual([20, null, null]);
  });
});
