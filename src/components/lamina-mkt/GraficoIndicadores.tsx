import { Bar, BarChart, CartesianGrid, Customized, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useLayoutEffect, useRef } from "react";
import { pctDireto, type IndicadoresEstruturais } from "@/lib/mkt";
import { CATEGORIAS_INDICADORES, serieIndicadores } from "@/lib/indicadores";

const CORES: Record<string, string> = {
  "TOP 5 ações": "var(--mkt-gelo)", "Novo Mercado": "var(--mkt-gelo)",
  "Demais ações": "var(--mkt-principal)", "Nível 1": "var(--mkt-principal)",
  "> 5 bi R$": "var(--mkt-principal)", "> 5 mi R$": "var(--mkt-principal)",
  "Caixa": "var(--mkt-medio)", "Nível 2": "var(--mkt-medio)",
  "< 5 bi R$": "var(--mkt-escuro)", "< 5 mi R$": "var(--mkt-escuro)", "Outros": "var(--mkt-linha)",
};
type Geometria = { x: number; y: number; width: number; height: number };
type PropsRotulos = { formattedGraphicalItems?: { props?: { data?: Geometria[]; dataKey?: string } }[] };

function linhasNome(nome: string): string[] {
  if (nome === "TOP 5 ações") return ["TOP 5", "ações"];
  if (nome === "Novo Mercado") return ["Novo", "Mercado"];
  if (nome === "Demais ações") return ["Demais", "ações"];
  if (nome.startsWith("Nível")) return ["Nível", nome.slice(6)];
  if (/^[<>]/.test(nome)) return [nome.slice(0, 3), nome.slice(4)];
  return [nome];
}

/** Single shared stack; category presence and per-group stack order come from literal JSON items. */
export default function GraficoIndicadores({ dados }: { dados: IndicadoresEstruturais }) {
  const caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const resolver = () => {
      const css = getComputedStyle(el);
      for (const node of el.querySelectorAll("[fill], [stroke]")) {
        for (const attr of ["fill", "stroke"]) {
          const token = node.getAttribute(attr)?.match(/^var\((--[^)]+)\)$/)?.[1];
          if (token) node.setAttribute(attr, css.getPropertyValue(token).trim());
        }
      }
    };
    resolver();
    const observer = new MutationObserver(resolver);
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["fill", "stroke"] });
    return () => observer.disconnect();
  }, []);
  const serie = serieIndicadores(dados);
  const rotulos = ({ formattedGraphicalItems = [] }: PropsRotulos) => {
    const textos: React.ReactNode[] = [];
    serie.forEach((grupo, coluna) => {
      let anterior = -Infinity;
      [...grupo.itens].reverse().forEach((item) => {
        if (item.valor == null || item.valor <= 0) return;
        const barra = formattedGraphicalItems[CATEGORIAS_INDICADORES.indexOf(item.categoria)]?.props?.data?.[coluna];
        if (!barra) return;
        const linhas = [...linhasNome(item.categoria), pctDireto(item.valor, 1)];
        const externo = item.valor < 12 || barra.height < linhas.length * 11 + 4;
        let y = barra.y + barra.height / 2 - (linhas.length - 1) * 5.5;
        if (externo) { y = Math.max(5, y, anterior + 13); anterior = y + (linhas.length - 1) * 11; }
        const claro = item.categoria === "TOP 5 ações" || item.categoria === "Novo Mercado" || item.categoria === "Outros";
        textos.push(<text key={`${grupo.id}-${item.categoria}`} x={externo ? barra.x + barra.width + 2 : barra.x + barra.width / 2} y={y} dominantBaseline="middle" textAnchor={externo ? "start" : "middle"} fontSize={10} fill={externo || claro ? "var(--mkt-escuro)" : "var(--mkt-branco)"}>
          {linhas.map((linha, i) => <tspan key={i} x={externo ? barra.x + barra.width + 2 : barra.x + barra.width / 2} dy={i ? 11 : 0} textLength={Math.min(linha.length * 5.2, externo ? 23 : barra.width - 2)} lengthAdjust="spacingAndGlyphs">{linha}</tspan>)}
        </text>);
      });
    });
    return <g className="mkt-indicadores-rotulos">{textos}</g>;
  };
  return <div className="mkt-grafico-indicadores" ref={caixa}><ResponsiveContainer width="100%" height="100%">
    <BarChart data={serie.map((g) => ({ ...g, ...g.valores }))} margin={{ top: 0, right: 28, left: 0, bottom: 0 }} barSize={28} barGap={0}>
      <CartesianGrid vertical={false} stroke="var(--mkt-linha)" />
      <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} interval={0} width={29} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 10, fill: "var(--mkt-cinza)" }} axisLine={false} tickLine={false} />
      <XAxis dataKey="nome" height={6} interval={0} axisLine={false} tickLine={false} tick={({ x, y, payload }) => <text x={x} y={y + 4} textAnchor="middle" fontSize={10} fill="var(--mkt-texto)" textLength={Math.min(String(payload.value).length * 5, 50)} lengthAdjust="spacingAndGlyphs">{payload.value}</text>} />
      {CATEGORIAS_INDICADORES.map((categoria) => <Bar key={categoria} dataKey={categoria} stackId="carteira" fill={CORES[categoria]} isAnimationActive={false} />)}
      <Customized component={rotulos} />
    </BarChart>
  </ResponsiveContainer></div>;
}