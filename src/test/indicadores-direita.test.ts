import { describe, expect, it } from "vitest";
import { alturasFaixas, alturaCascataLimitada, TETO_LINHA_PERFIL_PX, DESENHO_INDICADORES_PISO_PX } from "@/lib/mkt-layout";

describe("duas faixas das lâminas de ações", () => {
  it("indicadores nunca passam de 230px e a faixa 1 fica no tamanho natural", () => expect(alturasFaixas(800, 330, 30)).toEqual({ superior: 330, desenho: 230 }));
  it("o que falta sai só dos indicadores, até o mínimo de 190px", () => { expect(alturasFaixas(570, 330, 30)).toEqual({ superior: 330, desenho: 198 }); expect(alturasFaixas(500, 330, 30).desenho).toBe(190); });
  it("limita cascata a 30px por linha e cerca de 330px", () => { expect(alturaCascataLimitada(11)).toBe(330); expect(alturaCascataLimitada(12)).toBe(330); });
  it("demais lâminas com teto mantêm 1,25×", () => expect(TETO_LINHA_PERFIL_PX).toBeCloseTo(22.5));
  it("aceita encolher os indicadores até 90px de desenho", () => expect(DESENHO_INDICADORES_PISO_PX).toBe(90));
});
