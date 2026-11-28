import { describe, expect, it } from "vitest";
import { ehCurto, fmtBRL, fmtData, fmtQtd } from "@/lib/termos";

describe("termos: formatação", () => {
  it("R$ com 2 casas e milhar", () => expect(fmtBRL(8679212.83)).toBe("R$ 8.679.212,83"));
  it("quantidade com milhar", () => expect(fmtQtd(88960)).toBe("88.960"));
  it("data sem fuso", () => expect(fmtData("2026-11-01")).toBe("01/11/2026"));
  it("nulos viram traço", () => { expect(fmtBRL(null)).toBe("—"); expect(fmtData("")).toBe("—"); });
});
describe("termos: duas cores", () => {
  it("até o limite é curto", () => { expect(ehCurto(60, 60)).toBe(true); expect(ehCurto(1, 60)).toBe(true); });
  it("acima do limite ou sem teto é longo", () => { expect(ehCurto(61, 60)).toBe(false); expect(ehCurto(null, 60)).toBe(false); });
});
