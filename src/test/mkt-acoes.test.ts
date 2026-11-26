import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FUNDOS_MODELO_MKT } from "@/config/textosFixos";
import { blocosMarketing, cascatasOmitidas, pctDireto, variantePagina1, type LaminaMkt } from "@/lib/mkt";

const ler = (s: string) => JSON.parse(readFileSync(`public/data/laminas/2026-10/${s}.json`, "utf8")) as LaminaMkt;

describe("lote 3 — fundos de ações", () => {
  it("inclui Fundamental e Long Biased no modelo novo", () => {
    expect(FUNDOS_MODELO_MKT).toContain("fundamental-cic");
    expect(FUNDOS_MODELO_MKT).toContain("long-biased-fia");
  });
  it("mostra valores já em percentual, sem multiplicar por 100", () => {
    expect(pctDireto(37.36)).toBe("37,36%");
    expect(pctDireto(null)).toBe("—");
  });
  it("o valor exibido é o do JSON (valor, nunca valor_bruto)", () => {
    const g = ler("fundamental-cic").indicadores_estruturais!.grupos.find((x) => x.id === "market_cap")!;
    const item = g.itens.find((i) => i.valor_bruto != null)!;
    expect(pctDireto(item.valor)).toBe(`${item.valor!.toFixed(2).replace(".", ",")}%`);
    expect(pctDireto(item.valor)).not.toBe(pctDireto(item.valor_bruto ?? null));
  });
  it("bloco ausente sem grupos", () => {
    const l = { ...ler("fundamental-cic"), indicadores_estruturais: { grupos: [] } };
    expect(blocosMarketing(l).indicadoresEstruturais).toBe(false);
    expect(blocosMarketing(ler("fundamental-cic")).indicadoresEstruturais).toBe(true);
  });
  it("cascata com aviso simulado é omitida e o Long Biased fica só com indicadores", () => {
    const real = ler("long-biased-fia");
    const l = { ...real, cascata: { mensal: { ...real.cascata!.mensal!, aviso: "Outros = +9,31 p.p." } } };
    expect(blocosMarketing(l).cascataMensal).toBe(false);
    expect(cascatasOmitidas(l)).toEqual(["mensal"]);
    expect(blocosMarketing(l).cascata12m).toBe(false);
    expect(variantePagina1(l)).toBe("empilhada");
  });
});
