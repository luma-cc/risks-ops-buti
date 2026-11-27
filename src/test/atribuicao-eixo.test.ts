import { describe, expect, it } from "vitest";
import { escalaCascata } from "@/lib/atribuicao-eixo";

describe("escala percentual da cascata", () => {
  it("usa passos redondos de 0,25% para amplitude de 1,07% e inclui zero", () => {
    const e = escalaCascata([0, 0.0107]);
    expect(e.ticks).toContain(0);
    expect((e.ticks[1] ?? NaN) - (e.ticks[0] ?? NaN)).toBeCloseTo(0.0025);
    expect(e.domain[0]).toBeLessThan(0);
    expect(e.domain[1]).toBeGreaterThan(0.0107);
  });
  it("inclui valores negativos e usa passo de 2% para amplitude de 10%", () => {
    const e = escalaCascata([-0.02, 0.08]);
    expect(e.ticks).toContain(0);
    expect((e.ticks[1] ?? NaN) - (e.ticks[0] ?? NaN)).toBeCloseTo(0.02);
    expect(e.domain[0]).toBeLessThan(-0.02);
    expect(e.domain[1]).toBeGreaterThan(0.08);
  });
});