import { describe, expect, it } from "vitest";
import { gruposDoManifest, ordenar, slugClasse } from "@/lib/grupos";
import type { ManifestFundo } from "@/lib/laminas";

const f = (slug: string, classe: string, extra: Partial<ManifestFundo> = {}): ManifestFundo => ({
  slug, classe, nome_oficial: null, mfo_exclusivo: false, benchmark: null, erros: 0, ...extra,
});

describe("grupos do manifest", () => {
  it("cria Todas + uma entrada por classe, sem MFO quando não há fundos exclusivos", () => {
    const g = gruposDoManifest([f("a", "Ações"), f("b", "Previdência"), f("c", "Ações")]);
    expect(g.map((x) => x.slug)).toEqual(["todas", "acoes", "previdencia"]);
  });
  it("mostra MFO / Exclusivos quando há fundo exclusivo", () => {
    const g = gruposDoManifest([f("a", "Ações", { mfo_exclusivo: true })]);
    expect(g.find((x) => x.slug === "mfo-exclusivos")?.fundos.map((x) => x.slug)).toEqual(["a"]);
  });
  it("ordena por ordem e mantém ordem do manifest sem ela", () => {
    expect(ordenar([f("a", "X"), f("b", "X", { ordem: 2 }), f("c", "X", { ordem: 1 })]).map((x) => x.slug)).toEqual(["c", "b", "a"]);
  });
  it("slug de classe sem acentos", () => {
    expect(slugClasse("Renda Fixa / Crédito")).toBe("renda-fixa-credito");
  });
});
