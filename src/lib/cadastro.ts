import type { FundoSupport } from "./cotas-fundos";

/** One registry contract, independent of where future editable data is stored. */
export interface RegistroCadastro extends FundoSupport {
  id: string;
  atualizado_em: string;
  estrutura: string;
  conta_btg: string;
  inception: string | null;
  classificacao_anbima: string;
}
export interface SupportCadastro { arquivo: string; fundos: Omit<RegistroCadastro, "id" | "atualizado_em">[] }
export const ativoCadastro = (f: { encerramento: string | null }) => !f.encerramento;
export const opcoesFundosCadastro = <T extends { encerramento: string | null }>(fundos: readonly T[], incluirEncerrados: boolean) => fundos.filter((f) => incluirEncerrados || ativoCadastro(f));
export function normalizarCnpj(valor: unknown): string {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  return digitos ? digitos.padStart(14, "0") : "";
}
export function exibirCnpj(valor: unknown): string {
  const d = normalizarCnpj(valor);
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : d;
}
export interface AvisoCadastro { fundo: string; mensagem: string; informativo: boolean }
export function validarCadastro(fundos: readonly RegistroCadastro[]): AvisoCadastro[] {
  const avisos: AvisoCadastro[] = [];
  const contar = (valores: string[]) => valores.reduce((m, v) => { if (v) m.set(v, (m.get(v) ?? 0) + 1); return m; }, new Map<string, number>());
  const codigos = contar(fundos.map((f) => f.cod_carteira)), cnpjs = contar(fundos.map((f) => normalizarCnpj(f.cnpj)));
  for (const f of fundos) {
    const add = (mensagem: string, informativo = false) => avisos.push({ fundo: f.cod_carteira, mensagem, informativo });
    if (!f.cod_arquivo) add("Sem cod arquivo");
    if (!f.conta_btg) add("Sem Conta BTG");
    if (!normalizarCnpj(f.cnpj)) add("Sem CNPJ da classe");
    else if (normalizarCnpj(f.cnpj).length !== 14) add("CNPJ da classe fora do padrão de 14 dígitos");
    if ((codigos.get(f.cod_carteira) ?? 0) > 1) add("cod carteira duplicado");
    if ((cnpjs.get(normalizarCnpj(f.cnpj)) ?? 0) > 1) add("CNPJ da classe duplicado");
    if (!f.classificacao_cvm) add(ativoCadastro(f) ? "Ativo sem Classificação CVM" : "Encerrado sem Classificação CVM");
    if (f.feeder && f.encerramento) add("Feeder encerrado — informação válida", true);
    if (f.excl && f.visao_butia !== "MFO") add("Exclusivo sem classificação MFO");
  }
  return avisos;
}
export interface DiferencaCadastro { codigo: string; campos: { campo: string; antes: string; depois: string }[] }
export function diffCadastro(atuais: readonly RegistroCadastro[], novos: SupportCadastro["fundos"]) {
  const mapa = new Map(atuais.map((f) => [f.cod_carteira, f]));
  const alterados: DiferencaCadastro[] = [];
  for (const novo of novos) {
    const atual = mapa.get(novo.cod_carteira);
    if (!atual) continue;
    const campos = (Object.keys(novo) as (keyof typeof novo)[]).filter((k) => novo[k] !== atual[k]).map((k) => ({ campo: k, antes: String(atual[k] ?? "—"), depois: String(novo[k] ?? "—") }));
    if (campos.length) alterados.push({ codigo: novo.cod_carteira, campos });
  }
  const codigos = new Set(novos.map((f) => f.cod_carteira));
  return { novos: novos.filter((f) => !mapa.has(f.cod_carteira)), alterados, removidos: atuais.filter((f) => !codigos.has(f.cod_carteira)), preservados: atuais.filter((f) => !codigos.has(f.cod_carteira) && !!f.encerramento) };
}
