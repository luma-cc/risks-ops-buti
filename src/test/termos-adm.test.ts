import { describe, expect, it } from "vitest";
import { validar, type EntradaApp, type LinhaGenial } from "@/lib/genial";
import { corpoEnvio, corretorasDisponiveis, lerVencimento, vencimentosAnteriores, auditarDatas, brParaISO, compararComTermos, derivarEventos, enviadosDe, lerCsvSnapshot, montarEnvio, periodoEnvio, assuntoEnvio, unificarEventos, vigentes, datasFaltantes, type LinhaSnapshot, type Snapshot } from "@/lib/termos-adm";

const feriados = new Set<string>(["2026-11-02"]);
const S = (data: string, linhas: Partial<LinhaSnapshot>[], enviado_em = `${data}T20:00:00Z`): Snapshot => ({ id: data + enviado_em, data, hash: data, arquivo: "", enviado_em, enviado_por: "a", linhas: linhas.map((l) => ({ contrato: "1", conta: "c", ativo: "VALE3T", lado: "C", vencimento: "2026-12-22", preco: 10, valor: 0, qtd: 100, corretora: "120", ...l })) });

describe("Termos fase 3B", () => {
  it("accepts Dt Vencimento as dd/mm/aaaa or ISO aaaa-mm-dd, reports the format and refuses anything else", () => {
    const csv = "Número do Contrato;Conta;Ativo;Lado;Dt Vencimento;Preço;Valor;Qtd Atual;Corretora Executora\n1;c;A;C;2026-12-22;1;1;1;120\n2;c;B;C;22/12/2026;1;1;1;120\n3;c;C;C;22-12-2026;1;1;1;120\n4;c;D;C;26-12-22;1;1;1;120";
    const r = lerCsvSnapshot(csv);
    expect(r.linhas.map((l) => l.vencimento)).toEqual(["2026-12-22", "2026-12-22"]);
    expect(r.formatos.sort()).toEqual(["aaaa-mm-dd", "dd/mm/aaaa"]);
    expect(r.erros).toHaveLength(2);
    expect(r.erros[0]).toContain("22-12-2026");
  });
  it("imports lines due before the snapshot date and flags them in Datas suspeitas", () => {
    const snap = S("2026-11-10", [{ contrato: "7", vencimento: "2026-11-05" }, { contrato: "8" }]);
    expect(vencimentosAnteriores(snap.linhas, "2026-11-10")).toHaveLength(1);
    const s = auditarDatas({ entradas: [], contratos: [], eventos: [], dataRef: "2026-11-27", feriados, correcoes: [], snapshots: [snap] });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ origem: "snapshot", motivo: "Vencimento anterior ao snapshot", chave: "2026-11-10|7" });
  });
  it("Envio Genial includes only broker 120 by default, others on request, never 186", () => {
    const ev = (cod: string, chave: string) => ({ chave, contrato: chave, corretora: cod, corretora_cod: cod, ativo: "X", vencimento: "2026-11-20", qtd: 1, valor: 1, evento: "Vencimento" as const, data: "2026-11-20", data_operacao: null, preco: null });
    const es = [ev("120", "a"), ev("3", "b"), ev("186", "c")];
    const base = { ini: "2026-11-01", fim: "2026-11-30", enviados: new Set<string>(), excluidos: new Set<string>(), inconsistentes: new Set<string>(), suspeitas: new Set<string>(), feriados };
    expect(montarEnvio(es, base).linhas.map((l) => l.chave)).toEqual(["a"]);
    expect(montarEnvio(es, { ...base, corretoras: new Set(["120", "3", "186"]) }).linhas.map((l) => l.chave)).toEqual(["a", "b"]);
    expect(corretorasDisponiveis(es).map(([c]) => c)).toEqual(["3", "120"]);
  });
  it("e-mail draft uses the approved subject and body", () => {
    expect(assuntoEnvio("2026-11-02", "2026-11-06")).toBe("Termos Vencidos/Antecipados | 02 Nov 26 à 06 Nov 26 | Butiá Investimentos");
    expect(corpoEnvio()).toBe("Prezados, bom dia.\n\nSeguem em anexo termos vencidos/antecipados na última semana.\n\nAtenciosamente,\nEquipe Operações Butiá");
  });
  it("reads Dt Vencimento strictly as dd/mm/aaaa (never infers)", () => {
    expect(brParaISO("05/10/2026")).toBe("2026-10-05");
    expect(brParaISO("2026-10-05")).toBeNull();
    expect(lerVencimento("2026-10-05")).toEqual({ iso: "2026-10-05", formato: "aaaa-mm-dd" });
    expect(brParaISO("31/02/2026")).toBeNull();
    const csv = "\uFEFFNúmero do Contrato;Conta;Ativo;Lado;Dt Vencimento;Preço;Valor;Qtd Atual;Corretora Executora\n59;235318;vale3t;C;05/10/2026;10,50;1.050,00;100;120\n60;1;X;C;10/13/2026;1;1;1;120";
    const r = lerCsvSnapshot(csv);
    expect(r.linhas[0]).toMatchObject({ contrato: "59", ativo: "VALE3T", vencimento: "2026-10-05", preco: 10.5, valor: 1050, qtd: 100 });
    expect(r.erros[0]).toContain("10/13/2026");
  });
  it("flags day/month swapped (vencimento 2026-05-10 with event on 05/10) and suggests the swap", () => {
    const s = auditarDatas({ entradas: [], contratos: [], eventos: [{ data: "2026-10-05", tipo: "Vencimento", contrato: "9", corretora: 120, ativo: "X", vencimento: "2026-05-10", qtd: 1 }], dataRef: "2026-11-27", feriados, correcoes: [] });
    expect(s).toHaveLength(1);
    expect(s[0]!.sugestao).toBe("2026-10-05");
  });
  it("records a ticker change on the same contract without an event", () => {
    const r = derivarEventos([S("2026-11-03", [{ ativo: "AAAA3T" }]), S("2026-11-04", [{ ativo: "BBBB3T" }])], feriados);
    expect(r.trocas).toEqual([{ data: "2026-11-04", contrato: "1", de: "AAAA3T", para: "BBBB3T" }]);
    expect(r.eventos).toEqual([]);
  });
  it("partial anticipation uses the quantity difference", () => {
    const r = derivarEventos([S("2026-11-03", [{ qtd: 100 }]), S("2026-11-04", [{ qtd: 60 }])], feriados);
    expect(r.eventos[0]).toMatchObject({ tipo: "Antecipação parcial", qtd: 40, valor: 400 });
  });
  it("disappearance on the business day after maturity is a maturity", () => {
    const r = derivarEventos([S("2026-10-30", [{ vencimento: "2026-10-30" }]), S("2026-11-03", [])], feriados);
    expect(r.eventos[0]).toMatchObject({ tipo: "Vencimento", lacuna: false });
  });
  it("marks a fully anticipated contract that reappears as inconsistent and blocks it from the batch", () => {
    const ss = [S("2026-11-03", [{}]), S("2026-11-04", []), S("2026-11-05", [{}])];
    const r = derivarEventos(ss, feriados);
    expect(r.eventos[0]).toMatchObject({ tipo: "Antecipação total", inconsistente: true });
    const u = unificarEventos({ termos: [], snap: r.eventos, correcoes: [], feriados, operacao: () => null });
    const m = montarEnvio(u.eventos, { ini: "2026-11-01", fim: "2026-11-30", enviados: new Set(), excluidos: new Set(), inconsistentes: u.inconsistentes, suspeitas: new Set(), feriados });
    expect(m.linhas).toEqual([]);
    expect(m.bloqueados[0]!.motivo).toContain("inconsistente");
  });
  it("does not duplicate an event Termos already generated and shows differences", () => {
    const ev = derivarEventos([S("2026-11-03", [{ qtd: 100 }]), S("2026-11-04", [{ qtd: 60 }])], feriados).eventos;
    expect(compararComTermos(ev, [{ data: "2026-11-04", tipo: "Antecipação parcial", contrato: "1", corretora: 120, ativo: "VALE3T", vencimento: "2026-12-22", qtd: 40 }])[0]!.situacao).toBe("Já no Termos");
    expect(compararComTermos(ev, [{ data: "2026-11-04", tipo: "Antecipação parcial", contrato: "1", corretora: 120, ativo: "VALE3T", vencimento: "2026-12-22", qtd: 30 }])[0]!.situacao).toBe("Diferente do Termos");
    const u = unificarEventos({ termos: [{ data: "2026-11-04", tipo: "Antecipação parcial", contrato: "1", corretora: 120, ativo: "VALE3T", vencimento: "2026-12-22", qtd: 40 }], snap: ev, correcoes: [], feriados, operacao: () => null });
    expect(u.eventos).toHaveLength(1);
  });
  it("a sent batch never repeats events and the next period starts the day after", () => {
    const ev = derivarEventos([S("2026-11-03", [{ qtd: 100 }]), S("2026-11-04", [{ qtd: 60 }])], feriados).eventos;
    const u = unificarEventos({ termos: [], snap: ev, correcoes: [], feriados, operacao: () => null });
    const lote = { fim: "2026-11-06", chaves: u.eventos.map((e) => e.chave) };
    const m = montarEnvio(u.eventos, { ini: "2026-11-01", fim: "2026-11-30", enviados: enviadosDe([lote]), excluidos: new Set(), inconsistentes: new Set(), suspeitas: new Set(), feriados });
    expect(m.linhas).toEqual([]);
    expect(periodoEnvio([lote], "2026-11-13", null)).toEqual({ ini: "2026-11-07", fim: "2026-11-13" });
    expect(periodoEnvio([], "2026-11-13", null)).toBeNull();
    expect(assuntoEnvio("2026-11-07", "2026-11-13")).toBe("Termos Vencidos/Antecipados | 07 Nov 26 à 13 Nov 26 | Butiá Investimentos");
  });
  it("snapshot resend becomes a new version and the latest one wins", () => {
    const v = vigentes([S("2026-11-03", [{ qtd: 100 }], "2026-11-03T10:00:00Z"), S("2026-11-03", [{ qtd: 80 }], "2026-11-03T12:00:00Z")]);
    expect(v).toHaveLength(1);
    expect(v[0]!.linhas[0]!.qtd).toBe(80);
    expect(datasFaltantes(new Set(["2026-10-08"]), "2026-10-12", feriados)).toEqual(["2026-10-09", "2026-10-12"]);
  });
});

describe("Genial 3A adjustments", () => {
  const L = (p: Partial<LinhaGenial>): LinhaGenial => ({ linha: 3, encerrado: false, data: "2026-10-01", d2: "2026-10-05", papel: "VALE3", qtde: 0, fin: 0, ida: 0, prazo: 30, taxa: 0, liquidacao: "2026-10-31", K: 0, L: 1, M: 0, N: 0, O: 0, P: 0, Q: 0, R: 0, S: 0, pagoEm: null, ...p });
  const E = (p: Partial<EntradaApp>): EntradaApp => ({ id: "e", data_operacao: "2026-10-01", vencimento: "2026-10-31", prazo: 30, corretora: 120, ativo: "VALE3T", qtd: 0, qtd_aberta: 1, preco_spot: 1, contratos: [], status: "Aberto", ...p });
  const base = { selic: [], anterior: null, eventos: [], contratosAbertos: new Set<string>(), feriados, ini: "2026-09-01", fim: "2026-11-30" };
  it("app-only entry on/after the return date is awaiting the next return", () => {
    const v = validar({ ...base, linhas: [], entradas: [E({ qtd: 10, data_operacao: "2026-11-19", vencimento: "2026-12-19" })], dataDevolucao: "2026-11-19" });
    expect(v.divergencias.map((d) => d.tipo)).toEqual(["Aguardando próxima devolução"]);
  });
  it("financial checked by group (date + ticker) before flagging", () => {
    const ls = [L({ linha: 3, qtde: 100, fin: 1100 }), L({ linha: 4, qtde: 50, fin: 400 })];
    const es = [E({ id: "a", qtd: 100, preco_spot: 10 }), E({ id: "b", qtd: 50, preco_spot: 10 })];
    const v = validar({ ...base, linhas: ls, entradas: es });
    expect(v.divergencias.map((d) => d.tipo)).not.toContain("Financeiro fora da tolerância");
  });
});
