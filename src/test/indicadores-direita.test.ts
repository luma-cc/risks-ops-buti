import { describe, expect, it } from "vitest";
import { alturasFaixas, alturaCascataLimitada, TETO_LINHA_PERFIL_PX } from "@/lib/mkt-layout";

describe("duas faixas das lâminas de ações", () => {
  it("reserva 260px de desenho e deixa a sobra na faixa superior", () => expect(alturasFaixas(700, 330, 30)).toEqual({ superior: 398, desenho: 260 }));
  it("mantém o mínimo de desenho de 240px", () => expect(alturasFaixas(600, 330, 30).desenho).toBe(240));
  it("limita cascata a 30px por linha e cerca de 330px", () => { expect(alturaCascataLimitada(11)).toBe(330); expect(alturaCascataLimitada(12)).toBe(330); });
  it("demais lâminas com teto mantêm 1,25×", () => expect(TETO_LINHA_PERFIL_PX).toBeCloseTo(22.5));
});
