import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FUNDOS_MODELO_MKT } from "@/config/textosFixos";
import { CASCATA_OMITIR_SE_AVISO } from "@/config/cascata";
import { blocosMarketing, cascatasOmitidas, serieCascata, variantePagina1, type LaminaMkt } from "@/lib/mkt";
import { alturasGraficosEmpilhados } from "@/lib/mkt-layout";

const ler = (s: string) => JSON.parse(readFileSync(`public/data/laminas/2026-10/${s}.json`, "utf8")) as LaminaMkt;
const EXC = ["excellence-cic", "excellence-prev-fim", "excellence-prev-cic"];
const janela = (aviso: string | null = null) => ({ itens: [{ categoria: "Caixa", valor: 0.01 }, { categoria: "Dólar", valor: -0.004 }, { categoria: "Outros", valor: 0.001, ajuste: true }], total: 0.007, benchmark: { nome: "CDI", valor: 0.01 }, aviso, erro: null });

describe("lote 2 — cascatas", () => {
  it("inclui os 3 Excellence no modelo marketing e a omissão está ligada", () => {
    for (const s of EXC) expect(FUNDOS_MODELO_MKT).toContain(s);
    expect(CASCATA_OMITIR_SE_AVISO).toBe(true);
  });
  it("JSONs reais: as duas cascatas aparecem nos 3 fundos, sem omissão", () => {
    for (const s of EXC) {
      const l = ler(s);
      expect(blocosMarketing(l).cascataMensal).toBe(true);
      expect(blocosMarketing(l).cascata12m).toBe(true);
      expect(cascatasOmitidas(l)).toEqual([]);
      expect(variantePagina1(l)).toBe("empilhada");
    }
  });
  it("simulado: janela com aviso é omitida e sinalizada", () => {
    const l = { fundo: { slug: "x", aba: "x" }, cascata: { mensal: janela(), "12m": janela("atribuição não fecha") } } as LaminaMkt;
    expect(blocosMarketing(l).cascataMensal).toBe(true);
    expect(blocosMarketing(l).cascata12m).toBe(false);
    expect(cascatasOmitidas(l)).toEqual(["12m"]);
  });
  it("simulado: com a constante desligada, janela com aviso é desenhada", () => {
    const l = { fundo: { slug: "x", aba: "x" }, cascata: { mensal: janela("aviso") } } as LaminaMkt;
    expect(cascatasOmitidas(l, false)).toEqual([]);
  });
  it("serieCascata acumula as faixas, marca Outros como ajuste e fecha com Total", () => {
    const s = serieCascata(janela());
    expect(s.map((p) => p.tipo)).toEqual(["positivo", "negativo", "ajuste", "total"]);
    expect(s[1]?.faixa[0]).toBeCloseTo(0.006);
    expect(s[1]?.faixa[1]).toBeCloseTo(0.01);
    expect(s[3]?.faixa).toEqual([0, 0.007]);
  });
  it("altura proporcional ao número de itens, com mínimo de 150 px", () => {
    const [a, b] = alturasGraficosEmpilhados(600, [{ peso: 12, minimo: 150 }, { peso: 8, minimo: 150 }]);
    expect(a).toBeCloseTo(360); expect(b).toBeCloseTo(240);
    const [, c] = alturasGraficosEmpilhados(400, [{ peso: 12, minimo: 150 }, { peso: 2, minimo: 170 }]);
    expect(c).toBe(170);
  });
});
