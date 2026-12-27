import { describe, expect, it } from "vitest";
import { gerarEmSerie, nomePdf, nomeZip } from "@/lib/pdf/nomes";

describe("exportação PDF", () => {
  it("nomeia o PDF pelo nome interno do manifest, inclusive dentro do ZIP", () => expect(nomePdf({ slug: "top-prev-icatu", nome_interno: "TOP_PREV_ICATU", nome_oficial: "Outro nome" }, "2026-10")).toBe("Lâmina - Butiá TOP PREV ICATU_2026-10.pdf"));
  it("usa nome derivado no PDF quando nome interno está vazio", () => expect(nomePdf({ slug: "x", nome_interno: " ", nome_oficial: "BUTIÁ PLUS FUNDO DE INVESTIMENTO" }, "2026-08")).toBe("Lâmina - Butiá Butiá Plus_2026-08.pdf"));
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

describe("nome do PDF por exclusividade", () => {
  it("não exclusivo leva Butiá", () => expect(nomePdf({ slug: "e", nome_interno: "Excellence_CIC", nome_oficial: null, mfo_exclusivo: false }, "2026-11")).toBe("Lâmina - Butiá Excellence CIC_2026-11.pdf"));
  it("exclusivo sem Butiá", () => expect(nomePdf({ slug: "c", nome_interno: "Campeche_FIA", nome_oficial: null, mfo_exclusivo: true }, "2026-11")).toBe("Lâmina - Campeche FIA_2026-11.pdf"));
  it.each(["/", "\\", ":", "*", "?", '"', "<", ">", "|"])("troca o caractere inválido %s por espaço", (caractere) => expect(nomePdf({ slug: "x", nome_interno: `A${caractere}B`, nome_oficial: null, mfo_exclusivo: true }, "2026-11")).toBe("Lâmina - A B_2026-11.pdf"));
  it("preserva acentos, espaços e o mês de referência", () => expect(nomePdf({ slug: "x", nome_interno: "Ações_Á  B", nome_oficial: null, mfo_exclusivo: false }, "2026-11")).toBe("Lâmina - Butiá Ações Á  B_2026-11.pdf"));
});
