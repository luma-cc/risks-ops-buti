import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { valorPerfil, variantePagina1, type LaminaMkt } from "@/lib/mkt";
import { colidemRotulos, posicaoRotuloBarra, rotulosConcentracao } from "@/lib/rotulos-concentracao";
import { alturasGraficosEmpilhados } from "@/lib/mkt-layout";

describe("altura útil dos gráficos empilhados", () => {
  it("distribui 38%, 30% e 32% quando os mínimos cabem", () => {
    expect(alturasGraficosEmpilhados(1000, [{ peso: .38, minimo: 150 }, { peso: .30, minimo: 150 }, { peso: .32, minimo: 50 }])).toEqual([380, 300, 320]);
  });
  it("Performance mantém ao menos 150px de desenho além de seus 64px de cabeçalho e notas", () => {
    expect(alturasGraficosEmpilhados(492, [{ peso: .38, minimo: 214 }, { peso: .30, minimo: 194 }, { peso: .32, minimo: 50 }])[0]).toBe(214);
  });
  it("Concentração mantém ao menos 150px de desenho além de seus 44px de cabeçalho", () => {
    expect(alturasGraficosEmpilhados(492, [{ peso: .38, minimo: 214 }, { peso: .30, minimo: 194 }, { peso: .32, minimo: 50 }])[1]).toBe(194);
  });
});

const dados = (slug: string): LaminaMkt => JSON.parse(readFileSync(`public/data/laminas/2026-10/${slug}.json`, "utf8"));
const perfil = (colunas: number, linhas: number, extras = 0): LaminaMkt => ({ fundo: { slug: "teste", aba: "Teste" }, perfil_risco_retorno: { colunas: Array.from({ length: colunas }, (_, i) => String(i)), linhas: Array.from({ length: linhas }, () => ({ rotulo: "linha" })), extras: Array.from({ length: extras }, () => ({ rotulo: "extra" })) } });

describe("seleção pura da página 1", () => {
  it("mais de duas colunas selecionam empilhada", () => {
    expect(variantePagina1(perfil(2, 13))).toBe("atual");
    expect(variantePagina1(perfil(3, 13))).toBe("empilhada");
  });
  it("14 linhas selecionam empilhada", () => {
    expect(variantePagina1(perfil(2, 14))).toBe("empilhada");
  });
  it("extras entram no total de 14 linhas", () => {
    expect(variantePagina1(perfil(2, 12, 1))).toBe("atual");
    expect(variantePagina1(perfil(2, 12, 2))).toBe("empilhada");
  });
  it("perfil ausente mantém atual", () => {
    expect(variantePagina1({ fundo: { slug: "teste", aba: "Teste" } })).toBe("atual");
  });
  it("Debêntures seleciona empilhada", () => expect(variantePagina1(dados("debentures-infra-rf"))).toBe("empilhada"));
  it("Top CP mantém atual", () => expect(variantePagina1(dados("top-cp-cic"))).toBe("atual"));
  it("Plus mantém atual", () => expect(variantePagina1(dados("plus-cp-rf"))).toBe("atual"));
});

describe("formato explícito dos extras", () => {
  it("Duration real é 4,68, não 468,47%", () => {
    const ln = dados("debentures-infra-rf").perfil_risco_retorno?.extras?.find((x) => x.id === "duration_anos_du");
    if (!ln) throw new Error("Duration ausente no JSON");
    expect(valorPerfil(ln, ln.fundo)).toBe("4,68");
    expect(valorPerfil(ln, ln.por_benchmark?.["IMA-B 5"])).toBe("2,22");
    expect(valorPerfil(ln, ln.por_benchmark?.["IDA-IPCA Infra"])).toBe("5,22");
    expect(valorPerfil(ln, ln.por_benchmark?.["CDI"])).toBe("—");
  });
  it("numero conserva duas casas e sinal", () => expect(valorPerfil({ rotulo: "Extra", formato: "numero" }, -4.68)).toBe("−4,68"));
  it("sem formato continua percentual", () => expect(valorPerfil({ rotulo: "Extra" }, 0.0468)).toBe("4,68%"));
  it("null permanece travessão", () => expect(valorPerfil({ rotulo: "Extra", formato: "numero" }, null)).toBe("—"));
  it("meses continuam inteiros", () => expect(valorPerfil({ id: "meses_acima", rotulo: "Meses" }, 107)).toBe("107"));
});

describe("rótulos de concentração", () => {
  const faixas = ["SOBERANO", "AAA", "AA", "A", "BBB", "<BBB", "Sem Rating"];
  const participacao = [0.073, 0.494, 0.345, 0.066, 0, 0, 0.023];
  const acumulada = [0.073, 0.567, 0.912, 0.978, 0.978, 0.978, 1.001];
  const barras = participacao.map((valor, i) => ({ valor, x: i * 40 + 5, y: 160 - valor * 130, height: valor * 130, width: 30 }));
  const pontos = acumulada.map((valor, i) => ({ valor, x: i * 40 + 20, y: 160 - valor * 130 }));
  const rotulos = rotulosConcentracao(barras, pontos);
  it("SOBERANO 7,3% é único e pertence ao acumulado", () => {
    expect(rotulos.filter((r) => r.indice === faixas.indexOf("SOBERANO"))).toMatchObject([{ tipo: "acumulado", texto: "7,3%" }]);
  });
  it("AAA 49,4% e AA 34,5% ficam dentro", () => {
    expect(rotulos.filter((r) => r.tipo === "barra-interna").map((r) => r.texto)).toEqual(["49,4%", "34,5%"]);
  });
  it("A 6,6% e Sem Rating 2,3% ficam acima", () => {
    expect(rotulos.filter((r) => r.tipo === "barra-externa").map((r) => r.texto)).toEqual(["6,6%", "2,3%"]);
  });
  it("BBB e <BBB não têm rótulo da barra", () => {
    expect(rotulos.filter((r) => [faixas.indexOf("BBB"), faixas.indexOf("<BBB")].includes(r.indice) && r.tipo !== "acumulado")).toEqual([]);
  });
  it("zero e null não geram rótulo", () => {
    expect(posicaoRotuloBarra(0, 0.978, 0)).toBe("oculto");
    expect(posicaoRotuloBarra(null, 0.978, 0)).toBe("oculto");
  });
  it("altura real determina se cabe dentro", () => {
    expect(posicaoRotuloBarra(0.066, 0.978, 8)).toBe("acima");
    expect(posicaoRotuloBarra(0.066, 0.978, 30)).toBe("dentro");
  });
  it("rótulo acumulado sobe quando colide", () => {
    const r = rotulosConcentracao([{ x: 5, y: 100, width: 30, height: 5, valor: 0.023 }], [{ x: 20, y: 100, valor: 0.03 }]);
    const barra = r.find((x) => x.tipo === "barra-externa");
    const ponto = r.find((x) => x.tipo === "acumulado");
    if (!barra || !ponto) throw new Error("Rótulos ausentes");
    expect(ponto.y).toBeLessThan(barra.y - 7);
    expect(colidemRotulos(barra, ponto, 7)).toBe(false);
  });
  it("valores reais não deixam rótulos sobrepostos", () => {
    for (let i = 0; i < rotulos.length; i++) for (let j = i + 1; j < rotulos.length; j++) {
      const a = rotulos[i], b = rotulos[j];
      if (!a || !b) throw new Error("Índice ausente");
      expect(colidemRotulos(a, b, 7)).toBe(false);
    }
  });
});