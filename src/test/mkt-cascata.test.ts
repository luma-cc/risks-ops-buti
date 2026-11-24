import { describe, expect, it } from "vitest";
import { CASCATA_OMITIR_SE_AVISO } from "@/config/cascata";
import { blocosMarketing, estadoCascata, pct, serieCascata, variantePagina1, type Cascata, type LaminaMkt } from "@/lib/mkt";

const janela = (extra: Partial<Cascata> = {}): Cascata => ({
  itens: [{ categoria: "Caixa", valor: 0.0116 }, { categoria: "Bolsa", valor: 0.0097 }, { categoria: "Outros", valor: 0.0001, ajuste: true }, { categoria: "Despesas ADM.", valor: -0.0037 }],
  total: 0.0177, benchmark: { nome: "CDI", valor: 0.0107 }, aviso: null, erro: null, ...extra,
});
const fundo = (cascata: NonNullable<LaminaMkt["cascata"]>): LaminaMkt => ({ fundo: { slug: "excellence-cic", aba: "Excellence" }, cascata });

describe("cascata de atribuição", () => {
  it("omite por padrão janelas com aviso", () => expect(CASCATA_OMITIR_SE_AVISO).toBe(true));
  it("janela com aviso é omitida e a outra continua", () => {
    const b = blocosMarketing(fundo({ mensal: janela(), "12m": janela({ aviso: "não fecha" }) }), true);
    expect([b.cascataMensal, b.cascata12m]).toEqual([true, false]);
  });
  it("janela com erro é omitida", () => expect(estadoCascata(janela({ erro: "falha" }), true)).toBe("omitida"));
  it("com a constante false a janela com aviso é desenhada, incluindo Outros", () => {
    expect(estadoCascata(janela({ aviso: "não fecha" }), false)).toBe("ok");
    expect(serieCascata(janela()).find((d) => d.categoria === "Outros")?.tipo).toBe("ajuste");
  });
  it("janela ausente ou vazia é bloco ausente, sem aviso", () => {
    expect(estadoCascata(undefined, true)).toBe("ausente");
    expect(estadoCascata(janela({ itens: [], aviso: "x" }), true)).toBe("ausente");
  });
  it("cada barra parte do acumulado anterior e o Total vai de zero ao total", () => {
    const s = serieCascata(janela());
    expect(s[1]?.inicio).toBeCloseTo(0.0116);
    expect(s[3]?.faixa[0]).toBeCloseTo(0.0177);
    expect(s[3]?.faixa[1]).toBeCloseTo(0.0214);
    expect(s.at(-1)).toMatchObject({ categoria: "Total", inicio: 0, fim: 0.0177, tipo: "total" });
  });
  it("valores em % com 2 casas e vírgula", () => expect(pct(-0.0037)).toBe("\u22120,37%"));
  it("fundos com cascata usam a coluna esquerda empilhada", () => expect(variantePagina1(fundo({ mensal: janela() }))).toBe("empilhada"));
});
