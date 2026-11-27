import { useEffect, useMemo } from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Customized, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DIFERENCA_CIC, pctAtrib, rotuloBenchmarkJanela, TAXAS, textoIncompleto, type Janela, type JanelasFundo } from "@/lib/atribuicao";
import { JANELAS_CASCATA, montarCascata, type BarraAtribuicao } from "@/lib/atribuicao-cascata";

const TITULOS = { mes: "Mês", ano: "Ano", "12m": "12m" };
const CORES = { positivo: "var(--attribution-positive)", negativo: "var(--attribution-negative)", total: "var(--primary)" };
const valorComSinal = (b: BarraAtribuicao) => `${b.tipo !== "total" && b.valor > 0 && pctAtrib(b.valor) !== "0,00%" ? "+" : ""}${pctAtrib(b.valor)}`;

type Geometria = { x?: number; y?: number; width?: number; height?: number };
function RotulosValores({ barras, formattedGraphicalItems = [] }: { barras: BarraAtribuicao[]; formattedGraphicalItems?: { props?: { data?: Geometria[] } }[] }) {
  const geometria = formattedGraphicalItems.find((item) => item.props?.data)?.props?.data ?? [];
  const colocados: { x: number; y: number; largura: number }[] = [];
  return <g pointerEvents="none">
    {geometria.map((p, i) => {
      const b = barras[i];
      if (!b) return null;
      const texto = valorComSinal(b);
      const largura = texto.length * 5.5;
      const x = (p.x ?? 0) + (p.width ?? 0) / 2;
      let y = b.tipo === "negativo" ? (p.y ?? 0) + (p.height ?? 0) + 12 : (p.y ?? 0) - 6;
      while (colocados.some((r) => Math.abs(r.x - x) < (r.largura + largura) / 2 + 3 && Math.abs(r.y - y) < 13)) y -= 13;
      colocados.push({ x, y, largura });
      return <text key={b.nome} x={x} y={y} textAnchor="middle" fontSize={10} fill="var(--foreground)" className="tabular-nums">{texto}</text>;
    })}
  </g>;
}
function TickCategoria({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value?: string } }) {
  const nome = payload?.value ?? "";
  const curto = nome === TAXAS ? "Taxas e provisões" : nome === DIFERENCA_CIC ? "Diferença CIC" : nome;
  return <text x={x} y={y + 8} transform={`rotate(-55, ${x}, ${y + 8})`} textAnchor="end" fontSize={10} fill="var(--muted-foreground)">
    <title>{nome}</title>{curto.length > 18 ? `${curto.slice(0, 17)}…` : curto}
  </text>;
}

function CascataJanela({ janela, tag, chave, feeder }: { janela: Janela | undefined; tag: string; chave: (typeof JANELAS_CASCATA)[number]; feeder: boolean }) {
  const c = useMemo(() => montarCascata(janela, feeder), [janela, feeder]);
  useEffect(() => {
    if (c.estado === "disponivel" && !c.confere) console.warn("Soma das barras difere do Total", { fundo: tag, janela: chave, soma: c.soma, total: janela?.retorno });
  }, [c, tag, chave, janela?.retorno]);
  const bench = janela?.benchmark?.retorno;
  const limites = c.barras.flatMap((b) => b.faixa).concat(0, bench ?? 0);
  const min = Math.min(...limites), max = Math.max(...limites);
  const folga = (max - min) * 0.25 || 0.001;
  return <section aria-label={`Cascata ${tag} ${TITULOS[chave]}`} className="min-w-0">
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1 border-b pb-2">
      <h3 className="text-sm font-semibold text-primary">{TITULOS[chave]}</h3>
      {c.estado === "disponivel" && <span className="text-xs italic text-muted-foreground">{rotuloBenchmarkJanela(janela)}</span>}
    </div>
    {c.estado === "incompleta" ? <div className="flex h-80 items-center justify-center">
      <Tooltip><TooltipTrigger asChild><span tabIndex={0} className="text-sm text-muted-foreground">Histórico incompleto</span></TooltipTrigger>
        <TooltipContent>{textoIncompleto(janela)}</TooltipContent></Tooltip>
    </div> : c.estado === "ausente" ? <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">—</div> : <>
      <div className="h-80 w-full" role="img" aria-label={`Contribuições de ${tag}, ${TITULOS[chave]}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={c.barras} margin={{ top: 30, right: 12, left: 0, bottom: 8 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="nome" interval={0} height={104} tick={<TickCategoria />} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
            <YAxis width={48} domain={[min - folga, max + folga]} tickFormatter={pctAtrib} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            {bench != null && <ReferenceLine y={bench} stroke="var(--primary)" strokeDasharray="4 3" />}
            <ChartTooltip cursor={false} content={({ active, payload }) => {
              const b = payload?.[0]?.payload as BarraAtribuicao | undefined;
              return active && b ? <div className="max-w-64 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm"><p>{b.nome}</p><p className="mt-1 font-semibold tabular-nums">{valorComSinal(b)}</p></div> : null;
            }} />
            <Bar dataKey="faixa" isAnimationActive={false}>
              {c.barras.map((b) => <Cell key={b.nome} fill={CORES[b.tipo]} />)}
            </Bar>
            <Customized component={<RotulosValores barras={c.barras} />} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {!c.confere && <p className="text-xs text-muted-foreground" role="status">Soma das barras difere do Total.</p>}
    </>}
  </section>;
}

export function CascatasAtribuicao({ j, tag, feeder }: { j: JanelasFundo; tag: string; feeder: boolean }) {
  return <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
    {JANELAS_CASCATA.map((chave) => <CascataJanela key={chave} chave={chave} janela={j[chave]} tag={tag} feeder={feeder} />)}
  </div>;
}