import { describe, expect, it } from "vitest";
import { ativoCadastro, diffCadastro, exibirCnpj, normalizarCnpj, opcoesFundosCadastro, validarCadastro, type RegistroCadastro } from "@/lib/cadastro";
import { lerCadastroSupport } from "@/lib/cotas-fundos";
import support from "@/lib/cadastro-support.json";
const base: RegistroCadastro = { ...support.fundos[0]!, id: "teste", atualizado_em: "2026-12-27" };
describe("Cadastro", () => {
  it("status ativo depende somente do encerramento, mesmo sem código de arquivo", () => {
    const semArquivo = { ...base, cod_arquivo: "" };
    expect(ativoCadastro(semArquivo)).toBe(true);
    expect(ativoCadastro({ ...base, encerramento: "2026-03-02" })).toBe(false);
  });
  it("opções padrão só ativas; incluir encerrados não altera a lista original nem seus valores históricos", () => {
    const fundos = [base, { ...base, cod_carteira: "encerrado", encerramento: "2026-03-02" }];
    expect(opcoesFundosCadastro(fundos, false)).toEqual([base]);
    expect(opcoesFundosCadastro(fundos, true)).toEqual(fundos);
    expect(fundos).toHaveLength(2);
  });
  it("CNPJ aceita pontuação e recupera o zero inicial", () => {
    expect(normalizarCnpj("00.066.670/0001-00")).toBe("00066670000100");
    expect(exibirCnpj("0066670000100")).toBe("00.066.670/0001-00");
    expect(exibirCnpj(66670000100)).toBe("00.066.670/0001-00");
    expect(exibirCnpj("")).toBe("");
  });
  it("valida campos ausentes, duplicidades, classificação e feeder encerrado sem bloquear", () => {
    const f = { ...base, cod_arquivo: "", conta_btg: "", classificacao_cvm: "", excl: true, visao_butia: "", encerramento: "2026-03-02", feeder: true };
    const avisos = validarCadastro([f, { ...f, id: "outro" }]);
    expect(avisos.map(a => a.mensagem)).toEqual(expect.arrayContaining(["Sem cod arquivo", "Sem Conta BTG", "cod carteira duplicado", "CNPJ da classe duplicado", "Encerrado sem Classificação CVM", "Exclusivo sem classificação MFO"]));
    expect(avisos.find(a => a.mensagem.startsWith("Feeder encerrado"))?.informativo).toBe(true);
    expect(validarCadastro([{ ...base, cnpj: "", classificacao_cvm: "" }]).map(a => a.mensagem)).toEqual(expect.arrayContaining(["Sem CNPJ da classe", "Ativo sem Classificação CVM"]));
  });
  it("diff distingue novos, alterados e ausentes e mantém encerrados", () => {
    const encerrado = { ...base, id: "fechado", cod_carteira: "fechado", encerramento: "2026-03-02" };
    const novo = { ...base, cod_carteira: "novo" };
    const d = diffCadastro([base, encerrado], [{ ...base, benchmark: "novo índice" }, novo]);
    expect(d.novos.map(f => f.cod_carteira)).toEqual(["novo"]);
    expect(d.alterados[0]?.campos).toEqual([{ campo: "benchmark", antes: base.benchmark, depois: "novo índice" }]);
    expect(d.removidos).toEqual([encerrado]);
    expect(d.preservados).toEqual([encerrado]);
  });
  it("leitura de Cadastro permite classificação ausente para validação informativa", () => {
    const cab = ["cod arquivo", "cod carteira", "cnpj da classe", "razão social | fundo", "nome ext", "cod quantum", "classificação cvm", "excl.", "benchmark", "feeder", "adm"];
    const linhas = [[], cab, ["arquivo", "fundo", "123", "Fundo", "Fundo", "", "", "Não", "CDI", "Não", 0]];
    expect(lerCadastroSupport(linhas, { validarClassificacao: false }).fundos[0]?.classificacao_cvm).toBe("");
  });
  it("support vigente mantém Multicap FIA master, CIC feeder e todas as classificações", () => {
    expect(support.fundos.find(f => f.cod_carteira === "Multicap_FIA")).toMatchObject({ feeder: false, single: false, encerramento: "2026-03-02" });
    expect(support.fundos.find(f => f.cod_carteira === "Multicap_CIC")).toMatchObject({ feeder: true, encerramento: "2026-03-02" });
    expect(support.fundos.filter(f => !f.classificacao_cvm)).toEqual([]);
    expect(support.fundos).toHaveLength(25);
    expect(support.fundos.filter(f => f.encerramento)).toHaveLength(7);
    expect(support.fundos.find(f => f.cod_carteira === "Long_Biased_FIAx")).toMatchObject({ encerramento: "2026-10-29" });
    expect(support.fundos.find(f => f.cod_carteira === "VILA_II_FIM_CP")).toMatchObject({ encerramento: "2019-09-03" });
  });
});
