import { SeloLegado } from "./Legado";
import type { MarcaLegado } from "@/lib/termos-legado";
import { CampoData } from "./CampoData";
import { useMemo, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TIPOS_EVENTO, filtrarEventos, fmtBRL, fmtData, fmtQtd, nomeArquivoTermos, somarDias, tabelaEventos, type Evento, type Eventos } from "@/lib/termos";
import { BotaoExcel } from "./BotaoExcel";
import { Chips, Corretora, Selo } from "./Chips";

const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary-foreground whitespace-nowrap";
const td = "px-3 py-1.5 whitespace-nowrap";

function Tabela({ linhas }: { linhas: Evento[] }) {
  return (
    <div className="max-w-full overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-primary"><tr>{["Data", "Tipo", "Fundo", "Ativo", "Vencimento", "Corretora"].map((c) => <th key={c} className={th}>{c}</th>)}
          {["Qtd", "Valor", "Nº de contratos"].map((c) => <th key={c} className={`${th} text-right`}>{c}</th>)}
          {linhas.some((e) => e.estado) && ["Contrato", "Snapshot anterior", "Snapshot do evento", "Estado"].map((c) => <th key={c} className={th}>{c}</th>)}</tr></thead>
        <tbody>{linhas.map((e, i) => (
          <tr key={i} className="border-t">
            <td className={td}><div className="flex items-center gap-1.5">{fmtData(e.data)}
              {e.aproximada && <Tooltip><TooltipTrigger asChild><span tabIndex={0}><Selo>data aproximada</Selo></span></TooltipTrigger><TooltipContent>Havia dia útil sem arquivo do ADM</TooltipContent></Tooltip>}
              {e.fonte !== "snapshot_adm" && <Selo>histórico</Selo>}</div></td>
            <td className={td}><Selo forte>{e.tipo}</Selo></td><td className={td}>{e.fundo}</td><td className={`${td} font-medium`}>{e.ativo}</td>
            <td className={td}>{fmtData(e.vencimento)}</td><td className={td}><Corretora codigo={e.corretora} nome={e.corretora_nome} /></td>
            <td className={`${td} text-right tabular-nums`}>{fmtQtd(e.qtd)}</td><td className={`${td} text-right tabular-nums`}>{fmtBRL(e.valor)}</td>
            <td className={`${td} text-right tabular-nums`}>{fmtQtd(e.contratos)}</td>
            {linhas.some((l) => l.estado) && <><td className={td} title={e.contrato_original ? `Contrato original: ${e.contrato_original}` : undefined}>{e.contrato || "—"}</td><td className={td}>{fmtData(e.data_anterior)}</td><td className={td}>{fmtData(e.data_snapshot)}</td><td className={td}><Selo>{e.estado}</Selo>{e.legado && <SeloLegado m={e.legado as MarcaLegado} />}</td></>}
          </tr>
        ))}</tbody>
      </table>
      {!linhas.length && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum evento com esses filtros.</p>}
    </div>
  );
}

export function SecaoEventos({ ev, dataRef, fundos }: { ev: Eventos; dataRef: string; fundos: string[] }) {
  const [de, setDe] = useState(somarDias(dataRef, -30));
  const [ate, setAte] = useState(dataRef);
  const [tipos, setTipos] = useState<string[]>([]);
  const [fs, setFs] = useState<string[]>([]);
  const [estado, setEstado] = useState("Vigentes");
  const lista = ev.consolidado ?? [];
  const visiveis = lista.filter((e) => estado === "Todos" || (estado === "Substituído" ? e.estado === "Substituído" : e.estado !== "Substituído"));
  const ultimo = lista.filter((e) => e.estado !== "Substituído").reduce((m, e) => (e.data > m ? e.data : m), "") || ev.ultimo_evento || "";
  const doUltimo = useMemo(() => filtrarEventos(lista.filter((e) => e.estado !== "Substituído"), { de: ultimo, ate: ultimo, tipos: [], fundos: [] }), [lista, ultimo]);
  const linhas = filtrarEventos(visiveis, { de, ate, tipos, fundos: fs });
  const opFundos = [...new Set([...fundos, ...lista.map((e) => e.fundo)])];
  return (
    <section className="space-y-4" aria-label="Eventos">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <BotaoExcel montar={() => tabelaEventos(linhas)} arquivo={nomeArquivoTermos("Eventos", dataRef)} />
      </div>
      {ultimo && (
        <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
          <h3 className="text-sm font-semibold text-primary">Eventos de {fmtData(ultimo)}</h3>
          <Tabela linhas={doUltimo} />
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Período de</span><CampoData className="h-9 w-40" valor={de} alterar={setDe} /></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">até</span><CampoData className="h-9 w-40" valor={ate} alterar={setAte} /></label>
        <Chips legenda="Tipo" opcoes={[...new Set([...TIPOS_EVENTO, ...lista.map((e) => e.tipo)])]} valor={tipos} onChange={setTipos} />
        {lista.some((e) => e.estado) && <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Estado</span><select aria-label="Estado do evento" className="h-9 rounded-md border bg-background px-2" value={estado} onChange={(e) => setEstado(e.target.value)}><option>Vigentes</option><option>Substituído</option><option>Todos</option></select></label>}
        <Chips legenda="Fundo" opcoes={opFundos} valor={fs} onChange={setFs} />
        <span className="text-xs text-muted-foreground">{fmtQtd(linhas.length)} de {fmtQtd(lista.length)}</span>
      </div>
      <Tabela linhas={linhas} />
    </section>
  );
}
