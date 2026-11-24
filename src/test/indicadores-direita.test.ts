import { describe, expect, it } from "vitest";
import { MINIMO_INDICADORES_DIREITA_PX, TETO_LINHA_ACHATADA_MIN_PX, TETO_LINHA_ACHATADA_PX, TETO_LINHA_PERFIL_PX } from "@/lib/mkt-layout";

describe("perfil achatado das lâminas de ações", () => {
  it("teto de linha é 0,9× a linha natural do Top CP (18px)", () => expect(TETO_LINHA_ACHATADA_PX).toBeCloseTo(16.2));
  it("recuo para 0,8× quando falta altura", () => expect(TETO_LINHA_ACHATADA_MIN_PX).toBeCloseTo(14.4));
  it("gráfico de indicadores à direita tem mínimo de 260px", () => expect(MINIMO_INDICADORES_DIREITA_PX).toBe(260));
  it("demais lâminas com teto mantêm 1,25×", () => expect(TETO_LINHA_PERFIL_PX).toBeCloseTo(22.5));
});
