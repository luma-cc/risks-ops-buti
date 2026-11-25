import { describe, expect, it } from "vitest";
import { CINZA_OUTROS, PALETA_SETORES, corSetor } from "@/lib/mkt";

describe("corSetor (rosca de setores)", () => {
  it("usa 8 tons de azul distintos, sem repetição", () => {
    expect(new Set(PALETA_SETORES).size).toBe(8);
    const cores = Array.from({ length: 8 }, (_, i) => corSetor({ nome: `Setor ${i}` }, i));
    expect(new Set(cores).size).toBe(8);
  });

  it('"Outros" (nome ou residuo) usa sempre o cinza fixo', () => {
    expect(corSetor({ nome: "Outros" }, 3)).toBe(CINZA_OUTROS);
    expect(corSetor({ nome: "outros " }, 0)).toBe(CINZA_OUTROS);
    expect(corSetor({ nome: "Resíduo", residuo: true }, 5)).toBe(CINZA_OUTROS);
  });

  it("fatia e legenda recebem a mesma cor para o mesmo item", () => {
    const itens = [
      { nome: "Utilidades Públicas" }, { nome: "Indústria" }, { nome: "Financeiro" },
      { nome: "Energia" }, { nome: "Consumo cíclico" }, { nome: "Materiais" },
      { nome: "Cuidados de Saúde" }, { nome: "Outros" },
    ];
    const fatias = itens.map((x, i) => corSetor(x, i));
    const legenda = itens.map((x, i) => corSetor(x, i));
    expect(legenda).toEqual(fatias);
    expect(fatias[7]).toBe(CINZA_OUTROS);
    expect(new Set(fatias).size).toBe(8);
  });
});
