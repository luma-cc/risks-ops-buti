import { describe, expect, it } from "vitest";
import { categoriaEmUmaLinha } from "@/lib/mkt-cascata-rotulos";

describe("geometria de nomes das cascatas de lâmina", () => {
  const medir = (texto: string) => Array.from(texto).length * 6;
  it("preserva nomes que cabem em 24 caracteres sem quebra", () => {
    const nome = "abcdefghijklmnopqrstuvwx";
    expect(categoriaEmUmaLinha(nome, 144, medir)).toBe(nome);
  });
  it("limita nomes excedentes a uma linha com reticências", () => {
    const resultado = categoriaEmUmaLinha("abcdefghijklmnopqrstuvwxyz", 144, medir);
    expect(resultado).toBe("abcdefghijklmnopqrstuvw…");
    expect(medir(resultado)).toBeLessThanOrEqual(144);
  });
});