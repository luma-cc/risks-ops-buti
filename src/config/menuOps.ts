import type { LucideIcon } from "lucide-react";
import { BarChart3, FileText, CalendarClock } from "lucide-react";
import { ROTA_ATRIBUICAO, ROTA_TERMOS, ROTA_LAMINAS, ROTA_VISAO } from "./rotas";

export interface SubitemMenu { id: string; titulo: string; to: typeof ROTA_VISAO; params: { visao: string } }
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
  {
    id: "termos",
    titulo: "Termos",
    descricao: "Contratos a termo em aberto por prazo, vencimento e fundo.",
    icone: CalendarClock,
    prefixo: ROTA_TERMOS,
    to: ROTA_TERMOS,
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
