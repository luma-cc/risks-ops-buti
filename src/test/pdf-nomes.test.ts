import { describe, expect, it } from "vitest";
import { gerarEmSerie, nomePdf, nomeZip } from "@/lib/pdf/nomes";

describe("exportação PDF", () => {
  it("nomeia o PDF pelo nome interno do manifest, inclusive dentro do ZIP", () => expect(nomePdf({ slug: "top-prev-icatu", nome_interno: "TOP_PREV_ICATU", nome_oficial: "Outro nome" }, "2026-10")).toBe("Lamina_TOP PREV ICATU_2026-10.pdf"));
  it("usa nome derivado no PDF quando nome interno está vazio", () => expect(nomePdf({ slug: "x", nome_interno: " ", nome_oficial: "BUTIÁ PLUS FUNDO DE INVESTIMENTO" }, "2026-08")).toBe("Lamina_Butiá Plus_2026-08.pdf"));
  it("nomeia o ZIP", () => expect(nomeZip("butia", "2026-08")).toBe("Laminas_butia_2026-08.zip"));
  it("continua quando uma lâmina falha", async () => {
    const add: string[] = []; const prog: number[] = [];
    const r = await gerarEmSerie(["a", "b", "c"], (x) => x,
      async (x) => { if (x === "b") throw new Error("x"); return { arquivo: `${x}.pdf`, blob: new Blob() }; },
      (a) => add.push(a), (f) => prog.push(f));
    expect(add).toEqual(["a.pdf", "c.pdf"]);
    expect(r.falhas.map((f) => f.nome)).toEqual(["b"]);
    expect(prog).toEqual([1, 2, 3]);
  });
});
