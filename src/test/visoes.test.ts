import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { agruparPorVisao, nomeCurto, retorno12, rotuloBenchmark, type Categorias } from "@/lib/visoes";
import type { Lamina, Manifest } from "@/lib/laminas";
import { PREFIXO_OPS } from "@/config/rotas";

const cat: Categorias = { visoes: [
  { id: "butia", nome: "Visão Butiá", grupos: [{ id: "rf", nome: "Renda Fixa", classe: "Renda fixa" }, { id: "mfo", nome: "MFO", mfo_exclusivo: true }, { id: "vazio", nome: "Vazio", classe: "X" }] },
  { id: "anbima", nome: "Visão ANBIMA", grupos: [{ id: "acoes", nome: "Ações", grupo_anbima: "acoes" }] },
] };
const f = (slug: string, ordem: number, extra: object) => ({ slug, ordem, nome_oficial: null, classe: null, mfo_exclusivo: false, benchmark: "CDI", erros: 0, ...extra });
const man: Manifest = { competencia_mais_recente: "2026-10", competencias: [
  { id: "2026-10", competencia: "", fundos: [f("b", 2, { classe: "Renda fixa" }), f("a", 1, { classe: "Renda fixa" }), f("m", 3, { classe: "Renda fixa", mfo_exclusivo: true, grupo_anbima: "acoes" }), f("z", 4, { classe: "Outra" })] },
  { id: "2026-09", competencia: "", fundos: [f("velho", 5, { classe: "Renda fixa" })] },
] };

describe("visões", () => {
  it("Butiá: MFO vence a classe, ordem pelo manifest, grupo vazio escondido, sobra em Sem categoria", () => {
    const g = agruparPorVisao(cat, man, "butia", "2026-10")!;
    expect(g.map((x) => [x.nome, x.fundos.map((y) => y.slug)])).toEqual([["Renda Fixa", ["a", "b", "velho"]], ["MFO", ["m"]], ["Sem categoria", ["z"]]]);
    expect(g[0]!.fundos.find((y) => y.slug === "velho")!.disponivel).toBe(false);
  });
  it("ANBIMA agrupa por grupo_anbima", () => {
    const g = agruparPorVisao(cat, man, "anbima", "2026-10")!;
    expect(g[0]).toMatchObject({ nome: "Ações", fundos: [{ slug: "m" }] });
  });
  it("nome curto derivado do nome oficial", () => {
    expect(nomeCurto({ slug: "x", nome_oficial: "BUTIÁ PLUS FUNDO DE INVESTIMENTO FINANCEIRO RENDA FIXA" })).toBe("Butiá Plus");
  });
  it("nome interno prevalece sobre nome oficial e troca underscores por espaços", () => {
    expect(nomeCurto({ slug: "top-prev-icatu", nome_interno: "TOP_PREV_ICATU", nome_oficial: "Outro nome" })).toBe("TOP PREV ICATU");
  });
  it("nome interno vazio permite derivar do nome oficial", () => {
    expect(nomeCurto({ slug: "x", nome_interno: "  ", nome_oficial: "BUTIÁ PLUS FUNDO DE INVESTIMENTO" })).toBe("Butiá Plus");
  });
  it("abrevia Ibovespa para Ibov. e mantém CDI", () => {
    expect(rotuloBenchmark("Ibovespa")).toBe("Ibov.");
    expect(rotuloBenchmark("CDI")).toBe("CDI");
  });
  it("sem benchmark: só o retorno do fundo", () => {
    const l = { perfil_risco_retorno: { colunas: [], linhas: [{ id: "retorno_12", fundo: -0.0164, por_benchmark: { Ibovespa: 0.12 } }] } } as unknown as Lamina;
    expect(retorno12(l, false)).toEqual({ fundo: -0.0164 });
    expect(retorno12(l, true)).toEqual({ fundo: -0.0164, benchmark: 0.12 });
  });
  it("prefixo das rotas bate com a pasta", () => {
    expect(existsSync(resolve(__dirname, `../routes${PREFIXO_OPS}/laminas`))).toBe(true);
  });
});
