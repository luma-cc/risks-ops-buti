import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prepararCabecalho, conferirCabecalho } from "@/lib/cotas-importacao";
import { lerCabecalhoXml } from "@/lib/cotas";
// Actual headers from SharePoint on 26/11/2026. Positions were deliberately excluded.
describe("Cabeçalhos reais ANBIMA de 26/11/2026", () => {
  it("TOP_CP_RF fecha PL somente incluindo R$ 788.500 a resgatar no XML", () => {
    const bytes = new Uint8Array(readFileSync("src/test/fixtures/cotas/TOP_CP_RF_20261126_header.xml"));
    const cab = prepararCabecalho(bytes, { cnpj: "23225888000166" });
    expect(Number(cab.vlcotasresgatar)).toBe(788500);
    expect(Number(cab.patliq)).toBe(310497859.71);
    expect(conferirCabecalho(cab, "2026-11-26")).toEqual([]);
    expect(conferirCabecalho({ ...cab, vlcotasresgatar: "0" }, "2026-11-26").find((a) => a.codigo === "PL")?.diferenca).toBe("788500.00");
  });
  it("Alpha_8_FIA fecha PL sem emitir/resgatar e mantém os onze campos", () => {
    const bytes = new Uint8Array(readFileSync("src/test/fixtures/cotas/Alpha_8_FIA_20261126_header.xml"));
    const cab = prepararCabecalho(bytes, { cnpj: "38048663000159" });
    expect(Number(cab.vlcotasemitir)).toBe(0);
    expect(Number(cab.vlcotasresgatar)).toBe(0);
    expect(Number(cab.patliq)).toBe(5424758.34);
    expect(conferirCabecalho(cab, "2026-11-26")).toEqual([]);
    expect(Object.keys(lerCabecalhoXml(bytes))).toHaveLength(11);
  });
});

describe("Permissões de Cotas", () => {
  const sql = readFileSync("drizzle/migrations/0002_cotas_restringir_privilegios.sql", "utf8");
  it("retira consultas anônimas de fundos e histórico", () => {
    expect(sql).toContain("REVOKE ALL ON public.fundos FROM anon, authenticated;");
    expect(sql).toContain("REVOKE ALL ON public.cotas_versoes FROM anon, authenticated;");
    expect(sql).not.toMatch(/GRANT\s+SELECT[^;]+TO\s+anon/i);
  });
  it("concede edição somente à visão e recebimento esperado", () => {
    expect(sql).toContain("GRANT UPDATE (visao_butia,esperado_diario) ON public.fundos TO authenticated;");
    expect(sql).not.toMatch(/GRANT\s+UPDATE\s+ON\s+public\.fundos/i);
  });
  it("não concede alterações do histórico a usuários", () => {
    expect(sql).toContain("GRANT SELECT ON public.cotas_versoes TO authenticated;");
    expect(sql).not.toMatch(/GRANT\s+(?:ALL|UPDATE|DELETE|INSERT)[^;]+public\.cotas_versoes[^;]+authenticated/i);
  });
});
