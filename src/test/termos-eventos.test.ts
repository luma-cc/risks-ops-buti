import { describe, it, expect } from "vitest";
import { gerarEventosSnapshots, conferirHistorico, eventosVigentes, alteracoesLotes } from "@/lib/termos-eventos";
import { calcularCorretagem, diferencaSelic, idaDaPlanilha, parametroPadrao, resumirCorretagem, type BaseCorretagem } from "@/lib/termos-corretagem";
import type { LinhaGenial } from "@/lib/genial";
import { unificarEventos, type LinhaSnapshot, type Snapshot, type EventoTermos, type Lote } from "@/lib/termos-adm";
const fer = new Set<string>();
const linha = (p: Partial<LinhaSnapshot>): LinhaSnapshot => ({ contrato: "1", conta: "a", ativo: "INBR32T", lado: "Venda", vencimento: "2026-11-09", qtd: 10737, valor: 388464.66, preco: 36.18, corretora: "120", ...p });
const snap = (data: string, linhas: LinhaSnapshot[]): Snapshot => ({ id: data, data, hash: data, enviado_em: data, arquivo: "", enviado_por: "", linhas });
const historico = (p: Partial<EventoTermos>): EventoTermos => ({ contrato: "1", data: "2026-10-19", ativo: "INBR32T", vencimento: "2026-11-09", qtd: 10737, corretora: 120, tipo: "Antecipação total", fonte: "histórico", ...p });

describe("Renumerações e datas de eventos", () => {
  it("pairs one-to-one with R$1 tolerance and does not generate a settlement", () => {
    const r = gerarEventosSnapshots([snap("2026-10-16", [linha({})]), snap("2026-10-19", [linha({ contrato: "2", ativo: "INBR34T", valor: 388465.66 })])], fer);
    expect(r.eventos).toHaveLength(0); expect(r.trocas).toHaveLength(1);
    expect(r.trocas[0]?.vinculos).toEqual([{ contrato: "2", origens: [{ contrato: "1", qtd: 10737 }] }]);
  });
  it("does not pair outside tolerance or across account, maturity or root", () => {
    for (const p of [{ valor: 388465.67 }, { conta: "b" }, { vencimento: "2026-11-10" }, { ativo: "VALE3T" }]) {
      const r = gerarEventosSnapshots([snap("2026-10-16", [linha({})]), snap("2026-10-19", [linha({ contrato: "2", ativo: "INBR34T", ...p })])], fer);
      expect(r.trocas).toHaveLength(0); expect(r.eventos).toHaveLength(1);
    }
  });
  it("pairs split contracts by quantity and value sum and keeps the original chain", () => {
    const r = gerarEventosSnapshots([snap("2026-10-16", [linha({ qtd: 100, valor: 1000, preco: 10 })]), snap("2026-10-19", [linha({ contrato: "2", ativo: "INBR34T", qtd: 40, valor: 400 }), linha({ contrato: "3", ativo: "INBR34T", qtd: 60, valor: 600 })]), snap("2026-11-10", [])], fer);
    expect(r.trocas).toHaveLength(1); expect(r.eventos).toHaveLength(2);
    expect(r.eventos.map((e) => e.origens)).toEqual([[{ contrato: "1", qtd: 40 }], [{ contrato: "1", qtd: 60 }]]);
    expect(r.eventos.map((e) => e.data)).toEqual(["2026-11-09", "2026-11-09"]);
  });
  it("pairs grouped contracts by their sum", () => {
    const r = gerarEventosSnapshots([snap("2026-10-16", [linha({ contrato: "1", qtd: 40, valor: 400 }), linha({ contrato: "2", qtd: 60, valor: 600 })]), snap("2026-10-19", [linha({ contrato: "3", ativo: "INBR34T", qtd: 100, valor: 1000 })])], fer);
    expect(r.eventos).toHaveLength(0); expect(r.trocas[0]?.antigos).toHaveLength(2);
    expect(r.trocas[0]?.vinculos?.[0]?.origens).toEqual([{ contrato: "1", qtd: 40 }, { contrato: "2", qtd: 60 }]);
  });
  it("shows 7400 anticipated once from 10737 to 3337 on the first reduced snapshot", () => {
    const r = gerarEventosSnapshots([snap("2026-10-19", [linha({ contrato: "5983302", ativo: "INBR34T" })]), snap("2026-10-20", [linha({ contrato: "5983302", ativo: "INBR34T", qtd: 3337 })])], fer);
    expect(r.eventos).toHaveLength(1);
    expect(r.eventos[0]).toMatchObject({ contrato: "5983302", qtd: 7400, qtd_anterior: 10737, qtd_atual: 3337, data: "2026-10-20", data_snapshot: "2026-10-20", data_anterior: "2026-10-19", tipo: "Antecipação parcial" });
  });
  it("a delayed disappearance becomes maturity dated at the due date", () => {
    const r = gerarEventosSnapshots([snap("2026-11-06", [linha({})]), snap("2026-11-11", [])], fer);
    expect(r.eventos[0]).toMatchObject({ data: "2026-11-09", data_snapshot: "2026-11-11", data_anterior: "2026-11-06", tipo: "Vencimento", lacuna: true });
  });
});

describe("Conferência e substituição", () => {
  const s = gerarEventosSnapshots([snap("2026-10-16", [linha({})]), snap("2026-10-19", [])], fer).eventos;
  it("reports Confere for identical history", () => expect(conferirHistorico([historico({})], s, "2026-10-16")[0]?.resultado).toBe("Confere"));
  it("reports Tipo diferente and marks the original Substituído", () => expect(conferirHistorico([historico({ tipo: "Vencimento" })], s, "2026-10-16")[0]).toMatchObject({ resultado: "Tipo diferente", estado: "Substituído" }));
  it("reports Data diferente without putting date into the match key", () => expect(conferirHistorico([historico({ data: "2026-10-20" })], s, "2026-10-16")[0]?.resultado).toBe("Data diferente"));
  it("reports Só no histórico and excludes it from active events", () => {
    const h = [historico({ contrato: "9" })];
    expect(conferirHistorico(h, [], "2026-10-16")[0]).toMatchObject({ resultado: "Só no histórico", estado: "Substituído" });
    expect(eventosVigentes(h, [], "2026-10-16")).toEqual([]);
  });
  it("reports Só nos snapshots", () => expect(conferirHistorico([], s, "2026-10-16")[0]?.resultado).toBe("Só nos snapshots"));
  it("preserves history before the first snapshot", () => {
    const h = [historico({ data: "2026-10-15" })];
    expect(conferirHistorico(h, [], "2026-10-16")[0]).toMatchObject({ resultado: "Histórico sem snapshot", estado: "Histórico sem snapshot" });
    expect(eventosVigentes(h, [], "2026-10-16")).toEqual(h);
  });
  it("without contract matches by exact ticker, maturity, quantity and account", () => {
    const c = conferirHistorico([historico({ contrato: "", conta: "a" })], s, "2026-10-16");
    expect(c[0]?.resultado).toBe("Confere"); expect(c).toHaveLength(1);
  });
  it("a renumbering replaces the historic settlement and never reaches Genial", () => {
    const r = gerarEventosSnapshots([snap("2026-10-16", [linha({})]), snap("2026-10-19", [linha({ contrato: "2", ativo: "INBR34T" })])], fer);
    const h = [historico({})];
    expect(conferirHistorico(h, r.eventos, r.primeiraData, r.trocas)[0]).toMatchObject({ resultado: "Tipo diferente", estado: "Substituído" });
    expect(unificarEventos({ termos: h, snap: r.eventos, primeiraData: r.primeiraData, trocas: r.trocas, correcoes: [], feriados: fer, operacao: () => null }).eventos).toEqual([]);
  });
  it("sent renumbered event is retained as a cancellation in a correction batch", () => {
    const r = gerarEventosSnapshots([snap("2026-10-16", [linha({})]), snap("2026-10-19", [linha({ contrato: "2", ativo: "INBR34T" })])], fer);
    const anterior = { chave: "1|2026-10-19|10737", contrato: "1", corretora: "Genial", corretora_cod: "120", ativo: "INBR32T", vencimento: "2026-11-09", qtd: 10737, valor: 388464.66, evento: "Antecipação" as const, data: "2026-10-19", data_operacao: null, preco: null };
    const l: Lote = { id: "l", inicio: "2026-10-16", fim: "2026-10-19", tipo: "Normal", chaves: [anterior.chave], eventos: [anterior], marcado_em: "", marcado_por: "" };
    const a = alteracoesLotes([l], [], r.trocas); expect(a[0]).toMatchObject({ atual: null, anterior, lote_id: "l" });
    const cor: Lote = { ...l, id: "c", tipo: "Correção", corrige_lote_id: "l", alteracoes: a };
    expect(alteracoesLotes([l, cor], [], r.trocas)).toEqual([]);
  });
});

describe("Corretagem (resultado 100%)", () => {
  const sem = new Set<string>();
  const base: BaseCorretagem = { contrato: "1", corretora: "120", ativo: "ABCD3T", data_operacao: "2026-11-02", data_liquidacao: "2026-11-06", tipo: "Antecipação total", qtd: 100, preco_spot: 10, preco_termo: 10.2, ida_planilha: null };
  const p = { ...parametroPadrao("120"), custo_b3: 0.1 };
  const indices = [{ data: "2026-11-04", cdi: 100 }, { data: "2026-11-05", cdi: 101 }, { data: "2026-11-06", cdi: 102 }];
  it("valor crédito − IDA estimado × (CDI liquidação ÷ CDI D+2)", () => {
    const r = calcularCorretagem(base, p, indices, sem)!;
    expect(r).toMatchObject({ d2: "2026-11-04", fin_pregao: 1000, ida_estimado: true, lacunas: [] });
    expect(r.valor_credito).toBeCloseTo(1020); expect(r.taxa).toBeCloseTo(2); expect(r.ida).toBeCloseTo(1001); expect(r.taxa_carrego).toBeCloseTo(1.02); expect(r.resultado).toBeCloseTo(1020 - 1001 * 1.02);
  });
  it("uses the broker sheet IDA and shows its difference to FIN × (1 + custo B3)", () => {
    const r = calcularCorretagem({ ...base, ida_planilha: 1002 }, p, indices, sem)!;
    expect(r.ida_estimado).toBe(false); expect(r.dif_ida).toBeCloseTo(1); expect(r.resultado).toBeCloseTo(1020 - 1002 * 1.02);
  });
  it("defaults: custo B3 0,0908%; division, maturity and rebate empty", () => expect(parametroPadrao("1026")).toEqual({ corretora: "1026", custo_b3: 0.0908, percentual_divisao: null, vale_vencimento: null, rebate: null }));
  it("ignores division and rebate parameters", () => expect(calcularCorretagem(base, { ...p, percentual_divisao: 50, rebate: 10 }, indices, sem)!.resultado).toBeCloseTo(1020 - 1001 * 1.02));
  it("excludes carrying broker 186", () => expect(calcularCorretagem({ ...base, corretora: "186" }, p, indices, sem)).toBeNull());
  it("blocks on a missing CDI day, never estimating", () => expect(calcularCorretagem(base, p, indices.filter((i) => i.data !== "2026-11-05"), sem)).toMatchObject({ resultado: null, lacunas: ["CDI ausente em 2026-11-05"] }));
  it("skips holidays inside the series", () => expect(calcularCorretagem(base, p, indices.filter((i) => i.data !== "2026-11-05"), new Set(["2026-11-05"]))!.resultado).not.toBeNull());
  it("prorates sheet IDA by quantity on the same date and ticker", () => expect(idaDaPlanilha([{ data: "2026-11-02", papel: "ABCD3", qtde: 200, ida: 2002 } as LinhaGenial], "2026-11-02", "ABCD3T", 100)).toBeCloseTo(1001));
  it("compares carry rate with the Genial selic column", () => expect(diferencaSelic(calcularCorretagem(base, p, indices, sem)!, [["2026-11-04", 1], ["2026-11-06", 1.01]])).toBeCloseTo(0.01));
  it("groups results by month, counting pending apart", () => {
    const a = calcularCorretagem(base, p, indices, sem)!, b = calcularCorretagem({ ...base, preco_termo: null }, p, indices, sem)!;
    expect(resumirCorretagem([a, b], "mes")).toMatchObject([{ grupo: "2026-11 · 120", calculados: 1, pendentes: 1, estimados: 1 }]);
  });
});