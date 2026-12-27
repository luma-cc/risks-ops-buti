import support from "./cadastro-support.json";
import type { RegistroCadastro, SupportCadastro } from "./cadastro";
import type { FundoCotas } from "./cotas-importacao";
export function lerSupportCadastro(): SupportCadastro { return support; }
export function completarCadastro(fundos: FundoCotas[]): RegistroCadastro[] {
  const fonte = new Map(support.fundos.map((f) => [f.cod_carteira, f]));
  return fundos.map((f) => {
    const extra = fonte.get(f.cod_carteira);
    return { ...f, estrutura: extra?.estrutura ?? "", conta_btg: extra?.conta_btg ?? "", inception: extra?.inception ?? null, classificacao_anbima: extra?.classificacao_anbima ?? "" };
  });
}
