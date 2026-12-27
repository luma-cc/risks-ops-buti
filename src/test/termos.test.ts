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

import { ordenarStatus, seloOrigem, tabelaContratos, type Contrato } from "@/lib/termos";
describe("ordem_status", () => {
  const ordem = ["Novo", "Aberto", "Antecipado", "Vencido"];
  it("ordena opções pela lista e põe desconhecidos no fim", () => {
    expect(ordenarStatus(["Vencido", "Outro", "Aberto", "Novo"], ordem)).toEqual(["Novo", "Aberto", "Vencido", "Outro"]);
  });
  it("tabela: posição do status e data mais recente primeiro", () => {
    const e = (status: string, data_operacao: string) => ({ ativo: "X", fundo: "F", status, data_operacao }) as EntradaBase;
    const r = filtrarEntradas([e("Vencido", "2026-11-01"), e("Aberto", "2026-01-01"), e("Novo", "2026-02-01"), e("Aberto", "2026-05-01"), e("Zeta", "2026-12-01")], { ativo: "", fundos: [], status: [] }, ordem);
    expect(r.map((x) => `${x.status} ${x.data_operacao}`)).toEqual(["Novo 2026-02-01", "Aberto 2026-05-01", "Aberto 2026-01-01", "Vencido 2026-11-01", "Zeta 2026-12-01"]);
  });
});
describe("selos de origem", () => {
  it("entrada sem selo, anterior à base cinza, sem entrada Investigar", () => {
    expect(seloOrigem("entrada")).toBe("");
    expect(seloOrigem("anterior_a_base")).toBe("Anterior à base");
    expect(seloOrigem("sem_entrada")).toBe("Investigar");
  });
  it("Excel exporta o texto do selo na coluna Origem", () => {
    const c = (origem: string) => ({ origem, entrada: null, corretora: 1 }) as unknown as Contrato;
    const t = tabelaContratos([c("entrada"), c("anterior_a_base"), c("sem_entrada")]);
    const i = t.colunas.findIndex((x) => x.titulo === "Origem");
    expect(t.linhas.map((l) => l[i])).toEqual(["", "Anterior à base", "Investigar"]);
  });
});

import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { MENU_OPS, subitemAtivo } from "@/config/menuOps";
import { corretoraExibida, rotuloStatusPlural } from "@/lib/termos";
describe("termos: subpáginas, menu e rótulos", () => {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
  it.each([["/ops/termos", "/ops/termos/"], ["/ops/termos/eventos", "/ops/termos/eventos"], ["/ops/termos/entradas", "/ops/termos/entradas"], ["/ops/termos/alocacao", "/ops/termos/alocacao"], ["/ops/termos/conferencia-historico", "/ops/termos/conferencia-historico"], ["/ops/termos/corretagem", "/ops/termos/corretagem"], ["/ops/termos/estoque-entradas", "/ops/termos/estoque-entradas"]])("rota %s", (url, id) => {
    expect(router.matchRoutes(url).at(-1)?.routeId).toBe(id);
  });
  const subs = MENU_OPS.find((m) => m.id === "termos")?.subitens ?? [];
  it("item ativo do menu", () => {
    expect(subitemAtivo("/ops/termos", subs)).toBe("posicao");
    expect(subitemAtivo("/ops/termos/eventos", subs)).toBe("eventos");
    expect(subitemAtivo("/ops/termos/entradas/", subs)).toBe("entradas");
    expect(subitemAtivo("/ops/termos/alocacao", subs)).toBe("alocacao");
    expect(subitemAtivo("/ops/termos/genial", subs)).toBe("genial");
    expect(subitemAtivo("/ops/termos/conferencia-historico", subs)).toBe("conferencia-historico");
    expect(subitemAtivo("/ops/termos/corretagem", subs)).toBe("corretagem");
    expect(subitemAtivo("/ops/termos/estoque-entradas", subs)).toBe("estoque-entradas");
    expect(subitemAtivo("/ops/atribuicao-performance", subs)).toBeUndefined();
    expect(MENU_OPS.map((m) => m.id).slice(0, 3)).toEqual(["cadastro", "cotas", "termos"]);
  });
  it("rótulos no plural", () => {
    expect(["Novo", "Aberto", "Aberto (antecipação parcial)", "Antecipado", "Vencido"].map(rotuloStatusPlural))
      .toEqual(["Novos", "Abertos", "Abertos (antecipação parcial)", "Antecipados", "Vencidos"]);
    expect(rotuloStatusPlural("Outro")).toBe("Outro");
  });
  it("corretora com nome", () => {
    expect(corretoraExibida(120, "Genial")).toEqual({ texto: "Genial", dica: "120" });
    expect(corretoraExibida(186, "186")).toEqual({ texto: "186" });
  });
});
