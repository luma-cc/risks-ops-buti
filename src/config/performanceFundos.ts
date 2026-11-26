// Attribution page fund registry: JSON tag → display name and class, in display order.
export const CLASSES_PERFORMANCE = ["RF", "Ações", "MM", "MFO"] as const;
export type ClassePerformance = (typeof CLASSES_PERFORMANCE)[number];
/** Class → group id of the Lâminas "Visão Butiá" (categorias.json), whose `nome` is the displayed label. */
export const GRUPO_BUTIA: Record<ClassePerformance, string> = { RF: "renda-fixa", "Ações": "equities", MM: "multimercado", MFO: "mfo" };

export interface FundoPerformance { tag: string; nome: string; classe: ClassePerformance }

export const FUNDOS_PERFORMANCE: FundoPerformance[] = [
  { tag: "PLUS_CP_RF", nome: "Plus CP", classe: "RF" },
  { tag: "TOP_CP_RF", nome: "Top CP", classe: "RF" },
  { tag: "TOP_PREV_FIFE", nome: "Top Prev FIFE", classe: "RF" },
  { tag: "Debentures_INFRA_RF", nome: "Debêntures INFRA", classe: "RF" },
  { tag: "Fundamental_FIA", nome: "Fundamental", classe: "Ações" },
  { tag: "Long_Biased_FIAx", nome: "Long Biased", classe: "Ações" },
  { tag: "Excellence_FIM", nome: "Excellence", classe: "MM" },
  { tag: "Excellence_PREV_FIM", nome: "Excellence Prev", classe: "MM" },
  { tag: "Vila_FIM_CP", nome: "Vila", classe: "MFO" },
  { tag: "Jabuticaba_FIM", nome: "Jabuticaba", classe: "MFO" },
];
