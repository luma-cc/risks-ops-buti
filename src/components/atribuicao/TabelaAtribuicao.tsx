import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { confereSoma, incompleta, JANELAS, linhasTabela, nomeBenchmark, pctAtrib, textoIncompleto, type ChaveJanela, type JanelasFundo } from "@/lib/atribuicao";

const TITULOS: Record<ChaveJanela, string> = { mes: "Mês", ano: "Ano", "12m": "12m", "24m": "24m", inicio: "Desde o início" };

export function TabelaAtribuicao({ j }: { j: JanelasFundo }) {
  const linhas = linhasTabela(j);
  const cinza = (k: ChaveJanela) => k !== "inicio" && incompleta(j[k]);
  const celula = (k: ChaveJanela, v: number | null | undefined) => (cinza(k) ? "—" : pctAtrib(v));
  const cls = (k: ChaveJanela) => `px-3 py-1.5 text-right tabular-nums ${cinza(k) ? "bg-muted/60 text-muted-foreground/60" : ""}`;
  const falhas = JANELAS.filter((k) => !cinza(k) && !confereSoma(j[k]));

  return (
    <div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-primary text-primary-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">Categoria</th>
              {JANELAS.map((k) => {
                const th = (
                  <th key={k} className={`px-3 py-2 text-right font-semibold ${cinza(k) ? "opacity-60" : ""}`}>
                    {TITULOS[k]}
                    {k === "inicio" && j.inicio?.desde && <span className="block text-[10px] font-normal opacity-80">desde {j.inicio.desde}</span>}
                  </th>
                );
                return cinza(k) ? (
                  <Tooltip key={k}><TooltipTrigger asChild>{th}</TooltipTrigger><TooltipContent>{textoIncompleto(j[k])}</TooltipContent></Tooltip>
                ) : th;
              })}
            </tr>
          </thead>
          <tbody>
            {linhas.map((c) => (
              <tr key={c} className="border-t">
                <td className="px-3 py-1.5">{c}</td>
                {JANELAS.map((k) => <td key={k} className={cls(k)} title={cinza(k) ? textoIncompleto(j[k]) : undefined}>{celula(k, j[k]?.categorias?.[c])}</td>)}
              </tr>
            ))}
            <tr className="border-t-2 border-primary font-bold text-primary">
              <td className="px-3 py-1.5">Total</td>
              {JANELAS.map((k) => <td key={k} className={cls(k)}>{celula(k, j[k]?.retorno)}</td>)}
            </tr>
            <tr className="border-t italic text-muted-foreground">
              <td className="px-3 py-1.5">{nomeBenchmark(j) ?? "—"}</td>
              {JANELAS.map((k) => <td key={k} className={cls(k)}>{celula(k, j[k]?.benchmark?.retorno)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      {falhas.length > 0 && (
        <p className="mt-2 text-xs text-destructive">Soma das categorias difere do total ({falhas.map((k) => TITULOS[k]).join(", ")}).</p>
      )}
    </div>
  );
}
