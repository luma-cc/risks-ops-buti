import type { LucideIcon } from "lucide-react";
import { BarChart3, FileText, CalendarClock, Coins, Database } from "lucide-react";
import { ROTA_ATRIBUICAO, ROTA_TERMOS, ROTA_TERMOS_EVENTOS, ROTA_TERMOS_ENTRADAS, ROTA_TERMOS_ALOCACAO, ROTA_TERMOS_GENIAL, ROTA_TERMOS_CONTRATOS_ADM, ROTA_TERMOS_DATAS, ROTA_TERMOS_ENVIO, ROTA_TERMOS_CONFERENCIA, ROTA_TERMOS_CORRETAGEM, ROTA_TERMOS_ESTOQUE, ROTA_LAMINAS, ROTA_VISAO, ROTA_COTAS, ROTA_COTAS_DIAGNOSTICO, ROTA_COTAS_USUARIOS, ROTA_CADASTRO, ROTA_COTAS_EXTRATO, ROTA_COTAS_HISTORICO, ROTA_COTAS_MOVIMENTACOES } from "./rotas";

export interface SubitemMenu { id: string; titulo: string; to: string; params?: Record<string, string> }
/** Concrete path of a subitem ($param segments replaced). */
export const caminhoSubitem = (s: SubitemMenu) => Object.entries(s.params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), s.to);
/** Active subitem: the longest path equal to, or a parent of, the current pathname. */
export function subitemAtivo(pathname: string, subs: SubitemMenu[]): string | undefined {
  const p = pathname.replace(/\/+$/, "") || "/";
  return subs.map((s) => ({ id: s.id, h: caminhoSubitem(s) }))
    .filter(({ h }) => p === h || p.startsWith(`${h}/`))
    .sort((a, b) => b.h.length - a.h.length)[0]?.id;
}
export interface ItemMenu {
  id: string;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  /** Path prefix that marks the item active. */
  prefixo: string;
  to: string;
  params?: Record<string, string>;
  subitens?: SubitemMenu[];
}

// Add an Ops module (e.g. "Termos") = add an item here.
export const MENU_OPS: ItemMenu[] = [
  { id: "cadastro", titulo: "Cadastro", descricao: "Cadastro vigente de fundos · somente leitura e validação.", icone: Database, prefixo: ROTA_CADASTRO, to: ROTA_CADASTRO },
  {
    id: "cotas",
    titulo: "Cotas",
    descricao: "Carteiras diárias dos fundos (acesso restrito).",
    icone: Coins,
    prefixo: ROTA_COTAS,
    to: ROTA_COTAS,
    subitens: [
      { id: "inicio", titulo: "Início", to: ROTA_COTAS },
      { id: "extrato", titulo: "Extrato", to: ROTA_COTAS_EXTRATO },
      { id: "historico", titulo: "Histórico", to: ROTA_COTAS_HISTORICO },
      { id: "movimentacoes", titulo: "Movimentações", to: ROTA_COTAS_MOVIMENTACOES },
      { id: "diagnostico", titulo: "Diagnóstico", to: ROTA_COTAS_DIAGNOSTICO },
      { id: "usuarios", titulo: "Usuários", to: ROTA_COTAS_USUARIOS },
    ],
  },
  {
    id: "termos",
    titulo: "Termos",
    descricao: "Contratos a termo em aberto por prazo, vencimento e fundo.",
    icone: CalendarClock,
    prefixo: ROTA_TERMOS,
    to: ROTA_TERMOS,
    subitens: [
      { id: "posicao", titulo: "Posição em aberto", to: ROTA_TERMOS },
      { id: "eventos", titulo: "Eventos", to: ROTA_TERMOS_EVENTOS },
      { id: "entradas", titulo: "Base de entradas", to: ROTA_TERMOS_ENTRADAS },
      { id: "alocacao", titulo: "Alocação", to: ROTA_TERMOS_ALOCACAO },
      { id: "genial", titulo: "Genial", to: ROTA_TERMOS_GENIAL },
      { id: "contratos-adm", titulo: "Contratos a termo (administrador)", to: ROTA_TERMOS_CONTRATOS_ADM },
      { id: "conferencia-historico", titulo: "Conferência do histórico", to: ROTA_TERMOS_CONFERENCIA },
      { id: "estoque-entradas", titulo: "Estoque x Entradas", to: ROTA_TERMOS_ESTOQUE },
      { id: "corretagem", titulo: "Corretagem e rebate", to: ROTA_TERMOS_CORRETAGEM },
      { id: "envio-genial", titulo: "Envio Genial", to: ROTA_TERMOS_ENVIO },
      { id: "datas-suspeitas", titulo: "Datas suspeitas", to: ROTA_TERMOS_DATAS },
    ],
  },
  {
    id: "atribuicao",
    titulo: "Atribuição de performance",
    descricao: "Contribuição de cada categoria para o retorno dos fundos.",
    icone: BarChart3,
    prefixo: ROTA_ATRIBUICAO,
    to: ROTA_ATRIBUICAO,
  },
  {
    id: "laminas",
    titulo: "Lâminas",
    descricao: "Relatórios mensais de desempenho dos fundos.",
    icone: FileText,
    prefixo: ROTA_LAMINAS,
    to: ROTA_VISAO,
    params: { visao: "butia" },
    subitens: [
      { id: "butia", titulo: "Visão Butiá", to: ROTA_VISAO, params: { visao: "butia" } },
      { id: "anbima", titulo: "Visão ANBIMA", to: ROTA_VISAO, params: { visao: "anbima" } },
    ],
  },
];
