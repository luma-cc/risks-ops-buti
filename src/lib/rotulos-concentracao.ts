import { pct, type V } from "./mkt";

export interface BarraRotulo { x: number; y: number; width: number; height: number; valor: V }
export interface PontoRotulo { x: number; y: number; valor: V }
export interface RotuloConcentracao { x: number; y: number; texto: string; tipo: "barra-interna" | "barra-externa" | "acumulado"; indice: number }

/** Actual SVG geometry, not a percentage threshold: a short bar must fit text plus padding. */
export function posicaoRotuloBarra(valor: V, acumulado: V, altura: number, fonte = 7) {
  if (valor == null || valor <= 0 || (acumulado != null && Math.abs(valor - acumulado) < 1e-10)) return "oculto";
  return altura >= fonte + 8 ? "dentro" : "acima";
}

const larguraTexto = (texto: string, fonte: number) => texto.length * fonte * 0.65;
export function colidemRotulos(a: RotuloConcentracao, b: RotuloConcentracao, fonte: number) {
  return Math.abs(a.x - b.x) < (larguraTexto(a.texto, fonte) + larguraTexto(b.texto, fonte)) / 2 + 3 && Math.abs(a.y - b.y) < fonte + 4;
}

/** Place bars first; accumulated labels move upward until their full text boxes are free. */
export function rotulosConcentracao(barras: BarraRotulo[], pontos: PontoRotulo[], fonte = 7): RotuloConcentracao[] {
  const rotulos: RotuloConcentracao[] = [];
  barras.forEach((b, indice) => {
    const posicao = posicaoRotuloBarra(b.valor, pontos[indice]?.valor, Math.abs(b.height), fonte);
    if (posicao === "oculto") return;
    rotulos.push({ x: b.x + b.width / 2, y: posicao === "dentro" ? b.y + fonte / 2 + 4 : b.y - fonte / 2 - 4, texto: pct(b.valor, 1), tipo: posicao === "dentro" ? "barra-interna" : "barra-externa", indice });
  });
  pontos.forEach((p, indice) => {
    if (p.valor == null || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const r: RotuloConcentracao = { x: p.x, y: p.y - fonte / 2 - 5, texto: pct(p.valor, 1), tipo: "acumulado", indice };
    while (rotulos.some((anterior) => colidemRotulos(r, anterior, fonte))) r.y -= fonte + 4;
    rotulos.push(r);
  });
  return rotulos;
}