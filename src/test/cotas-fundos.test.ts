import { describe, expect, it } from "vitest";
import { filtrarFundosCotas, lerCadastroSupport } from "@/lib/cotas-fundos";
import type { FundoCotas } from "@/lib/cotas-importacao";

const cab = ["cod arquivo", "cod carteira", "CNPJ da classe", "Razão social | Fundo", "nome ext", "cod Quantum", "Classificação CVM", "excl.", "Benchmark", "feeder", "adm", "Cond"];
const linha = ["BUTIA_FUND_LB_FIA", "Long_Biased_FIA", "36436823000101", "Fundo Long Biased", "Long Biased", "LONG BIASED QUANTUM", "Ações", "Não", "IBOVESPA", "Sim", 0.0006, "Não é administrador"];
const grade = (cabecalhos: unknown[], valores: unknown[]) => [[], cabecalhos, valores];

describe("Cadastro único de fundos pela support", () => {
  it("lê cabeçalhos da linha 2 e mantém taxa adm separada; administrador ausente fica vazio", () => {
    const r = lerCadastroSupport(grade(cab, linha));
    expect(r.ignorados).toBe(0);
    expect(r.fundos[0]).toMatchObject({ cod_carteira: "Long_Biased_FIA", cod_quantum: "LONG BIASED QUANTUM", taxa_adm: 0.0006, administrador: "", cnpj_administrador: "", feeder: true, esperado_diario: true });
  });
  it("preenche administrador somente pelos cabeçalhos exatos, nunca por adm ou Cond", () => {
    const r = lerCadastroSupport(grade([...cab, "administrador", "cnpj administrador"], [...linha, "Administradora Exemplo", 7865739000105]));
    expect(r.fundos[0]).toMatchObject({ administrador: "Administradora Exemplo", cnpj_administrador: "07.865.739/0001-05", taxa_adm: 0.0006 });
  });
  it("encerra no fim do cadastro sem misturar outras tabelas da support", () => {
    const r = lerCadastroSupport([...grade(cab, linha), [], ["distribuidor", "code", "", "", "", "", "", "", "", "", "e-mail xml"]]);
    expect(r.fundos).toHaveLength(1);
  });
  it("preserva o ex-master FIAx no cadastro", () => {
    const r = lerCadastroSupport([...grade(cab, linha), [...linha.slice(0, 1), "Long_Biased_FIAx", ...linha.slice(2)]]);
    expect(r.fundos).toHaveLength(2);
    expect(r.ignorados).toBe(0);
  });
  it("filtro padrão mostra ativos e visão MFO deriva de excl.; inativos ficam disponíveis", () => {
    const base = lerCadastroSupport(grade(cab, linha)).fundos[0]!;
    const fundos: FundoCotas[] = [
      { ...base, id: "1", atualizado_em: "2026-12-01T00:00:00Z" },
      { ...base, id: "2", cod_carteira: "Multicap_CIC", cod_arquivo: "", esperado_diario: false, atualizado_em: "2026-12-01T00:00:00Z" },
      { ...base, id: "3", cod_carteira: "Alpha_8_FIA", excl: true, visao_butia: "MFO", atualizado_em: "2026-12-01T00:00:00Z" },
    ];
    expect(filtrarFundosCotas(fundos, { busca: "", visao: "Todas", administrador: "Todos", status: "ativos" }).map((f) => f.cod_carteira)).toEqual(["Long_Biased_FIA", "Alpha_8_FIA"]);
    expect(filtrarFundosCotas(fundos, { busca: "", visao: "MFO", administrador: "Todos", status: "todos" }).map((f) => f.cod_carteira)).toEqual(["Alpha_8_FIA"]);
    expect(filtrarFundosCotas(fundos, { busca: "", visao: "Todas", administrador: "Todos", status: "inativos" }).map((f) => f.cod_carteira)).toEqual(["Multicap_CIC"]);
  });
});

import { cnpjAdministrador } from "@/lib/cotas-fundos";
describe("cnpj administrador", () => {
  it("mantém pontuação e zeros à esquerda", () => {
    expect(cnpjAdministrador("00.066.670/0001-00")).toBe("00.066.670/0001-00");
    expect(cnpjAdministrador(66670000100)).toBe("00.066.670/0001-00");
  });
});

describe("Support nova — encerramento e Multicap", () => {
  it("Multicap FIA é master mesmo com feeder marcado; CIC é feeder", () => {
    const headers = [...cab, "single", "encerramento"];
    const master = [...linha, "Não", "02/03/2026"];
    master[1] = "Multicap_FIA";
    const feeder = [...master]; feeder[1] = "Multicap_CIC"; feeder[9] = "";
    const r = lerCadastroSupport([[], headers, master, feeder]);
    expect(r.fundos[0]).toMatchObject({ feeder: false, single: false, excl: false, encerramento: "2026-03-02", esperado_diario: false });
    expect(r.fundos[1]).toMatchObject({ feeder: true, encerramento: "2026-03-02", esperado_diario: false });
  });
  it("encerramento preenchido exclui dos ativos mesmo com código de arquivo", () => {
    const base = lerCadastroSupport(grade(cab, linha)).fundos[0]!;
    const aberto: FundoCotas = { ...base, id: "1", atualizado_em: "2026-12-24T00:00:00Z" };
    const fechado: FundoCotas = { ...aberto, id: "2", encerramento: "2026-03-02" };
    const filtros = { busca: "", visao: "Todas", administrador: "Todos" };
    expect(filtrarFundosCotas([aberto, fechado], { ...filtros, status: "ativos" })).toEqual([aberto]);
    expect(filtrarFundosCotas([aberto, fechado], { ...filtros, status: "encerrados" })).toEqual([fechado]);
    expect(filtrarFundosCotas([aberto, fechado], { ...filtros, status: "todos" })).toHaveLength(2);
  });
});

import { statusFundo } from "@/lib/cotas-importacao";
describe("Cotas de fundos encerrados", () => {
  it("não gera pendência após o encerramento e preserva a consulta histórica", () => {
    const fundo = { esperado_diario: false, encerramento: "2026-03-02" };
    expect(statusFundo(fundo, "2026-03-03")).toBe("Encerrado");
    expect(statusFundo(fundo, "2026-03-02", { alertas: [] })).toBe("Recebido");
  });
});
