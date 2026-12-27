// Single source of the Ops URL prefix. Route files live in src/routes/ops/ — when changing
// PREFIXO_OPS, rename that one folder to match (a test checks they agree).
export const PREFIXO_OPS = "/ops" as const;
export const ROTA_LAMINAS = `${PREFIXO_OPS}/laminas` as const;
export const ROTA_VISAO = `${PREFIXO_OPS}/laminas/$visao` as const;
export const ROTA_LAMINA = `${PREFIXO_OPS}/laminas/$visao/$slug` as const;
export const VISAO_PADRAO = "butia";

export const rotaVisao = (visao: string, mes?: string) => ({ to: ROTA_VISAO, params: { visao }, search: { mes } });
export const rotaLamina = (visao: string, slug: string, mes?: string) => ({ to: ROTA_LAMINA, params: { visao, slug }, search: { mes } });
export const ROTA_ATRIBUICAO = `${PREFIXO_OPS}/atribuicao-performance` as const;
export const ROTA_TERMOS = `${PREFIXO_OPS}/termos` as const;
export const ROTA_TERMOS_EVENTOS = `${PREFIXO_OPS}/termos/eventos` as const;
export const ROTA_TERMOS_ENTRADAS = `${PREFIXO_OPS}/termos/entradas` as const;
export const ROTA_TERMOS_ALOCACAO = `${PREFIXO_OPS}/termos/alocacao` as const;
export const ROTA_TERMOS_GENIAL = `${PREFIXO_OPS}/termos/genial` as const;
export const ROTA_TERMOS_CONTRATOS_ADM = `${PREFIXO_OPS}/termos/contratos-adm` as const;
export const ROTA_TERMOS_DATAS = `${PREFIXO_OPS}/termos/datas-suspeitas` as const;
export const ROTA_TERMOS_ENVIO = `${PREFIXO_OPS}/termos/envio-genial` as const;
export const ROTA_TERMOS_CONFERENCIA = `${PREFIXO_OPS}/termos/conferencia-historico` as const;
export const ROTA_TERMOS_CORRETAGEM = `${PREFIXO_OPS}/termos/corretagem` as const;
export const ROTA_TERMOS_ESTOQUE = `${PREFIXO_OPS}/termos/estoque-entradas` as const;
export const ROTA_COTAS = `${PREFIXO_OPS}/cotas` as const;
export const ROTA_COTAS_USUARIOS = `${PREFIXO_OPS}/cotas/usuarios` as const;
export const ROTA_COTAS_FUNDOS = `${PREFIXO_OPS}/cotas/fundos` as const;
export const ROTA_COTAS_EXTRATO = `${PREFIXO_OPS}/cotas/extrato` as const;
export const ROTA_COTAS_HISTORICO = `${PREFIXO_OPS}/cotas/historico` as const;
export const ROTA_COTAS_MOVIMENTACOES = `${PREFIXO_OPS}/cotas/movimentacoes` as const;
export const ROTA_COTAS_DIAGNOSTICO = `${PREFIXO_OPS}/cotas/diagnostico` as const;
export const ROTA_COTAS_SENHA = `${PREFIXO_OPS}/cotas/redefinir-senha` as const;

export const ROTA_CADASTRO = `${PREFIXO_OPS}/cadastro` as const;
