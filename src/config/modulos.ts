import type { LucideIcon } from "lucide-react";
import { FileText } from "lucide-react";
import type { Manifest } from "@/lib/laminas";
import { fundosDoManifest } from "@/lib/laminas";
import { gruposDoManifest } from "@/lib/grupos";

export interface Subitem { id: string; titulo: string; to: string; params?: Record<string, string> }
export interface Modulo {
  id: string;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  /** Path prefix that marks this module as active. */
  prefixo: string;
  /** Entry link (used by the welcome card). */
  to: string;
  params?: Record<string, string>;
  /** Optional sub-items computed from data (e.g. manifest). */
  subitens?: (ctx: { manifest: Manifest; comp: string }) => Subitem[];
}

// Add a new module = add an item here.
export const MODULOS: Modulo[] = [
  {
    id: "laminas",
    titulo: "Lâminas",
    descricao: "Relatórios mensais de desempenho dos fundos.",
    icone: FileText,
    prefixo: "/laminas",
    to: "/laminas/$grupo",
    params: { grupo: "todas" },
    subitens: ({ manifest, comp }) =>
      gruposDoManifest(fundosDoManifest(manifest, comp)).map((g) => ({
        id: g.slug,
        titulo: g.titulo,
        to: "/laminas/$grupo",
        params: { grupo: g.slug },
      })),
  },
];
