import { describe, expect, it } from "vitest";
import { montarAbasExcel, nomeArquivoExcel } from "@/lib/atribuicao-excel";
import { FUNDOS_PERFORMANCE } from "@/config/performanceFundos";
import { DESPESAS, DIFERENCA_CIC, TAXAS, type JanelasMes } from "@/lib/atribuicao";

const fundos = FUNDOS_PERFORMANCE.filter((f) => f.nome === "Top CP");
const dados: JanelasMes = { mes: "2026-10", fundos: {
  TOP_CP_RF: { mes: { retorno: 0.03, categorias: { A: 0.02, B: 0.01, Zero: 0, [DESPESAS]: 0, [TAXAS]: 0 }, benchmark: { nome: "Índice", retorno: 0.0104 } }, "12m": { retorno: 0.2, categorias: { Exclusiva12m: 0.2 }, completa: false, meses: 10, meses_esperados: 12 } },
  TOP_CP_CIC: { mes: { retorno: 0.029, categorias: { B: 0.02, A: 0.01, ExtraCIC: 0, [DIFERENCA_CIC]: -0.001 } } },
} };
describe("Excel de atribuição", () => {
  it("MASTER e CIC ficam na mesma aba, separados por linha em branco e títulos", () => {
    const abas = montarAbasExcel(fundos, dados, "Renda Fixa", "2026-10");
    expect(abas).toHaveLength(1);
    expect(abas[0]?.nome).toBe("Top CP");
    expect(abas[0]?.linhas.filter((l) => l.tipo === "bloco").map((l) => l.valores[0])).toEqual(["MASTER", "CIC"]);
    expect(abas[0]?.linhas.filter((l) => l.tipo === "vazia")).toHaveLength(1);
  });
  it("mantém todas as categorias e a ordem MASTER no feeder, incluindo zeros e linhas fixas", () => {
    const aba = montarAbasExcel(fundos, dados, "Renda Fixa", "2026-10")[0];
    expect(aba?.linhas.filter((l) => l.tipo === "categoria").map((l) => l.valores[0])).toEqual(["A", "B", "Exclusiva12m", "Zero", DESPESAS, TAXAS, "A", "B", "Exclusiva12m", "Zero", "ExtraCIC", DIFERENCA_CIC]);
    expect(aba?.linhas.find((l) => l.valores[0] === "Zero")?.valores[1]).toBe(0);
  });
  it("valores são frações numéricas; incompletas ficam vazias em categorias, Total e benchmark", () => {
    const aba = montarAbasExcel(fundos, dados, "Renda Fixa", "2026-10")[0];
    expect(aba?.linhas.find((l) => l.valores[0] === "A")?.valores).toEqual(["A", 0.02, null, null, null, null]);
    expect(aba?.linhas.find((l) => l.tipo === "benchmark")?.valores[1]).toBe(0.0104);
    expect(aba?.linhas.filter((l) => ["categoria", "total", "benchmark"].includes(l.tipo)).every((l) => l.valores[4] === null)).toBe(true);
    expect(aba?.linhas.find((l) => l.tipo === "nota")?.valores[0]).toBe("12m: histórico incompleto (10 de 12 meses)");
  });
  it("cabeçalho e nome do arquivo usam as cinco janelas e a classe selecionada sem acentos/espaços", () => {
    expect(montarAbasExcel(fundos, dados, "Renda Fixa", "2026-10")[0]?.linhas.find((l) => l.tipo === "cabecalho")?.valores).toEqual(["Categoria", "Mês", "Ano", "6m", "12m", "24m"]);
    expect(nomeArquivoExcel("Renda Fixa", "2026-10")).toBe("Atribuicao_Renda_Fixa_2026-10.xlsx");
    expect(nomeArquivoExcel("Ações", "2026-09")).toBe("Atribuicao_Acoes_2026-09.xlsx");
  });
});