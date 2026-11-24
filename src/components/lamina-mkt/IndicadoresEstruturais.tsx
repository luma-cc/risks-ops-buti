import { pctDireto, type IndicadoresEstruturais as Dados } from "@/lib/mkt";

/** One card per JSON group; shared 0–100% scale; shows `valor` exactly as delivered. */
export default function IndicadoresEstruturais({ dados, modo }: { dados: Dados; modo: "pilha" | "grade" }) {
  return (
    <div className={`mkt-indicadores mkt-indicadores-${modo}`}>
      {dados.grupos.filter((g) => g.itens?.length).map((g) => (
        <div key={g.id} className="mkt-indicador">
          <h4>{g.rotulo}</h4>
          <ul>
            {g.itens.map((i) => (
              <li key={i.categoria} className={/^caixa$/i.test(i.categoria.trim()) ? "mkt-indicador-caixa" : undefined}>
                <span>{i.categoria}</span>
                <i><em style={{ width: `${Math.max(0, Math.min(100, i.valor ?? 0))}%` }} /></i>
                <b>{pctDireto(i.valor)}</b>
              </li>
            ))}
          </ul>
          {g.normalizado && g.base && <p className="mkt-indicador-base">{g.base}</p>}
        </div>
      ))}
    </div>
  );
}
