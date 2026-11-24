import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { COR, pct, serieCascata, type Cascata, type TipoBarraCascata } from "@/lib/mkt";

const FONTE = 10; // 7,5 pt
const COR_TIPO: Record<TipoBarraCascata, string> = { positivo: COR.principal, negativo: COR.medio, ajuste: "url(#mkt-cascata-ajuste)", total: COR.escuro };

type Rotulo = { x?: number | string | undefined; y?: number | string | undefined; width?: number | string | undefined; height?: number | string | undefined; index?: number | undefined };

export function GraficoCascata({ c, id }: { c: Cascata; id: string }) {
  const dados = serieCascata(c);
  const bench = c.benchmark?.valor ?? null;
  const extremos = dados.flatMap((d) => d.faixa).concat(bench ?? 0, 0);
  const min = Math.min(...extremos), max = Math.max(...extremos);
  const folga = (max - min || 0.01) * 0.28;
  const dominio: [number, number] = [min < 0 ? min - folga * 0.2 : 0, max + folga];
  const padrao = `mkt-cascata-ajuste-${id}`;
  const rotulo = ({ x = 0, y = 0, width = 0, height = 0, index = 0 }: Rotulo) => {
    const d = dados[index];
    if (!d) return null;
    // Always to the right of the bar, so labels never run into the category names.
    const bx = Number(x), bw = Number(width);
    return <text x={Math.max(bx, bx + bw) + 3} y={Number(y) + Number(height) / 2} dy="0.35em" textAnchor="start" fontSize={FONTE} fill={d.tipo === "total" ? COR.escuro : COR.texto} fontWeight={d.tipo === "total" ? 600 : 400}>{pct(d.valor)}</text>;
  };
  return (
    <div className="mkt-grafico-cascata" data-itens={dados.length}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ top: 14, right: 6, left: 0, bottom: 0 }} barCategoryGap="22%">
          <defs>
            <pattern id={padrao} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="4" fill={COR.gelo} />
              <line x1="0" y1="0" x2="0" y2="4" stroke={COR.claro} strokeWidth="1.6" />
            </pattern>
          </defs>
          <XAxis type="number" domain={dominio} hide />
          <YAxis type="category" dataKey="categoria" width={84} interval={0} tick={{ fontSize: FONTE, fill: COR.escuro }} axisLine={{ stroke: COR.grade }} tickLine={false} />
          <ReferenceLine x={0} stroke={COR.grade} />
          {bench != null && <ReferenceLine x={bench} stroke={COR.escuro} strokeDasharray="3 3" strokeWidth={1}
            label={{ value: `${c.benchmark?.nome ?? ""} ${pct(bench)}`, position: "top", fontSize: FONTE, fill: COR.escuro }} />}
          <Bar dataKey="faixa" isAnimationActive={false}>
            {dados.map((d, i) => <Cell key={i} fill={d.tipo === "ajuste" ? `url(#${padrao})` : COR_TIPO[d.tipo]} stroke={d.tipo === "ajuste" ? COR.claro : undefined} strokeWidth={d.tipo === "ajuste" ? 0.6 : 0} />)}
            <LabelList dataKey="valor" content={(p) => rotulo(p as Rotulo)} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
