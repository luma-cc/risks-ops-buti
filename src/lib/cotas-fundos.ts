import { ehLongBiasedExMaster, type FundoCotas } from "./cotas-importacao";

export type FundoSupport = Omit<FundoCotas, "id" | "atualizado_em">;
export type FiltroStatusFundo = "ativos" | "inativos" | "encerrados" | "todos";

export function situacaoFundo(f: Pick<FundoCotas, "cod_arquivo" | "encerramento">) {
  return f.encerramento ? "Encerrado" : f.cod_arquivo ? "Ativo" : "Inativo";
}

function valorCelula(valor: unknown): unknown {
  if (!valor || typeof valor !== "object") return valor;
  if ("result" in valor) return (valor as { result?: unknown }).result;
  if ("text" in valor) return (valor as { text?: unknown }).text;
  if ("richText" in valor && Array.isArray((valor as { richText?: unknown }).richText)) return (valor as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
  return valor;
}
const cabecalho = (valor: unknown) => String(valorCelula(valor) ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const texto = (valor: unknown) => String(valorCelula(valor) ?? "").trim();
const cnpj = (valor: unknown) => {
  const digitos = texto(valor).replace(/\D/g, "");
  return digitos ? digitos.padStart(14, "0") : "";
};
/** CNPJ do administrador é texto como está na support; número puro vira máscara 00.000.000/0000-00 com zeros à esquerda. */
export function cnpjAdministrador(valor: unknown): string {
  const bruto = valorCelula(valor);
  if (typeof bruto === "number") {
    const d = String(Math.round(bruto)).padStart(14, "0");
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  return texto(bruto);
}
/** "encerramento" only exists in newer supports: Date cell, ISO or dd/mm/aaaa; blank stays empty. */
export function dataEncerramento(valor: unknown): string | null {
  const bruto = valorCelula(valor);
  if (bruto instanceof Date) return Number.isNaN(bruto.getTime()) ? null : bruto.toISOString().slice(0, 10);
  const s = texto(bruto), br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}
function taxa(valor: unknown, linha: number): number | null {
  if (valor === null || valor === undefined || texto(valor) === "") return null;
  const bruto = valorCelula(valor), s = texto(bruto);
  const n = typeof bruto === "number" ? bruto : Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  if (!Number.isFinite(n)) throw new Error(`Taxa adm inválida na linha ${linha} da support.`);
  return n;
}

/** Lê o cadastro da support pelo cabeçalho da linha 2; administrador só usa os dois cabeçalhos exatos. */
export function lerCadastroSupport(linhas: readonly unknown[][]): { fundos: FundoSupport[]; ignorados: number } {
  const cabecalhos = (linhas[1] ?? []).map(cabecalho);
  const coluna = (nome: string) => cabecalhos.indexOf(nome);
  const obrigatorios = ["cod arquivo", "cod carteira", "cnpj da classe", "razão social | fundo", "nome ext", "cod quantum", "classificação cvm", "excl.", "benchmark", "feeder", "adm"];
  const faltantes = obrigatorios.filter((nome) => coluna(nome) < 0);
  if (faltantes.length) throw new Error(`Support sem cabeçalhos na linha 2: ${faltantes.join(", ")}.`);
  const cAdm = coluna("administrador"), cCnpjAdm = coluna("cnpj administrador");
  const cSingle = coluna("single"), cEncerramento = coluna("encerramento");
  const fundos: FundoSupport[] = [];
  let ignorados = 0;
  for (const [i, linha] of linhas.slice(2).entries()) {
    const get = (nome: string) => { const c = coluna(nome); return c >= 0 ? linha[c] : undefined; };
    const codCarteira = texto(get("cod carteira"));
    if (!codCarteira) { if (fundos.length) break; else continue; }
    if (ehLongBiasedExMaster(codCarteira)) { ignorados++; continue; }
    const codArquivo = texto(get("cod arquivo"));
    const classificacao = texto(get("classificação cvm"));
    if (!classificacao) throw new Error(`Classificação CVM ausente na linha ${i + 3} da support.`);
    const exclusivo = texto(get("excl.")).toLowerCase() === "sim";
    const encerramento = cEncerramento >= 0 ? dataEncerramento(linha[cEncerramento]) : null;
    // Approved registry exception: the Multicap master never enters Asset AuM.
    const multicapMaster = codCarteira === "Multicap_FIA";
    fundos.push({
      cod_carteira: codCarteira,
      cod_arquivo: codArquivo,
      cnpj: cnpj(get("cnpj da classe")),
      classificacao_cvm: classificacao,
      excl: exclusivo,
      visao_butia: exclusivo ? "MFO" : classificacao,
      esperado_diario: codArquivo !== "" && !encerramento,
      nome: texto(get("razão social | fundo")),
      apelido: texto(get("nome ext")),
      cod_quantum: texto(get("cod quantum")) || null,
      administrador: cAdm >= 0 ? texto(linha[cAdm]) : "",
      cnpj_administrador: cCnpjAdm >= 0 ? cnpjAdministrador(linha[cCnpjAdm]) : "",
      taxa_adm: taxa(get("adm"), i + 3),
      benchmark: texto(get("benchmark")),
      feeder: !multicapMaster && (codCarteira === "Multicap_CIC" || texto(get("feeder")).toLowerCase() === "sim"),
      single: !multicapMaster && cSingle >= 0 && texto(linha[cSingle]).toLowerCase() === "sim",
      encerramento,
    });
  }
  return { fundos, ignorados };
}

export const visaoDoFundo = (f: Pick<FundoCotas, "excl" | "classificacao_cvm">) => f.excl ? "MFO" : f.classificacao_cvm;
export function filtrarFundosCotas(fundos: readonly FundoCotas[], filtros: { busca: string; visao: string; administrador: string; status: FiltroStatusFundo }): FundoCotas[] {
  const busca = filtros.busca.trim().toLowerCase();
  return fundos.filter((f) => {
    if (ehLongBiasedExMaster(f.cod_carteira)) return false;
    if (filtros.status === "ativos" && situacaoFundo(f) !== "Ativo") return false;
    if (filtros.status === "inativos" && situacaoFundo(f) !== "Inativo") return false;
    if (filtros.status === "encerrados" && situacaoFundo(f) !== "Encerrado") return false;
    if (filtros.visao !== "Todas" && visaoDoFundo(f) !== filtros.visao) return false;
    if (filtros.administrador !== "Todos" && f.administrador !== filtros.administrador) return false;
    return !busca || `${f.nome} ${f.apelido} ${f.cod_carteira} ${f.cod_quantum ?? ""} ${f.cod_arquivo} ${f.cnpj}`.toLowerCase().includes(busca);
  });
}
