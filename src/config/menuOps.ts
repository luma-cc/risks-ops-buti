import type { LucideIcon } from "lucide-react";
import { FileText } from "lucide-react";
import { ROTA_LAMINAS, ROTA_VISAO } from "./rotas";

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
