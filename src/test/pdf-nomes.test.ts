import { describe, expect, it } from "vitest";
import { gerarEmSerie, nomePdf, nomeZip } from "@/lib/pdf/nomes";

describe("exportação PDF", () => {
  it("nomeia o PDF", () => expect(nomePdf("top-cp-cic", "2026-08")).toBe("Butia_top-cp-cic_2026-08.pdf"));
  it("nomeia o ZIP", () => expect(nomeZip("todas", "2026-08")).toBe("Butia_laminas_todas_2026-08.zip"));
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
