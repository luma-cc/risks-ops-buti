import { describe, expect, it } from "vitest";
import { casar, conferirEventos, decomporSaldo, recalcular, validar, type EntradaApp, type EventoApp, type LinhaGenial } from "@/lib/genial";

const L = (p: Partial<LinhaGenial>): LinhaGenial => ({ linha: 3, encerrado: false, data: "2026-10-01", d2: "2026-10-05", papel: "X", qtde: 0, fin: 0, ida: 0, prazo: 30, taxa: 0, liquidacao: "2026-10-31", K: 0, L: 1, M: 0, N: 0, O: 0, P: 0, Q: 0, R: 0, S: 0, pagoEm: null, ...p });
const E = (p: Partial<EntradaApp>): EntradaApp => ({ id: "e", data_operacao: "2026-10-01", vencimento: "2026-10-31", prazo: 30, corretora: 120, ativo: "XT", qtd: 0, qtd_aberta: 0, preco_spot: 1, contratos: [], status: "Aberto", ...p });
const V = (p: Partial<EventoApp>): EventoApp => ({ data: "2026-10-31", tipo: "Vencimento", contrato: "", corretora: 120, ativo: "XT", vencimento: "2026-10-31", qtd: 0, qtd_anterior: null, qtd_atual: null, ...p });
const feriados = new Set<string>(["2026-11-02"]);
const P = { ini: "2026-09-01", fim: "2026-11-30" };

describe("Genial validator", () => {
  it("matches INBR32 (Genial) with INBR34 (app) and flags only an observation", () => {
    const l = L({ papel: "INBR32", qtde: 4000, fin: 90680, data: "2026-11-11", prazo: 30 });
    const e = E({ ativo: "INBR34T", qtd: 4000, preco_spot: 22.67, data_operacao: "2026-11-11", vencimento: "2026-12-11", qtd_aberta: 4000, contratos: ["1"] });
    expect(casar([l], [e], P.ini, P.fim)[0]!.estado).toBe("Casado");
    const v = validar({ linhas: [l], selic: [], anterior: null, entradas: [e], eventos: [], contratosAbertos: new Set(), feriados, ...P });
    expect(v.divergencias.map((d) => d.tipo)).toContain("Ticker diferente (app × Genial)");
    expect(v.divergencias.map((d) => d.tipo)).not.toContain("Só na Genial");
  });
  it("accepts an anticipation whose liquidation date Genial typed over the formula", () => {
    const l = L({ papel: "INBR32", qtde: 10000, data: "2026-09-16", prazo: 30, liquidacao: "2026-09-28", encerrado: true });
    const ev = V({ tipo: "Antecipação total", data: "2026-09-28", ativo: "INBR32T", vencimento: "2026-10-16", qtd: 10000 });
    expect(conferirEventos([l], [ev], feriados, P.ini, P.fim)).toEqual([]);
  });
  it("treats an event on the business day after maturity as maturity (J by formula)", () => {
    const l = L({ papel: "AZEV4", qtde: 25000, data: "2026-10-01", prazo: 33, liquidacao: "2026-11-03", encerrado: true });
    const ev = V({ tipo: "Antecipação total", data: "2026-11-04", ativo: "AZEV4T", vencimento: "2026-11-03", qtd: 25000 });
    expect(conferirEventos([l], [ev], feriados, P.ini, P.fim)).toEqual([]);
    expect(conferirEventos([{ ...l, encerrado: false }], [ev], feriados, P.ini, P.fim)[0]!.tipo).toBe("Evento sem marcação");
  });
  it("splits a partial anticipation across Genial lines (VALE3 500 + 200, 1000 open)", () => {
    const base = { papel: "VALE3", data: "2026-10-23", prazo: 60 };
    const ls = [L({ ...base, linha: 738, qtde: 1000, liquidacao: "2026-12-22" }), L({ ...base, linha: 739, qtde: 500, liquidacao: "2026-10-29", encerrado: true }), L({ ...base, linha: 740, qtde: 200, liquidacao: "2026-10-29", encerrado: true })];
    const es = [949, 51].map((q) => E({ ativo: "VALE3T", data_operacao: base.data, vencimento: "2026-12-22", qtd: q, qtd_aberta: q })).concat([329, 171, 138, 62].map((q) => E({ ativo: "VALE3T", data_operacao: base.data, vencimento: "2026-12-22", qtd: q })));
    expect(casar(ls, es, P.ini, P.fim).every((c) => c.estado === "Casado")).toBe(true);
    const ev = V({ tipo: "Antecipação total", data: "2026-10-29", ativo: "VALE3T", vencimento: "2026-12-22", qtd: 700 });
    expect(conferirEventos(ls, [ev], feriados, P.ini, P.fim)).toEqual([]);
    const d = conferirEventos(ls, [{ ...ev, qtd: 750 }], feriados, P.ini, P.fim);
    expect(d[0]!.tipo).toBe("Divergência de quantidade");
    expect(d[0]!.detalhe).toContain("diferença 50");
  });
  it("flags a Genial calculation that differs by more than R$ 0,01", () => {
    const ok = L({ fin: 1000, taxa: 1, ida: 1000, d2: "2026-10-05", liquidacao: "2026-10-31", encerrado: true, N: 9, O: 9, Q: 4.5, R: 4.5 });
    const sel: [string, number][] = [["2026-10-05", 1], ["2026-10-31", 1.001]];
    expect(recalcular([ok], sel)[0]!.difs).toEqual([]);
    expect(recalcular([{ ...ok, N: 9.5 }], sel)[0]!.difs[0]).toMatch(/^N:/);
  });
  it("decomposes the balance between uploads and flags unexplained differences", () => {
    const a = [L({ linha: 3, papel: "A", encerrado: true, Q: 10, R: 10 }), L({ linha: 4, papel: "B", Q: 0, R: 10 })];
    const b = [a[0]!, L({ linha: 4, papel: "B", encerrado: true, Q: 5, R: 15 }), L({ linha: 5, papel: "C", S: 15, R: 0 })];
    const s = decomporSaldo(b, a);
    expect([s.saldo, s.novosQ, s.novosS]).toEqual([0, 5, 15]);
    expect(s.naoExplicada).toBeCloseTo(0);
    expect(decomporSaldo([...b.slice(0, 2), { ...b[2]!, R: 3 }], a).naoExplicada).toBeCloseTo(3);
  });
});
