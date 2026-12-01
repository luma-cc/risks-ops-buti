import { describe, expect, it } from "vitest";
import { aceiteDe, chaveDivergencia, filtrarAceite, impedimentosCorretagem, marcaLegado, reconciliarEstoque, type Aceite } from "@/lib/termos-legado";

const ac = (p: Partial<Aceite>): Aceite => ({ lista: "genial", chave: "*", ate: null, observacao: "x", aceito_em: "", aceito_por: "a", ...p });

describe("data de corte do legado", () => {
  it("até a data de corte e sem snapshot é pre-app", () => expect(marcaLegado("2026-11-27", "2026-11-27", false)).toBe("pre-app"));
  it("depois da data de corte não recebe marca", () => expect(marcaLegado("2026-11-28", "2026-11-27", false)).toBeNull());
  it("confirmado por snapshot é validado pelo adm", () => expect(marcaLegado("2026-10-20", "2026-11-27", true)).toBe("validado pelo adm"));
});

describe("Aceito (legado)", () => {
  it("aceite em bloco cobre diferenças até a data, inclusive", () => {
    const a = [ac({ ate: "2026-11-27" })];
    expect(aceiteDe(a, "genial", "k", "2026-11-27")).not.toBeNull();
    expect(aceiteDe(a, "genial", "k", "2026-11-28")).toBeNull();
    expect(aceiteDe(a, "datas", "k", "2026-11-01")).toBeNull();
  });
  it("aceite por chave vale para a própria linha", () => {
    const k = chaveDivergencia({ tipo: "Só no app", data: "2026-12-01", papel: "PETR4" });
    expect(aceiteDe([ac({ chave: k })], "genial", k, "2026-12-01")?.chave).toBe(k);
  });
  it("aceitas saem das pendentes e ficam no filtro próprio", () => {
    const xs = [1, 2, 3]; const aceito = (x: number) => x === 2;
    expect(filtrarAceite(xs, "pendentes", aceito)).toEqual([1, 3]);
    expect(filtrarAceite(xs, "aceitos", aceito)).toEqual([2]);
  });
});

describe("Estoque x Entradas", () => {
  const r = reconciliarEstoque({
    snapshot: [{ contrato: "1", ativo: "PETR4T", qtd: 10, vencimento: "2027-01-10", corretora: "120" }, { contrato: "2", ativo: "VALE3T", qtd: 5, vencimento: "2027-02-10", corretora: "120" }],
    entradas: [
      { id: "a", data_operacao: "2026-11-01", ativo: "PETR4", vencimento: "2027-01-10", status: "Aberto", contratos: ["1"] },
      { id: "b", data_operacao: "2026-11-02", ativo: "ITUB4", vencimento: "2027-01-10", status: "Aberto", contratos: ["9"] },
      { id: "c", data_operacao: "2026-11-02", ativo: "ITUB4", vencimento: "2027-01-10", status: "Aberto", contratos: ["8"] },
    ],
    contratosComEvento: new Set(["8"]),
    genial: [{ data: "2026-11-01", papel: "PETR4", qtde: 10, liquidacao: "2027-01-10", encerrado: false }, { data: "2026-11-05", papel: "BBAS3", qtde: 3, liquidacao: "2027-03-01", encerrado: false }],
  });
  it("contrato no snapshot sem entrada", () => expect(r.semEntrada.map((l) => l.contrato)).toEqual(["2"]));
  it("entrada aberta fora do snapshot e sem evento", () => expect(r.sumiram.map((e) => e.id)).toEqual(["b"]));
  it("operação Genial sem contrato nem entrada", () => expect(r.genialSemPar.map((g) => g.papel)).toEqual(["BBAS3"]));
});

describe("estoque válido para corretagem", () => {
  it("aponta vencimento anterior ao snapshot e falta de entrada", () =>
    expect(impedimentosCorretagem({ vencimento: "2026-11-20", preco: 10, corretora: 120, entrada: null }, "2026-11-27")).toEqual(["Vencimento anterior ao snapshot", "Sem entrada correspondente"]));
  it("aponta preço à vista ausente", () =>
    expect(impedimentosCorretagem({ vencimento: "2027-01-01", preco: 10, corretora: 120, entrada: { data_operacao: "2026-11-01", preco_spot: null } }, "2026-11-27")).toEqual(["Sem preço à vista"]));
  it("contrato completo não tem impedimento", () =>
    expect(impedimentosCorretagem({ vencimento: "2027-01-01", preco: 10, corretora: 120, entrada: { data_operacao: "2026-11-01", preco_spot: 9 } }, "2026-11-27")).toEqual([]));
});
