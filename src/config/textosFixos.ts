// Textos fixos das lâminas (editáveis aqui). O aviso legal ignora `avisos[]` do JSON.
const AVISO_BASE =
  "Rentabilidade obtida no passado não representa garantia de resultados futuros. O investimento em Fundo não é garantido pelo Fundo Garantidor de Crédito - FGC. Leia a lâmina de informações essenciais, se houver, e o regulamento antes de investir.";
const FRASE_IMPOSTOS = "A rentabilidade divulgada não é líquida de impostos.";
const AVISO_FIM = "Para maiores informações, favor acessar o site www.butiainvestimentos.com.br.";

export const AVISO_LEGAL_PADRAO = `${AVISO_BASE} ${FRASE_IMPOSTOS} ${AVISO_FIM}`;
export const AVISO_LEGAL_SEM_IMPOSTOS = `${AVISO_BASE} ${AVISO_FIM}`;
/** Fundos cujo aviso omite a frase sobre impostos. */
const SEM_FRASE_IMPOSTOS = ["debentures-infra-rf", "excellence-cic", "excellence-prev-fim", "excellence-prev-cic", "fundamental-cic", "long-biased-fia", "alpha-8-fia", "campeche-fia", "mamc-fia", "vila-fim-cp", "jabuticaba-fim"];

export function avisoLegal(slug: string) {
  return SEM_FRASE_IMPOSTOS.includes(slug) ? AVISO_LEGAL_SEM_IMPOSTOS : AVISO_LEGAL_PADRAO;
}

export const CONTATOS = [
  { rotulo: "TELEFONE", valor: "(31) 2115-5454" },
  { rotulo: "SITE", valor: "butiainvestimentos.com.br" },
  { rotulo: "E-MAIL", valor: "atendimento@butiainvestimentos.com.br" },
  { rotulo: "INSTAGRAM", valor: "butiainvest" },
];

/** Nome curto do cabeçalho (leve + negrito). Fundos sem entrada usam o nome da aba. */
export const NOMES_CURTOS: Record<string, [string, string]> = {
  "top-cp-cic": ["Butiá Top CP", "FIF CIC Renda Fixa"],
};

/** Fundos que já usam o novo modelo do marketing. */
export const FUNDOS_MODELO_MKT = ["top-cp-cic", "plus-cp-rf", "top-prev-fife", "top-prev-icatu", "debentures-infra-rf", "excellence-cic", "excellence-prev-fim", "excellence-prev-cic", "fundamental-cic", "long-biased-fia", "alpha-8-fia", "campeche-fia", "mamc-fia", "vila-fim-cp", "jabuticaba-fim"];
