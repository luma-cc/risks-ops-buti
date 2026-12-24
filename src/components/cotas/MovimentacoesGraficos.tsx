import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatoMi, rotuloPeriodo, type AumMov, type Granularidade, type PontoSerie } from "@/lib/cotas-movimentos";
import { isoParaBr } from "@/lib/cotas";

const EIXO = { fontSize: 11, fill: "var(--muted-foreground)" };
const COR = { captacao: "var(--chart-3)", resgate: "var(--chart-1)", acumulada: "var(--chart-5)", comeCotas: "var(--chart-6)", apos: "var(--chart-4)", interno: "var(--muted-foreground)", negativo: "var(--destructive)" };
const caixa = "rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md";
const Valor = ({ v }: { v: number }) => <span className={`tabular-nums ${v < 0 ? "text-destructive" : ""}`}>{formatoMi(v)}</span>;

export function GraficoFluxo({ pontos, gran, interno, aposComeCotas }: { pontos: PontoSerie[]; gran: Granularidade; interno: boolean; aposComeCotas: boolean }) {
  return <div className="h-96 w-full"><ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={pontos} stackOffset="sign" margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis dataKey="periodo" tick={EIXO} tickFormatter={(v: string) => rotuloPeriodo(v, gran)} minTickGap={24} />
      <YAxis tick={EIXO} tickFormatter={(v: number) => formatoMi(v)} width={56} />
      <ReferenceLine y={0} stroke="var(--muted-foreground)" />
      <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} content={({ active, payload }) => {
        const p = active ? payload?.[0]?.payload as PontoSerie | undefined : undefined;
        if (!p) return null;
        return <div className={caixa}>
          <p className="mb-1 font-semibold">{rotuloPeriodo(p.periodo, gran)}</p>
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
            <dt>Captação</dt><dd className="text-right"><Valor v={p.captacao} /></dd>
            <dt>Resgates</dt><dd className="text-right"><Valor v={-p.resgate} /></dd>
            <dt>Captação líquida</dt><dd className="text-right"><Valor v={p.liquida} /></dd>
            <dt>Líquida acumulada</dt><dd className="text-right"><Valor v={p.acumulada} /></dd>
            <dt>Come-cotas</dt><dd className="text-right"><Valor v={p.comeCotas} /></dd>
            {aposComeCotas && <><dt>Acumulada após come-cotas</dt><dd className="text-right"><Valor v={p.acumuladaAposComeCotas} /></dd></>}
            {interno && <><dt className="text-muted-foreground">Fluxo interno (aplic. / resg.)</dt><dd className="text-right text-muted-foreground">{formatoMi(p.internoCaptacao)} / {formatoMi(p.internoResgateNegativo)}</dd></>}
            <dt>Operações</dt><dd className="text-right tabular-nums">{p.n.toLocaleString("pt-BR")}</dd>
            <dt>Linhas derivadas</dt><dd className="text-right tabular-nums">{p.nDeriv.toLocaleString("pt-BR")}</dd>
          </dl>
          <p className="mt-1 text-muted-foreground">Valores em R$ mi</p>
        </div>;
      }} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar isAnimationActive={false} dataKey="captacao" name="Captação" fill={COR.captacao} stackId="fluxo" />
      <Bar isAnimationActive={false} dataKey="resgateNegativo" name="Resgates" fill={COR.resgate} stackId="fluxo" />
      {interno && <Bar isAnimationActive={false} dataKey="internoCaptacao" name="Fluxo interno (aplic.)" fill={COR.interno} fillOpacity={0.35} stackId="interno" />}
      {interno && <Bar isAnimationActive={false} dataKey="internoResgateNegativo" name="Fluxo interno (resg.)" fill={COR.interno} fillOpacity={0.35} stackId="interno" />}
      <Line isAnimationActive={false} dataKey="acumulada" name="Líquida acumulada" stroke={COR.acumulada} strokeWidth={2} dot={false} />
      <Line isAnimationActive={false} dataKey="comeCotas" name="Come-cotas" stroke={COR.comeCotas} strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
      {aposComeCotas && <Line isAnimationActive={false} dataKey="acumuladaAposComeCotas" name="Acumulada após come-cotas" stroke={COR.apos} strokeWidth={1.5} dot={false} />}
    </ComposedChart>
  </ResponsiveContainer></div>;
}

export function GraficoAum({ serie, gran }: { serie: AumMov["serie"]; gran: Granularidade }) {
  return <div className="h-72 w-full"><ResponsiveContainer width="100%" height="100%">
    <LineChart data={serie} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis dataKey="data" tick={EIXO} tickFormatter={(v: string) => rotuloPeriodo(v, gran)} minTickGap={24} />
      <YAxis tick={EIXO} tickFormatter={(v: number) => formatoMi(v)} width={56} domain={["auto", "auto"]} />
      <Tooltip content={({ active, payload }) => {
        const p = active ? payload?.[0]?.payload as AumMov["serie"][number] | undefined : undefined;
        if (!p) return null;
        return <div className={caixa}><p className="mb-1 font-semibold">{isoParaBr(p.data)}</p>
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5"><dt>AuM bruto</dt><dd className="text-right"><Valor v={Number(p.bruto)} /></dd><dt>Dupla contagem</dt><dd className="text-right"><Valor v={-Number(p.deducao)} /></dd><dt>AuM líquido</dt><dd className="text-right"><Valor v={Number(p.liquido)} /></dd></dl>
          {p.teto && <p className="mt-1 text-warning-foreground">Teto de dedução aplicado</p>}
          <p className="mt-1 text-muted-foreground">Valores em R$ mi</p></div>;
      }} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Line isAnimationActive={false} dataKey="bruto" name="AuM bruto" stroke={COR.resgate} strokeWidth={2} dot={false} />
      <Line isAnimationActive={false} dataKey="liquido" name="AuM líquido" stroke={COR.captacao} strokeWidth={2} dot={false} />
    </LineChart>
  </ResponsiveContainer></div>;
}

export function BarrasLiquida({ titulo, dados, aoClicar }: { titulo: string; dados: { chave: string; rotulo: string; liquida: number; outros: boolean }[]; aoClicar: (chave: string) => void }) {
  return <div className="min-w-0 rounded-md border p-4">
    <h3 className="mb-3 text-sm font-semibold">{titulo}</h3>
    {dados.length === 0 ? <p className="py-6 text-sm text-muted-foreground">Sem movimentação no filtro.</p> : <div style={{ height: dados.length * 28 + 40 }} className="w-full"><ResponsiveContainer width="100%" height="100%">
      <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tick={EIXO} tickFormatter={(v: number) => formatoMi(v)} />
        <YAxis type="category" dataKey="rotulo" tick={EIXO} width={150} interval={0} />
        <ReferenceLine x={0} stroke="var(--muted-foreground)" />
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} content={({ active, payload }) => {
          const p = active ? payload?.[0]?.payload as { rotulo: string; liquida: number; outros: boolean } | undefined : undefined;
          return p ? <div className={caixa}><p className="font-semibold">{p.rotulo}</p><p>Captação líquida: <Valor v={p.liquida} /> (R$ mi)</p>{!p.outros && <p className="text-muted-foreground">Clique para filtrar</p>}</div> : null;
        }} />
        <Bar isAnimationActive={false} dataKey="liquida" cursor="pointer" onClick={(d: { chave?: string; outros?: boolean }) => { if (d.chave !== undefined && !d.outros) aoClicar(d.chave); }}>
          {dados.map((d) => <Cell key={d.rotulo} fill={d.outros ? COR.interno : d.liquida < 0 ? COR.negativo : COR.captacao} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer></div>}
  </div>;
}
