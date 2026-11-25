import { Bar, Cell, ComposedChart, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useLayoutEffect, useRef, useState } from "react";
import { COR, pct, serieCascata, type JanelaCascata, type PassoCascata } from "@/lib/mkt";

/** 7,5 pt em pixels CSS (96 dpi): tamanho mínimo de todo texto da cascata. */
const FONTE = 10;
/** Coluna fixa reservada para os valores, à direita da área de desenho (~7,5 pt × 6 caracteres). */
const COLUNA_VALOR = 44;
const MARGEM_DIR = 2;
const COR_TIPO: Record<PassoCascata["tipo"], string> = { positivo: COR.principal, negativo: COR.medio, ajuste: COR.gelo, total: COR.escuro };

type N = string | number | undefined;
type RotuloProps = { x?: N; y?: N; width?: N; height?: N; index?: number | undefined };

/** Horizontal waterfall: categories on rows, running contribution on the value axis. */
let tela: HTMLCanvasElement | null = null;
function larguraTexto(t: string): number {
  if (typeof document === "undefined") return t.length * 5.6;
  tela ??= document.createElement("canvas");
  const ctx = tela.getContext("2d");
  if (!ctx) return t.length * 5.6;
  ctx.font = `${FONTE}px Inter, sans-serif`;
  return ctx.measureText(t).width;
}
const LARGURA_NOMES = 78;
/** Category name never clipped: wraps on words into up to 2 lines that fit the name column. */
function linhasCategoria(nome: string, max: number): string[] {
  if (larguraTexto(nome) <= max) return [nome];
  const palavras = nome.split(" ");
  let melhor: string[] = [nome];
  let pior = Infinity;
  for (let i = 1; i < palavras.length; i++) {
    const l = [palavras.slice(0, i).join(" "), palavras.slice(i).join(" ")];
    const w = Math.max(...l.map(larguraTexto));
    if (w < pior) { pior = w; melhor = l; }
  }
  return melhor;
}
function TickCategoria({ x, y, payload }: { x?: N; y?: N; payload?: { value?: string } }) {
  const nome = String(payload?.value ?? "");
  const linhas = linhasCategoria(nome, LARGURA_NOMES - 6);
  const px = Number(x ?? 0) - 3, py = Number(y ?? 0);
  return <text x={px} y={py - (linhas.length - 1) * 5} textAnchor="end" fontSize={FONTE} fill={COR.texto}>
    {linhas.map((l, i) => <tspan key={i} x={px} dy={i ? 10 : "0.35em"}>{l}</tspan>)}
  </text>;
}

export function GraficoCascata({ janela, id }: { janela: JanelaCascata; id: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const dados = serieCascata(janela);
  const bench = janela.benchmark?.valor ?? null;
  const limites = dados.flatMap((d) => d.faixa).concat(bench ?? 0, 0);
  const min = Math.min(...limites), max = Math.max(...limites);
  const folga = (max - min) * 0.22 || 0.01;
  const rotulo = (p: RotuloProps) => {
    const y = Number(p.y ?? 0), height = Number(p.height ?? 0), index = p.index ?? 0;
    const d = dados[index];
    if (!d || !largura) return null;
    return <text x={largura - MARGEM_DIR} y={y + height / 2} dy="0.35em" textAnchor="end" fontSize={FONTE} fill={COR.texto}>{pct(d.valor)}</text>;
  };
  return (
    <div className="mkt-grafico-cascata" ref={caixa}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart layout="vertical" data={dados} margin={{ top: bench != null ? 14 : 2, right: COLUNA_VALOR + MARGEM_DIR + 4, left: 0, bottom: 0 }} barCategoryGap="22%">
          <defs>
            <pattern id={`mkt-listrado-${id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="4" fill={COR.gelo} /><line x1="0" y1="0" x2="0" y2="4" stroke={COR.claro} strokeWidth="2" />
            </pattern>
          </defs>
          <XAxis type="number" hide domain={[min - folga, max + folga]} />
          <YAxis type="category" dataKey="nome" width={LARGURA_NOMES} interval={0} tick={<TickCategoria />} axisLine={{ stroke: COR.grade }} tickLine={false} />
          <ReferenceLine x={0} stroke={COR.grade} />
          {bench != null && <ReferenceLine x={bench} stroke={COR.escuro} strokeDasharray="4 3" strokeWidth={1}
            label={{ value: `${janela.benchmark?.nome ?? "CDI"} ${pct(bench)}`, position: "top", fontSize: FONTE, fill: COR.escuro }} />}
          <Bar dataKey="faixa" isAnimationActive={false}>
            {dados.map((d, i) => <Cell key={i} fill={d.tipo === "ajuste" ? `url(#mkt-listrado-${id})` : COR_TIPO[d.tipo]} stroke={d.tipo === "ajuste" ? COR.claro : undefined} />)}
            <LabelList content={rotulo} />
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
