import { describe, expect, it } from "vitest";
import { tituloComposicao, type LaminaMkt } from "@/lib/mkt";

const base = (extra: Partial<LaminaMkt>) => ({ composicao: { itens: [] }, ...extra }) as unknown as LaminaMkt;

describe("tituloComposicao", () => {
  it("usa composicao.titulo quando existe", () => {
    expect(tituloComposicao(base({ composicao: { itens: [], titulo: "Exposição por classe" }, graficos: [{ papel: "composicao", titulo_na_aba: "Exposição por setor" }] }))).toBe("EXPOSIÇÃO POR CLASSE");
  });
  it("sem campo novo, usa titulo_na_aba de graficos", () => {
    expect(tituloComposicao(base({ graficos: [{ papel: "composicao", titulo_na_aba: "Exposição\u200b por classe" }] }))).toBe("EXPOSIÇÃO POR CLASSE");
  });
  it("sem nenhum dos dois (graficos vazio), usa o padrão", () => {
    expect(tituloComposicao(base({ graficos: [] }))).toBe("EXPOSIÇÃO POR SETOR");
  });
});
