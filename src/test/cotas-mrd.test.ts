import { describe, expect, it } from "vitest";
import { alertasIndices, escolherMrd, fatorSelicDiario, lerAbaIndices, lerAbaSelic, mapearIndices, sugerirFundo, type Celula, type Grade } from "@/lib/cotas-mrd";

const s = (v: string): Celula => ({ v, t: "s" }), n = (v: number): Celula => ({ v: String(v), t: "n" });
const H = [s("Pivot"), s("Asset's Name"), s("Date"), s("NAV/Closing Price Adjusted for Corporate Actions")];
const FUNDOS = [{ cod_carteira: "TOP_CP_CIC", cod_arquivo: "BUTIA_TOP_FIQ_RF_CP" }, { cod_carteira: "TOP_CP_RF", cod_arquivo: "BUTIA_TOP_CP_FIRF_M" }, { cod_carteira: "Vila_FIM_CP", cod_arquivo: "VILA_FIM" }, { cod_carteira: "Excellence_PREV_FIM", cod_arquivo: "BUTIA_EXCEL_PREV_FIM" }, { cod_carteira: "Excellence_PREV_CIC", cod_arquivo: "BUTIA_PREV_FIC_FIM" }];

describe("mrd.xlsx", () => {
  it("finds columns by header name, ignoring other columns and blank rows", () => {
    const g: Grade = [H, [s("x"), s("CDI"), n(46356), n(4416.01)], [], [s(""), s("IPCA"), s("30/11/2026"), n(567.2)]];
    const r = lerAbaIndices(g);
    expect(r).toEqual({ ok: true, linhas: [{ nome: "CDI", data: "2026-11-30", valor: 4416.01 }, { nome: "IPCA", data: "2026-11-30", valor: 567.2 }] });
  });
  it("rejects the tab on empty, QTLINK text or error values", () => {
    for (const c of [{ v: "", t: "vazio" } as Celula, s("Calculando QTLINK.."), { v: "#N/A", t: "e" } as Celula]) {
      const r = lerAbaIndices([H, [s(""), s("CDI"), n(46356), c]]);
      expect(r.ok).toBe(false);
    }
  });
  it("selic reads Date and the NAV rate column, decimal rate only", () => {
    const g: Grade = [[s("Calculando QTLINK.."), s("Date"), s("NAV/Closing Price Adjusted for Corporate Actions"), s("fator")], [s("SELIC"), n(46356), n(0.1365), s("=F")]];
    expect(lerAbaSelic(g)).toEqual({ ok: true, linhas: [{ data: "2026-11-30", taxa: 0.1365 }] });
    expect(lerAbaSelic([g[0]!, [s(""), n(46356), n(13.65)]]).ok).toBe(false);
    expect(fatorSelicDiario(0.0765)).toBeCloseTo(Math.pow(1.0765, 1 / 252), 15);
  });
  it("maps aliases to series and funds; unmapped names listed with a suggestion, no error", () => {
    const m = mapearIndices([{ nome: "CDI", data: "2026-11-30", valor: 1 }, { nome: "BUTIÁ TOP FIF CIC RENDA FIXA", data: "2026-11-30", valor: 2 }, { nome: "VILA FIF MULTIMERCADO", data: "2026-11-30", valor: 3 }],
      [{ apelido: "CDI", tipo: "indice", alvo: "cdi" }, { apelido: "BUTIA TOP FIF CIC RENDA FIXA", tipo: "fundo", alvo: "TOP_CP_CIC" }], FUNDOS);
    expect(m.indices).toEqual([{ data: "2026-11-30", serie: "cdi", valor: 1 }]);
    expect(m.cotas).toEqual([{ data: "2026-11-30", cod_carteira: "TOP_CP_CIC", cota: 2 }]);
    expect(m.naoMapeados).toEqual([{ nome: "VILA FIF MULTIMERCADO", linhas: 1, sugestao: "Vila_FIM_CP" }]);
  });
  it("suggests the most likely fund", () => {
    expect(sugerirFundo("BUTIÁ TOP FIF CIC RENDA FIXA", FUNDOS)).toBe("TOP_CP_CIC");
    expect(sugerirFundo("BUTIÁ EXCELLENCE PREVIDÊNCIA FIF MULTIMERCADO", FUNDOS)).toBe("Excellence_PREV_FIM");
  });
  it("liga pelo cod Quantum e usa apelido apenas quando Quantum estiver vazio", () => {
    const cadastro = [{ cod_carteira: "Long_Biased_FIA", cod_arquivo: "BUTIA_FUND_LB_FIA", cod_quantum: "BUTIÁ FUNDAMENTAL LONG BIASED FIF AÇÕES", apelido: "Long Biased" }, { cod_carteira: "Multicap_CIC", cod_arquivo: "MULTICAP", cod_quantum: null, apelido: "Butiá Multi-Cap CIC" }];
    const m = mapearIndices([{ nome: "BUTIÁ FUNDAMENTAL LONG BIASED FIF AÇÕES", data: "2026-11-30", valor: 2 }, { nome: "Butiá Multi-Cap CIC", data: "2026-11-30", valor: 3 }], [], cadastro);
    expect(m.cotas).toEqual([{ data: "2026-11-30", cod_carteira: "Long_Biased_FIA", cota: 2 }, { data: "2026-11-30", cod_carteira: "Multicap_CIC", cota: 3 }]);
  });
  it("ignora o ex-master Long Biased sem sugerir redirecionamento", () => {
    const m = mapearIndices([{ nome: "BUTIÁ FUNDAMENTAL LONG BIASED MASTER FIF AÇÕES", data: "2026-11-30", valor: 9 }], [{ apelido: "BUTIA FUNDAMENTAL LONG BIASED MASTER FIF ACOES", tipo: "fundo", alvo: "Long_Biased_FIA" }], [{ cod_carteira: "Long_Biased_FIA", cod_arquivo: "BUTIA_FUND_LB_FIA" }]);
    expect(m.cotas).toEqual([]);
    expect(m.naoMapeados).toEqual([{ nome: "BUTIÁ FUNDAMENTAL LONG BIASED MASTER FIF AÇÕES", linhas: 1, sugestao: null }]);
    expect(m.avisos[0]).toContain("Long_Biased_FIAx ignorado");
  });
  it("picks the most recent mrd regardless of case", () => {
    expect(escolherMrd([{ nome: "mrd.xlsx", modificado: "2026-12-01T10:00:00Z", arquivo: true }, { nome: "MRD.XLSX", modificado: "2026-12-01T12:00:00Z", arquivo: true }, { nome: "x.xml", modificado: "2026-12-02", arquivo: true }])?.nome).toBe("MRD.XLSX");
    expect(escolherMrd([{ nome: "a.xml", modificado: "", arquivo: true }])).toBeNull();
  });
  it("warns on CDI not growing, moves above limit and missing last business day", () => {
    const nomes = { cdi: "CDI", ibovespa: "Ibovespa", ida_ipca_infra: "IDA", ima_geral: "IMA Geral", ima_b_5: "IMA-B 5", ipca: "IPCA" };
    const a = alertasIndices([{ data: "2026-11-26", cdi: 10, ibovespa: 100 }, { data: "2026-11-27", cdi: 10, ibovespa: 106 }], { ibovespa: 0.05 }, "2026-11-27", nomes);
    expect(a.filter((x) => x.tipo === "cdi_parado")).toHaveLength(1);
    expect(a.filter((x) => x.tipo === "variacao").map((x) => x.serie)).toEqual(["ibovespa"]);
    expect(a.filter((x) => x.tipo === "sem_dado").map((x) => x.serie)).toEqual(["ida_ipca_infra", "ima_geral", "ima_b_5", "ipca"]);
  });
});
