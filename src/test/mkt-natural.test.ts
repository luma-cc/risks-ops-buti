import { describe, expect, it } from "vitest";
import { amostrarIndices, formatoEixoPerformance, pctComposicao, tituloPerformance } from "@/lib/mkt";

describe("gráficos dos fundos exclusivos", () => {
  it("títulos por tipo", () => {
    expect(tituloPerformance("nivel")).toBe("PERFORMANCE");
    expect(tituloPerformance("cota_ajustada")).toBe("COTA AJUSTADA");
    expect(tituloPerformance("vol_ewma")).toBe("VOLATILIDADE (EWMA)");
  });
  it("eixos: nível 1 casa, cota 2 casas, vol em % com 1 casa", () => {
    expect(formatoEixoPerformance("nivel", 1.5)).toBe("1,5");
    expect(formatoEixoPerformance("cota_ajustada", 23.456)).toBe("23,46");
    expect(formatoEixoPerformance("vol_ewma", 0.082)).toBe("8,2%");
  });
  it("amostragem semanal mantém o último ponto (competência)", () => {
    const datas = Array.from({ length: 1000 }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10));
    const idx = amostrarIndices(datas);
    expect(idx.length).toBeLessThan(200);
    expect(idx[idx.length - 1]).toBe(999);
  });
  it("fatias minúsculas continuam visíveis na legenda", () => {
    expect(pctComposicao(0.0000193)).not.toBe("0,00%");
    expect(pctComposicao(0.0000193)).toBe("0,0019%");
  });
});
