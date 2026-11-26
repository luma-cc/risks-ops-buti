// Attribution page fund registry: JSON tag → display name and class, in display order.
export const CLASSES_PERFORMANCE = ["RF", "Ações", "MM", "MFO"] as const;
export type ClassePerformance = (typeof CLASSES_PERFORMANCE)[number];
/** Class → group id of the Lâminas "Visão Butiá" (categorias.json), whose `nome` is the displayed label. */
export const GRUPO_BUTIA: Record<ClassePerformance, string> = { RF: "renda-fixa", "Ações": "equities", MM: "multimercado", MFO: "mfo" };

export interface BlocoPerformance { tag: string; rotulo?: string }
export interface FundoPerformance { tag: string; nome: string; classe: ClassePerformance; blocos: BlocoPerformance[] }

export const FUNDOS_PERFORMANCE: FundoPerformance[] = [
  { tag: "PLUS_CP_RF", nome: "Plus CP", classe: "RF", blocos: [{ tag: "PLUS_CP_RF", rotulo: "Plus CP" }] },
  { tag: "TOP_CP_RF", nome: "Top CP", classe: "RF", blocos: [{ tag: "TOP_CP_RF", rotulo: "MASTER" }, { tag: "TOP_CP_CIC", rotulo: "CIC" }] },
  { tag: "TOP_PREV_FIFE", nome: "Top Prev", classe: "RF", blocos: [{ tag: "TOP_PREV_FIFE", rotulo: "MASTER" }, { tag: "TOP_PREV_ICATU", rotulo: "ICATU" }] },
  { tag: "Debentures_INFRA_RF", nome: "Debêntures INFRA", classe: "RF", blocos: [{ tag: "Debentures_INFRA_RF" }] },
  { tag: "Fundamental_FIA", nome: "Fundamental", classe: "Ações", blocos: [{ tag: "Fundamental_FIA", rotulo: "MASTER" }, { tag: "Fundamental_CIC", rotulo: "CIC" }] },
  { tag: "Long_Biased_FIAx", nome: "Long Biased", classe: "Ações", blocos: [{ tag: "Long_Biased_FIAx" }] },
  { tag: "Excellence_FIM", nome: "Excellence", classe: "MM", blocos: [{ tag: "Excellence_FIM", rotulo: "MASTER" }, { tag: "Excellence_CIC", rotulo: "CIC" }] },
  { tag: "Excellence_PREV_FIM", nome: "Excellence Prev", classe: "MM", blocos: [{ tag: "Excellence_PREV_FIM", rotulo: "MASTER" }, { tag: "Excellence_PREV_CIC", rotulo: "CIC" }] },
  { tag: "Vila_FIM_CP", nome: "Vila", classe: "MFO", blocos: [{ tag: "Vila_FIM_CP" }] },
  { tag: "Jabuticaba_FIM", nome: "Jabuticaba", classe: "MFO", blocos: [{ tag: "Jabuticaba_FIM" }] },
];
