import { describe, expect, it } from "vitest";
import { diferencasHist, faixaHist, lerCargaHist, mesclarXmlHist, montarHistExcel, ORDEM_HIST, type FundoHist, type LinhaHist } from "@/lib/cotas-historico";
import { agruparNaoImportados } from "@/lib/cotas-arquivos";
import { ignorarLongBiasedExMaster } from "@/lib/cotas-importacao";
import { MENU_OPS, subitemAtivo } from "@/config/menuOps";
import { ROTA_COTAS_HISTORICO } from "@/config/rotas";

const hist: LinhaHist = { data: "2026-11-26", cod_carteira: "PLUS_CP_RF", captacao: 500, resgate: 200, cota: 1, qtd_cotas: null, pl: 1000, origem: "carga Excel", xml_versao: null };
const fundo: FundoHist = { cod_carteira: "PLUS_CP_RF", cnpj: "40897658000162", visao_butia: "Renda fixa", ativo: true };
const csv = "\uFEFFdata;cod_carteira;captacao;resgate;pl;qtd_cotas;cota\n2021-04-01;PLUS_CP_RF;5000000;0;5000000;;1";
describe("Carga e atualização do Histórico", () => {
  it("aceita quantidade nula e mantém decimais da carga", () => {
    expect(lerCargaHist(csv)[0]).toEqual({ data: "2021-04-01", cod_carteira: "PLUS_CP_RF", captacao: "5000000", resgate: "0", pl: "5000000", qtd_cotas: null, cota: "1" });
  });
  it("deduplica a chave data + código", () => { expect(lerCargaHist(csv + "\n2021-04-01;PLUS_CP_RF;5000000;0;5000000;;1")).toHaveLength(1); });
  it("ignora FIAx em carga Excel/CSV futura sem redirecionar valores", () => { expect(lerCargaHist(csv + "\n2021-04-01;Long_Biased_FIAx;9;0;9;;1")).toHaveLength(1); expect(ignorarLongBiasedExMaster("Long_Biased_FIAx.xml")?.motivo).toContain("Long_Biased_FIA"); });
  it("não aceita duplicatas divergentes", () => { expect(() => lerCargaHist(csv + "\n2021-04-01;PLUS_CP_RF;5000001;0;5000000;;1")).toThrow("Duplicidade"); });
  it("XML substitui os três campos sem apagar captação/resgate", () => {
    expect(mesclarXmlHist(hist, { cota: 2, qtd_cotas: 600, pl: 1200, versao: 1 })).toEqual({ ...hist, cota: 2, qtd_cotas: 600, pl: 1200, origem: "XML", xml_versao: 1 });
  });
  it("a versão mais recente prevalece", () => {
    const atual = mesclarXmlHist(hist, { cota: 2, qtd_cotas: 600, pl: 1200, versao: 2 });
    expect(mesclarXmlHist(atual, { cota: 1, qtd_cotas: null, pl: 1000, versao: 1 })).toBe(atual);
  });
  it("índices permitem todos os valores nulos", () => {
    expect(lerCargaHist("data;cdi;ibovespa;ida_ipca_infra;ima_geral;ima_b_5;ipca\n2026-11-26;;;;;;", true)[0]).toEqual({ data: "2026-11-26", cdi: null, ibovespa: null, ida_ipca_infra: null, ima_geral: null, ima_b_5: null, ipca: null });
  });
});
describe("Conferência Excel × XML", () => {
  it("cota dentro da tolerância 0,0000001 não diverge", () => { expect(diferencasHist(hist, { ...hist, cota: 1.0000001 }).divergente).toBe(false); });
  it("cota acima da tolerância diverge", () => { expect(diferencasHist(hist, { ...hist, cota: 1.0000002 }).divergente).toBe(true); });
  it("PL dentro da tolerância R$ 0,01 não diverge", () => { expect(diferencasHist(hist, { ...hist, pl: 1000.01 }).divergente).toBe(false); });
  it("PL acima de R$ 0,01 diverge", () => { expect(diferencasHist(hist, { ...hist, pl: 1000.02 }).divergente).toBe(true); });
  it("quantidade original nula não inventa diferença", () => { expect(diferencasHist(hist, { ...hist, qtd_cotas: 500 })).toEqual({ cota: 0, pl: 0, qtd: null, divergente: false }); });
  it("quantidades presentes diferentes divergem", () => { expect(diferencasHist({ ...hist, qtd_cotas: 500 }, { ...hist, qtd_cotas: 501 })).toEqual({ cota: 0, pl: 0, qtd: 1, divergente: true }); });
});
describe("Layout hist e paginação", () => {
  it("linha 1 CNPJ, linha 2 fundo, linha 3 campos, posições desde I4", () => {
    const modelo = montarHistExcel([fundo], [hist], [{ data: hist.data, cdi: 100, ibovespa: 200, ida_ipca_infra: null, ima_geral: 300, ima_b_5: 400, ipca: 500 }]);
    expect(modelo.linhas[0]?.[8]).toBe("40897658000162");
    expect(modelo.linhas[1]?.[8]).toBe("PLUS_CP_RF");
    expect(modelo.linhas[2]?.slice(0, 13)).toEqual(["Date", "CDI", "Ibovespa", "IDA-IPCA Infra", "IMA Geral", "IMA-B 5", "IPCA", null, "Captação", "Resgate", "PL", "Qdd Cotas", "Cota"]);
    expect(modelo.linhas[3]?.slice(0, 13)).toEqual(["2026-11-26", 100, 200, null, 300, 400, 500, null, 500, 200, 1000, null, 1]);
  });
  it("a ordem dos 20 fundos não contém o ex-master", () => {
    expect(ORDEM_HIST).toEqual(["PLUS_CP_RF", "TOP_CP_RF", "TOP_CP_CIC", "TOP_PREV_FIFE", "TOP_PREV_ICATU", "Debentures_INFRA_RF", "Excellence_FIM", "Excellence_CIC", "Excellence_PREV_FIM", "Excellence_PREV_CIC", "Fundamental_FIA", "Fundamental_CIC", "Long_Biased_FIA", "Multicap_FIA", "Multicap_CIC", "Alpha_8_FIA", "Campeche_FIA", "Jabuticaba_FIM", "MAMC_FIA", "Vila_FIM_CP"]);
  });
  it("preserva CNPJ Vila com 14 dígitos e zero inicial", () => {
    const m = montarHistExcel([{ ...fundo, cod_carteira: "Vila_FIM_CP", cnpj: "07865739000105" }], [], []);
    expect(m.linhas[0]?.[103]).toBe("07865739000105");
    expect(m.cnpjsAusentes).not.toContain("Vila_FIM_CP");
  });
  it("fundos encerrados são exportados e CNPJ ausente fica em branco", () => {
    const m = montarHistExcel([], [{ ...hist, cod_carteira: "Multicap_FIA" }], []);
    expect(m.linhas[0]?.[73]).toBeNull();
    expect(m.linhas[3]?.slice(73, 78)).toEqual([500, 200, 1000, null, 1]);
    expect(m.cnpjsAusentes).toContain("Multicap_FIA");
  });
  it("inclui datas só de índices em ordem crescente", () => {
    const m = montarHistExcel([], [hist], [{ data: "2026-11-25", cdi: 100, ibovespa: null, ida_ipca_infra: null, ima_geral: null, ima_b_5: null, ipca: null }]);
    expect(m.linhas.slice(3).map((r) => r[0])).toEqual(["2026-11-25", "2026-11-26"]);
  });
  it("pagina 45 mil linhas sem perder a primeira ou a última", () => {
    expect(faixaHist(0)).toEqual({ inicio: 0, fim: 99 });
    expect(faixaHist(449)).toEqual({ inicio: 44900, fim: 44999 });
    expect(faixaHist(2, 500)).toEqual({ inicio: 1000, fim: 1499 });
    expect(() => faixaHist(-1)).toThrow();
  });
  it("Histórico usa seu próprio item ativo", () => {
    const subs = MENU_OPS.find((i) => i.id === "cotas")?.subitens ?? [];
    expect(ROTA_COTAS_HISTORICO).toBe("/ops/cotas/historico");
    expect(subitemAtivo(ROTA_COTAS_HISTORICO, subs)).toBe("historico");
  });
});
describe("Arquivos não importados", () => {
  it("agrupa carteiras PDF/XLSX, sem esconder erros que pedem atenção", () => {
    const motivo = "Formato de arquivo não utilizado pelo módulo Cotas.";
    const r = agruparNaoImportados([{ arquivo: "2711_Fundo.pdf", resultado: "Rejeitado", motivo }, { arquivo: "2711_Outro.PDF", resultado: "Rejeitado", motivo }, { arquivo: "2711_Fundo.xlsx", resultado: "Rejeitado", motivo }, { arquivo: "Fundox.xml", resultado: "Não cadastrado", motivo: "fundo não cadastrado" }, { arquivo: "2711_Erro.pdf", resultado: "Rejeitado", motivo: "Falha de rede" }, { arquivo: "PLUS_CP_RF.xml", resultado: "Igual" }]);
    expect(r.grupos).toEqual([{ tipo: "PDF", quantidade: 2 }, { tipo: "XLSX", quantidade: 1 }]);
    expect(r.atencao.map((a) => a.arquivo)).toEqual(["Fundox.xml", "2711_Erro.pdf"]);
  });
});