import { rotulosConcentracao, type BarraRotulo, type PontoRotulo } from "@/lib/rotulos-concentracao";
import { useLayoutEffect, useRef } from "react";

interface ItemCalculado {
  props?: { data?: { x?: number; y?: number; width?: number; height?: number; value?: unknown }[]; points?: { x?: number; y?: number; value?: unknown }[] };
}
interface Props {
  formattedGraphicalItems?: ItemCalculado[];
  fonte?: number;
  corBarra?: string;
  corAcumulado?: string;
  corInterna?: string;
}

/** Recharts Customized supplies the final geometry again whenever a chart resizes. */
export function RotulosConcentracao({ formattedGraphicalItems = [], fonte = 7, corBarra = "var(--mkt-escuro)", corAcumulado = "var(--mkt-medio)", corInterna = "var(--mkt-branco)" }: Props) {
  const ref = useRef<SVGGElement>(null);
  // Standalone SVG rasterization loses inherited CSS variables; materialize themed fills.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const resolver = (cor: string) => {
      const nome = cor.match(/^var\((--[^)]+)\)$/)?.[1];
      return nome ? css.getPropertyValue(nome).trim() : cor;
    };
    for (const texto of el.querySelectorAll("text")) texto.setAttribute("fill", resolver(texto.dataset['tipo'] === "barra-interna" ? corInterna : texto.dataset['tipo'] === "barra-externa" ? corBarra : corAcumulado));
  });
  const barras: BarraRotulo[] = (formattedGraphicalItems.find((i) => i.props?.data)?.props?.data ?? []).map((b) => ({ x: b.x ?? 0, y: b.y ?? 0, width: b.width ?? 0, height: b.height ?? 0, valor: typeof b.value === "number" ? b.value : null }));
  const pontos: PontoRotulo[] = (formattedGraphicalItems.find((i) => i.props?.points)?.props?.points ?? []).map((p) => ({ x: p.x ?? NaN, y: p.y ?? NaN, valor: typeof p.value === "number" ? p.value : null }));
  return <g ref={ref} className="concentracao-rotulos" pointerEvents="none">
    {rotulosConcentracao(barras, pontos, fonte).map((r) => <text key={`${r.tipo}-${r.indice}`} data-tipo={r.tipo} data-indice={r.indice} x={r.x} y={r.y} fontSize={fonte} fill={r.tipo === "barra-interna" ? corInterna : r.tipo === "barra-externa" ? corBarra : corAcumulado} textAnchor="middle" dominantBaseline="central">{r.texto}</text>)}
  </g>;
}