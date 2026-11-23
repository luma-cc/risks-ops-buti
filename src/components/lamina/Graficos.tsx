import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Customized, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { Grafico } from "@/lib/laminas";
import { fmtBRL, fmtPct } from "@/lib/laminas";
import { RotulosConcentracao } from "./RotulosConcentracao";

const CORES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
const eixo = { fontSize: 10, fill: "var(--muted-foreground)" };
const pctTick = (v: number) => `${Math.round(v * 100)}%`;
const brlTick = (v: number) => `${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
const dataTick = (d: string) => (d ? `${d.slice(5, 7)}/${d.slice(2, 4)}` : "");

// Downsample to keep the chart light, keeping null gaps and the last point.
function serieTemporal(g: Grafico, max = 400) {
  const datas = g.datas ?? [];
  const step = Math.max(1, Math.ceil(datas.length / max));
  const rows: Record<string, string | number | null>[] = [];
  for (let i = 0; i < datas.length; i += step) push(i);
  if ((datas.length - 1) % step !== 0) push(datas.length - 1);
  function push(i: number) {
    const r: Record<string, string | number | null> = { data: datas[i] ?? null };
    g.series?.forEach((s) => (r[s.nome] = s.valores[i] ?? null));
    rows.push(r);
  }
  return rows;
}

export function GraficoSerie({ g }: { g: Grafico }) {
  const rows = serieTemporal(g);
  const series = g.series ?? [];
  const reais = series.some((s) => s.escala === "reais");
  const area = series.some((s) => s.tipo_serie === "area");
  if (area) {
    // Mixed: area in R$ (left axis) + optional lines in % (right axis)
    return (
      <ResponsiveContainer width="100%" height={230}>
        <ComposedChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="data" tick={eixo} tickFormatter={dataTick} minTickGap={40} />
          <YAxis yAxisId="r" tick={eixo} tickFormatter={brlTick} width={52} />
          <YAxis yAxisId="p" orientation="right" tick={eixo} tickFormatter={pctTick} width={40} />
          <Tooltip labelFormatter={(d) => String(d)} formatter={(v: number, n: string) => {
            const s = series.find((x) => x.nome === n);
            return s?.escala === "reais" ? fmtBRL(v) : fmtPct(v);
          }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {series.map((s, i) =>
            s.escala === "reais" ? (
              <Area key={s.nome} yAxisId="r" dataKey={s.nome} fill="var(--chart-area)" stroke="var(--chart-3)" isAnimationActive={false} connectNulls={false} />
            ) : (
              <Line key={s.nome} yAxisId="p" dataKey={s.nome} stroke={CORES[i % CORES.length]} dot={false} strokeWidth={1.6} isAnimationActive={false} connectNulls={false} />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={230}>
      <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="data" tick={eixo} tickFormatter={dataTick} minTickGap={40} />
        <YAxis tick={eixo} tickFormatter={reais ? brlTick : pctTick} width={46} />
        <Tooltip formatter={(v: number) => (reais ? fmtBRL(v) : fmtPct(v))} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {series.map((s, i) => (
          <Line key={s.nome} dataKey={s.nome} stroke={CORES[i % CORES.length]} dot={false} strokeWidth={1.6} isAnimationActive={false} connectNulls={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function GraficoConcentracao({ g }: { g: Grafico }) {
  const rows = (g.faixas ?? []).map((f, i) => ({ faixa: f, Participação: g.participacao?.[i] ?? null, Acumulado: g.participacao_acumulada?.[i] ?? null }));
  return (
    <ResponsiveContainer width="100%" height={210}>
      <ComposedChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="faixa" tick={eixo} interval={0} />
        <YAxis tick={eixo} tickFormatter={pctTick} width={40} domain={[0, 1]} />
        <Tooltip formatter={(v: number) => fmtPct(v)} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="Participação" fill="var(--chart-3)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Line dataKey="Acumulado" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        <Customized component={(props: Parameters<typeof RotulosConcentracao>[0]) => <RotulosConcentracao {...props} fonte={10} corBarra="var(--chart-3)" corAcumulado="var(--chart-1)" corInterna="var(--card)" />} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function GraficoComposicao({ g }: { g: Grafico }) {
  const itens = (g.itens ?? []).filter((i) => Math.abs(i.participacao) >= 0.0005);
  const positivos = itens.filter((i) => i.participacao > 0);
  return (
    <div className="grid grid-cols-[150px_1fr] items-center gap-3">
      <ResponsiveContainer width="100%" height={150}>
        <PieChart>
          <Pie data={positivos} dataKey="participacao" nameKey="nome" innerRadius={g.tipo_excel === "pieChart" ? 0 : 42} outerRadius={70} stroke="var(--card)" isAnimationActive={false}>
            {positivos.map((_, i) => <Cell key={i} fill={CORES[i % CORES.length]} />)}
          </Pie>
          <Tooltip formatter={(v: number) => fmtPct(v)} />
        </PieChart>
      </ResponsiveContainer>
      <ul className="space-y-1 text-[11px]">
        {itens.map((it) => {
          const idx = positivos.indexOf(it);
          return (
            <li key={it.nome} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: idx >= 0 ? CORES[idx % CORES.length] : "var(--muted)" }} />
              <span className="flex-1 text-foreground">{it.nome}</span>
              <span className="tabular-nums font-medium">{fmtPct(it.participacao)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function GraficoEmpilhado({ g }: { g: Grafico }) {
  const cats = g.categorias ?? [];
  const rows = cats.map((c, i) => {
    const r: Record<string, string | number | null> = { cat: c };
    g.series?.forEach((s) => (r[s.nome] = s.valores[i] ?? null));
    return r;
  });
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" horizontal={false} />
        <XAxis type="number" tick={eixo} tickFormatter={pctTick} domain={[0, 1]} />
        <YAxis type="category" dataKey="cat" tick={eixo} width={80} />
        <Tooltip formatter={(v: number) => fmtPct(v)} />
        <Legend wrapperStyle={{ fontSize: 10 }} />
        {g.series?.map((s, i) => (
          <Bar key={s.nome} dataKey={s.nome} stackId="a" fill={CORES[i % CORES.length]} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoPorPapel({ g }: { g: Grafico }) {
  if (g.perdido_na_versao_valor) {
    return (
      <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-warning bg-warning/10 p-4 text-center text-xs text-warning-foreground">
        Dados deste gráfico não vieram na planilha "valor". Reextrair das abas de apoio do Excel original.
      </div>
    );
  }
  switch (g.papel) {
    case "performance":
    case "volatilidade_historica":
      return <GraficoSerie g={g} />;
    case "concentracao_faixa_risco":
      return <GraficoConcentracao g={g} />;
    case "composicao":
      return <GraficoComposicao g={g} />;
    case "concentracao_barras_empilhadas":
      return <GraficoEmpilhado g={g} />;
    default:
      return null;
  }
}

export const TITULO_PADRAO: Record<string, string> = {
  performance: "Performance",
  volatilidade_historica: "Volatilidade histórica",
  concentracao_faixa_risco: "Concentração por faixa de risco",
  composicao: "Composição do fundo",
  concentracao_barras_empilhadas: "Informações relevantes",
  atribuicao_performance: "Atribuição de performance",
};
