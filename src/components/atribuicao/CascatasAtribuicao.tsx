import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Customized, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { pctAtrib, rotuloBenchmarkJanela, textoIncompleto, type Janela, type JanelasFundo } from "@/lib/atribuicao";
import { escalaCascata, quebrarCategoria } from "@/lib/atribuicao-eixo";
import { JANELAS_CASCATA, montarCascata, type BarraAtribuicao } from "@/lib/atribuicao-cascata";

const TITULOS = { mes: "Mês", ano: "Ano", "12m": "12m" };
const CORES = { positivo: "var(--attribution-positive)", negativo: "var(--attribution-negative)", total: "var(--primary)" };
const ESTILO_BENCHMARK = { stroke: "var(--primary)", strokeWidth: 1, strokeDasharray: "4 3" };
const valorComSinal = (b: BarraAtribuicao) => `${b.tipo !== "total" && b.valor > 0 && pctAtrib(b.valor) !== "0,00%" ? "+" : ""}${pctAtrib(b.valor)}`;

type Geometria = { x?: number; y?: number; width?: number; height?: number };
function RotulosValores({ barras, larguraGrafico, formattedGraphicalItems = [] }: { barras: BarraAtribuicao[]; larguraGrafico: number; formattedGraphicalItems?: { props?: { data?: Geometria[] } }[] }) {
  const geometria = formattedGraphicalItems.find((item) => item.props?.data)?.props?.data ?? [];
  const colocados: { x: number; y: number; largura: number }[] = [];
  return <g pointerEvents="none">
    {geometria.map((p, i) => {
      const b = barras[i];
      if (!b) return null;
      const texto = valorComSinal(b);
      const largura = texto.length * 7.5;
      const x = Math.max(largura / 2 + 4, Math.min(larguraGrafico - largura / 2 - 4, (p.x ?? 0) + (p.width ?? 0) / 2));
      const direcao = b.valor < 0 ? 1 : -1;
      let y = direcao > 0 ? (p.y ?? 0) + (p.height ?? 0) + 16 : (p.y ?? 0) - 8;
      while (colocados.some((r) => Math.abs(r.x - x) < (r.largura + largura) / 2 + 4 && Math.abs(r.y - y) < 17)) y += direcao * 17;
      colocados.push({ x, y, largura });
      return <text key={b.nome} x={x} y={y} textAnchor="middle" fontSize={12} fontWeight={b.tipo === "total" ? 700 : 400} fill="var(--foreground)" stroke="var(--card)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" className="tabular-nums">{texto}</text>;
    })}
  </g>;
}
function TickCategoria({ x = 0, y = 0, payload, largura }: { x?: number; y?: number; payload?: { value?: string }; largura: number }) {
  const nome = payload?.value ?? "";
  const contexto = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const medir = (texto: string, fonte: number) => {
    if (!contexto) return texto.length * fonte * 0.6;
    contexto.font = `${fonte}px IBM Plex Sans, sans-serif`;
    return contexto.measureText(texto).width;
  };
  let linhas = quebrarCategoria(nome);
  if (linhas.length === 1 && medir(nome, 12) > largura && nome.includes(" ")) {
    const palavras = nome.split(" ");
    linhas = palavras.map((_, i) => [palavras.slice(0, i + 1).join(" "), palavras.slice(i + 1).join(" ")])
      .filter((l) => l[1]).sort((a, b) => Math.max(...a.map((t) => medir(t, 12))) - Math.max(...b.map((t) => medir(t, 12))))[0] ?? linhas;
  }
  const fonte = linhas.every((l) => medir(l, 12) <= largura) ? 12 : 11;
  const truncar = (linha: string) => {
    if (medir(linha, fonte) <= largura) return linha;
    let texto = linha;
    while (texto && medir(`${texto}…`, fonte) > largura) texto = texto.slice(0, -1);
    return `${texto}…`;
  };
  return <text x={x} y={y + 13} textAnchor="middle" fontSize={fonte} fill="var(--muted-foreground)">
    <title>{nome}</title>{linhas.map((linha, i) => <tspan key={i} x={x} dy={i ? 15 : 0}>{truncar(linha)}</tspan>)}
  </text>;
}

function CascataJanela({ janela, tag, chave, feeder }: { janela: Janela | undefined; tag: string; chave: (typeof JANELAS_CASCATA)[number]; feeder: boolean }) {
  const c = useMemo(() => montarCascata(janela, feeder), [janela, feeder]);
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    return () => observer.disconnect();
  }, [c.estado]);
  useEffect(() => {
    if (c.estado === "disponivel" && !c.confere) console.warn("Soma das barras difere do Total", { fundo: tag, janela: chave, soma: c.soma, total: janela?.retorno });
  }, [c, tag, chave, janela?.retorno]);
  const bench = janela?.benchmark?.retorno;
  const limites = c.barras.flatMap((b) => b.faixa).concat(0, bench ?? 0);
  const escala = escalaCascata(limites);
  const larguraCategoria = Math.max(1, (largura - 126) / Math.max(1, c.barras.length) - 8);
  return <section aria-label={`Cascata ${tag} ${TITULOS[chave]}`} className="min-w-0">
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b py-2">
      <h3 className="text-sm font-semibold text-primary">{TITULOS[chave]}</h3>
      {c.estado === "disponivel" && janela?.benchmark?.nome && bench != null && <span className="inline-flex items-center gap-2 text-xs italic text-muted-foreground">
        <svg width="24" height="8" viewBox="0 0 24 8" aria-hidden="true" className="shrink-0"><line x1="0" y1="4" x2="24" y2="4" {...ESTILO_BENCHMARK} /></svg>
        {rotuloBenchmarkJanela(janela)}
      </span>}
      {c.estado === "incompleta" && <Tooltip><TooltipTrigger asChild><span tabIndex={0} className="text-sm text-muted-foreground">Histórico incompleto</span></TooltipTrigger>
        <TooltipContent>{textoIncompleto(janela)}</TooltipContent></Tooltip>}
      {c.estado === "ausente" && <span className="text-sm text-muted-foreground">—</span>}
    </div>
    {c.estado === "disponivel" && <>
      <div ref={caixa} className="h-[340px] w-full min-w-0" role="img" aria-label={`Contribuições de ${tag}, ${TITULOS[chave]}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={c.barras} margin={{ top: 38, right: 38, left: 12, bottom: 12 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="nome" interval={0} height={48} tick={<TickCategoria largura={larguraCategoria} />} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
            <YAxis width={76} domain={escala.domain} ticks={escala.ticks} tickFormatter={pctAtrib} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            {bench != null && <ReferenceLine y={bench} {...ESTILO_BENCHMARK} />}
            <ChartTooltip cursor={false} content={({ active, payload }) => {
              const b = payload?.[0]?.payload as BarraAtribuicao | undefined;
              return active && b ? <div className="max-w-64 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm"><p>{b.nome}</p><p className="mt-1 font-semibold tabular-nums">{valorComSinal(b)}</p></div> : null;
            }} />
            <Bar dataKey="faixa" isAnimationActive={false}>
              {c.barras.map((b) => <Cell key={b.nome} fill={CORES[b.tipo]} />)}
            </Bar>
            <Customized component={<RotulosValores barras={c.barras} larguraGrafico={largura} />} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {!c.confere && <p className="text-xs text-muted-foreground" role="status">Soma das barras difere do Total.</p>}
    </>}
  </section>;
}

export function CascatasAtribuicao({ j, tag, feeder }: { j: JanelasFundo; tag: string; feeder: boolean }) {
  return <div className="mt-5 flex flex-col gap-6">
    {JANELAS_CASCATA.map((chave) => <CascataJanela key={chave} chave={chave} janela={j[chave]} tag={tag} feeder={feeder} />)}
  </div>;
}