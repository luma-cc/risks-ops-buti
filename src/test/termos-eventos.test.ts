import { describe, it, expect } from "vitest";
import { gerarEventosSnapshots, conferirHistorico, eventosVigentes, alteracoesLotes } from "@/lib/termos-eventos";
import { calcularCorretagem, parametroPadrao, resumirCorretagem, type BaseCorretagem } from "@/lib/termos-corretagem";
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

describe("Corretagem literal, sem estimativa", () => {
  const base: BaseCorretagem = { contrato: "1", corretora: "120", ativo: "X", data_operacao: "2026-11-03", data_liquidacao: "2026-11-05", tipo: "Antecipação total", qtd: 1, valor: 1000, juros_embutidos: 20 };
  const indices = [{ data: "2026-11-03", cdi: 100 }, { data: "2026-11-04", cdi: 101 }, { data: "2026-11-05", cdi: 102 }];
  it("calculates Valor × CDI ratio minus embedded interest, with default 50% split", () => {
    expect(calcularCorretagem(base, parametroPadrao("120"), indices, fer)).toMatchObject({ carrego: 1020, resultado: 1000, valor_pagar: 500, lacunas: [] });
  });
  it("excludes carrying broker 186", () => expect(calcularCorretagem({ ...base, corretora: "186" }, parametroPadrao("186"), indices, fer)).toBeNull());
  it("blocks calculation on a missing intermediate CDI day", () => expect(calcularCorretagem(base, parametroPadrao("120"), indices.filter((i) => i.data !== "2026-11-04"), fer)).toMatchObject({ valor_pagar: null, lacunas: ["CDI ausente em 2026-11-04"] }));
  it("does not require holidays or weekends inside the series", () => expect(calcularCorretagem(base, parametroPadrao("120"), indices.filter((i) => i.data !== "2026-11-04"), new Set(["2026-11-04"]))) .toMatchObject({ valor_pagar: 500 }));
  it("requires confirmation for maturity application and leaves rebate blank", () => {
    expect(parametroPadrao("120")).toMatchObject({ vale_vencimento: true, vencimento_confirmado: false, rebate: null });
    expect(calcularCorretagem({ ...base, tipo: "Vencimento" }, parametroPadrao("120"), indices, fer)).toMatchObject({ valor_pagar: null, lacunas: ["Aplicação no vencimento a confirmar"] });
  });
  it("groups concrete calculated and pending amounts without summing nulls as zero results", () => {
    const a = calcularCorretagem(base, parametroPadrao("120"), indices, fer), b = calcularCorretagem({ ...base, valor: null }, parametroPadrao("120"), indices, fer);
    if (!a || !b) throw new Error("Missing brokerage result");
    expect(resumirCorretagem([a,b], "mes")).toEqual([{ grupo: "2026-11 · 120", calculados: 1, pendentes: 1, valor_pagar: 500 }]);
  });
});