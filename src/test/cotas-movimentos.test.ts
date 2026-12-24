import { describe, expect, it } from "vitest";
import { CAMPOS_MOV, formatarCnpj, formatoMi, lerMovimentos, lotesMov, montarDetalhe, montarSerie, periodoAtalho, somar, topComOutros, type CelulaChave, type CelulaSerie } from "@/lib/cotas-movimentos";

const cab = CAMPOS_MOV.join(";");
const linha = (o: Partial<Record<(typeof CAMPOS_MOV)[number], string>> = {}) => CAMPOS_MOV.map((c) => o[c] ?? ({ data: "2026-03-02", base_data: "cotizacao", fundo: "TOP_CP_CIC", distribuidor: "BTG", fluxo_interno: "False", recursos_casa: "False", cotista_exclusivo: "False", cotista_fundo: "", categoria: "aplicacao", valor: "1000.50", cotas: "10.5", n: "2", origem_dado: "real" } as Record<string, string>)[c]).join(";");

describe("leitura do movimentos_diario_final.csv", () => {
  it("aceita BOM, separador ; e ponto decimal, e resume a carga", () => {
    const r = lerMovimentos(`\uFEFF${cab}\r\n${linha()}\r\n${linha({ data: "2027-01-18", base_data: "impacto", fundo: "TOP_PREV_ICATU", distribuidor: "", cotas: "", n: "", origem_dado: "derivado_hist", fluxo_interno: "True" })}\r\n`);
    expect(r.resumo).toEqual({ linhas: 2, primeira: "2026-03-02", ultima: "2027-01-18", fundos: 2, por_origem: { real: 1, derivado_hist: 1 } });
    expect(r.linhas[0]).toEqual(["2026-03-02", "cotizacao", "TOP_CP_CIC", "BTG", false, false, false, "", "aplicacao", "1000.5", "10.5", 2, "real"]);
    expect(r.linhas[1]?.[4]).toBe(true);
    expect(r.linhas[1]?.[10]).toBe("");
  });
  it("recusa cabeçalho, categoria, vírgula decimal e valor negativo, dizendo a linha", () => {
    expect(() => lerMovimentos("data;fundo\n")).toThrow(/Cabeçalho inválido/);
    expect(() => lerMovimentos(`${cab}\n${linha({ categoria: "transferencia" })}`)).toThrow(/Linha 2: categoria/);
    expect(() => lerMovimentos(`${cab}\n${linha()}\n${linha({ valor: "1000,50" })}`)).toThrow(/Linha 3: valor inválido/);
    expect(() => lerMovimentos(`${cab}\n${linha({ valor: "-1" })}`)).toThrow(/negativo/);
    expect(() => lerMovimentos(`${cab}\n${linha({ fluxo_interno: "sim" })}`)).toThrow(/True ou False/);
  });
  it("divide em lotes sem perder linhas", () => {
    expect(lotesMov([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("regras de cálculo", () => {
  const c = (categoria: CelulaSerie["categoria"], valor: number, interno = false, periodo = "2026-01-01"): CelulaSerie => ({ periodo, categoria, interno, valor, n: 1, n_deriv: 0 });
  it("captação = aplicação; resgate = resgate + resgate total; come-cotas à parte; fluxo interno fora", () => {
    const t = somar([c("aplicacao", 100), c("resgate", 30), c("resgate_total", 20), c("come_cotas", 5), c("aplicacao", 999, true), c("resgate", 888, true)]);
    expect(t).toMatchObject({ captacao: 100, resgate: 50, liquida: 50, comeCotas: 5, liquidaAposComeCotas: 45, n: 4 });
    expect(somar([c("aplicacao", 999, true)], true).captacao).toBe(999);
  });
  it("acumula a captação líquida por período, em ordem", () => {
    const s = montarSerie([c("aplicacao", 10, false, "2026-02-01"), c("aplicacao", 100, false, "2026-01-01"), c("resgate", 40, false, "2026-01-01"), c("come_cotas", 5, false, "2026-02-01"), c("aplicacao", 7, true, "2026-02-01")]);
    expect(s.map((p) => [p.periodo, p.liquida, p.acumulada, p.acumuladaAposComeCotas])).toEqual([["2026-01-01", 60, 60, 60], ["2026-02-01", 10, 70, 65]]);
    expect(s[0]?.resgateNegativo).toBe(-40);
    expect(s[1]?.internoCaptacao).toBe(7);
  });
  it("detalhe por chave marca exclusivo e recursos da casa, e top 10 junta o resto em Outros", () => {
    const k = (chave: string, categoria: CelulaChave["categoria"], valor: number, extra: Partial<CelulaChave> = {}): CelulaChave => ({ chave, categoria, interno: false, valor, exclusivo: 0, casa: 0, n: 1, n_deriv: 0, ...extra });
    const d = montarDetalhe([k("A", "aplicacao", 100, { exclusivo: 40 }), k("A", "resgate", 30, { casa: 30 }), k("B", "resgate_total", 50), k("C", "aplicacao", 5), k("A", "aplicacao", 500, { interno: true })]);
    expect(d.find((x) => x.chave === "A")).toMatchObject({ captacao: 100, resgate: 30, liquida: 70, exclusivo: 40, casa: 30 });
    expect(d.find((x) => x.chave === "A")?.interno.captacao).toBe(500);
    expect(topComOutros(d, 2)).toEqual([{ chave: "A", liquida: 70, outros: false }, { chave: "B", liquida: -50, outros: false }, { chave: "Outros", liquida: 5, outros: true }]);
  });
});

describe("período e formatação", () => {
  it("atalhos de período", () => {
    expect(periodoAtalho("YTD", "2026-12-24")).toEqual({ inicio: "2026-01-01", fim: "2026-12-24" });
    expect(periodoAtalho("12M", "2026-12-24")).toEqual({ inicio: "2025-12-25", fim: "2026-12-24" });
    expect(periodoAtalho("ano-1", "2026-12-24")).toEqual({ inicio: "2025-01-01", fim: "2025-12-31" });
    expect(periodoAtalho("ano-2", "2026-12-24")).toEqual({ inicio: "2024-01-01", fim: "2024-12-31" });
    expect(periodoAtalho("Tudo", "2026-12-24", "2015-10-30")).toEqual({ inicio: "2015-10-30", fim: "2026-12-24" });
  });
  it("R$ mi com 1 casa, vírgula decimal, ponto de milhar e sinal −", () => {
    expect(formatoMi(132_700_000)).toBe("132,7");
    expect(formatoMi(-229_900_000)).toBe("−229,9");
    expect(formatoMi(1_234_560_000)).toBe("1.234,6");
    expect(formatoMi(79_700_000, true)).toBe("+79,7");
    expect(formatoMi(-20_000)).toBe("0,0");
  });
  it("CNPJ com máscara e zeros à esquerda", () => {
    expect(formatarCnpj("7865739000105")).toBe("07.865.739/0001-05");
    expect(formatarCnpj("22344843000148")).toBe("22.344.843/0001-48");
    expect(formatarCnpj("")).toBe("");
  });
});
