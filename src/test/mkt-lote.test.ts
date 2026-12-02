import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FUNDOS_MODELO_MKT, avisoLegal } from "@/config/textosFixos";
import { blocosMarketing, pct, separarTextos, type LaminaMkt } from "@/lib/mkt";
import { nomePdf } from "@/lib/pdf/nomes";

const dados = (slug: string): LaminaMkt => JSON.parse(readFileSync(`public/data/laminas/2026-10/${slug}.json`, "utf8"));

describe("lote marketing aprovado", () => {
  it("habilita Top CP, os quatro aprovados e os três Excellence", () => {
    expect(FUNDOS_MODELO_MKT).toEqual(["top-cp-cic", "plus-cp-rf", "top-prev-fife", "top-prev-icatu", "debentures-infra-rf", "excellence-cic", "excellence-prev-fim", "excellence-prev-cic", "fundamental-cic", "long-biased-fia", "alpha-8-fia", "campeche-fia", "mamc-fia", "vila-fim-cp", "jabuticaba-fim"]);
  });
  it("Debêntures mantém as quatro colunas do perfil na ordem do JSON", () => {
    expect(dados("debentures-infra-rf").perfil_risco_retorno?.colunas).toEqual(["Fundo", "IMA-B 5", "IDA-IPCA Infra", "CDI"]);
  });
  it("Debêntures tem exatamente Fundo, CDI e IPCA na performance", () => {
    expect(dados("debentures-infra-rf").grafico_performance?.series.map((s) => s.nome)).toEqual(["Fundo", "CDI", "IPCA"]);
  });
  it("blocos ausentes não ficam habilitados", () => {
    expect(blocosMarketing({ fundo: { slug: "top-prev-fife", aba: "TOP PREV FIFE" } })).toEqual({ rentabilidades: false, performance: false, perfil: false, concentracao: false, composicao: false, risco: false, morningstar: false, cascataMensal: false, cascata12m: false, indicadoresEstruturais: false });
  });
  it("arrays vazios não habilitam gráficos nem rentabilidades", () => {
    const l: LaminaMkt = { fundo: { slug: "plus-cp-rf", aba: "PLUS CP RF" }, rentabilidade_anual: { anos: [], linhas: [] }, grafico_performance: { tipo: "acumulado", datas: [], series: [] }, composicao: { itens: [] }, concentracao_faixa_risco: { faixas: [], participacao: [], participacao_acumulada: [] } };
    expect(blocosMarketing(l)).toMatchObject({ rentabilidades: false, performance: false, composicao: false, concentracao: false });
  });
  it("FIFE sem nível e sem estrelas não recebe classificações", () => {
    expect(blocosMarketing({ ...dados("top-prev-fife"), fundo: { ...dados("top-prev-fife").fundo, nivel_risco_1_a_5: null, morningstar_estrelas: null } })).toMatchObject({ risco: false, morningstar: false });
  });
  it("Plus preserva o I.R. na seção própria presente no JSON atual", () => {
    const l = dados("plus-cp-rf");
    const r = separarTextos(l.secoes_texto, l.destaque);
    expect(r.secoes.find((s) => s.titulo === "I.R.")?.irAqui).toBe(true);
    expect(r.ir?.antes.join("\n")).toContain("O Imposto de Renda incidirá semestralmente");
    expect(r.alerta).toBe(l.destaque);
  });
  it("I.R. já separado conserva sua seção e a tabela regressiva", () => {
    const r = separarTextos([{ lado: "direita", titulo: "I.R.", texto: "I- 22,5% até 180 dias;\nIV- 15% acima de 720 dias." }], "Alerta separado");
    expect(r.secoes[0]?.irAqui).toBe(true);
    expect(r.ir?.tabela.map((x) => x.pct)).toEqual(["22,5%", "15%"]);
    expect(r.alerta).toBe("Alerta separado");
  });
  it("valores null permanecem travessão", () => {
    expect(pct(null)).toBe("—");
  });
  it("aviso de Debêntures omite a frase de impostos", () => {
    expect(avisoLegal("debentures-infra-rf")).not.toContain("A rentabilidade divulgada não é líquida de impostos.");
    expect(avisoLegal("plus-cp-rf")).toContain("A rentabilidade divulgada não é líquida de impostos.");
  });
  it("nome de PDF conserva nome_interno com espaços", () => {
    expect(nomePdf({ slug: "top-prev-icatu", nome_interno: "TOP_PREV_ICATU", nome_oficial: null }, "2026-10")).toBe("Lâmina - Butiá TOP PREV ICATU_2026-10.pdf");
  });
});