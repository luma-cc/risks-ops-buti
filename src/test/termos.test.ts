import { describe, expect, it } from "vitest";
import { ehCurto, fmtBRL, fmtData, fmtQtd } from "@/lib/termos";

describe("termos: formatação", () => {
  it("R$ com 2 casas e milhar", () => expect(fmtBRL(8679212.83)).toBe("R$ 8.679.212,83"));
  it("quantidade com milhar", () => expect(fmtQtd(88960)).toBe("88.960"));
  it("data sem fuso", () => expect(fmtData("2026-11-01")).toBe("01/11/2026"));
  it("nulos viram traço", () => { expect(fmtBRL(null)).toBe("—"); expect(fmtData("")).toBe("—"); });
});
describe("termos: duas cores", () => {
  it("até o limite é curto", () => { expect(ehCurto(60, 60)).toBe(true); expect(ehCurto(1, 60)).toBe(true); });
  it("acima do limite ou sem teto é longo", () => { expect(ehCurto(61, 60)).toBe(false); expect(ehCurto(null, 60)).toBe(false); });
});
import { filtrarEntradas, filtrarEventos, nomeArquivoTermos, somarDias, STATUS_PADRAO, type EntradaBase, type Evento } from "@/lib/termos";
describe("termos: eventos e entradas", () => {
  it("30 dias sem fuso, virando o mês", () => expect(somarDias("2026-11-26", -30)).toBe("2026-10-27"));
  it("eventos por data decrescente e filtrados", () => {
    const e = (data: string, tipo: string) => ({ data, tipo, fundo: "F" }) as Evento;
    const r = filtrarEventos([e("2026-10-01", "Vencimento"), e("2026-11-20", "Vencimento"), e("2026-11-10", "Antecipação total")], { de: "2026-10-27", ate: "2026-11-26", tipos: ["Vencimento"], fundos: [] });
    expect(r.map((x) => x.data)).toEqual(["2026-11-20"]);
  });
  it("status padrão mostra só os abertos", () => {
    const n = (status: string) => ({ status, ativo: "X", fundo: "F", data_operacao: "2026-01-01" }) as EntradaBase;
    expect(filtrarEntradas([n("Aberto"), n("Vencido"), n("Aberto (antecipação parcial)")], { ativo: "", fundos: [], status: STATUS_PADRAO })).toHaveLength(2);
  });
  it("nome do arquivo", () => expect(nomeArquivoTermos("Eventos", "2026-11-26")).toBe("Termos_Eventos_2026-11-26.xlsx"));
});
