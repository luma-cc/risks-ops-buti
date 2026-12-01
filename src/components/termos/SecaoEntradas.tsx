import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { rotuloStatusPlural, DICA_STATUS, STATUS_PADRAO, ordenarStatus, TAM_PAGINA_ENTRADAS, filtrarEntradas, fmtData, fmtPreco, fmtQtd, nomeArquivoTermos, tabelaEntradas, type Entradas } from "@/lib/termos";
import { BotaoExcel } from "./BotaoExcel";
import { Chips, Selo } from "./Chips";
import { SeloLegado } from "./Legado";
import type { MarcaLegado } from "@/lib/termos-legado";

const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary-foreground whitespace-nowrap";
const td = "px-3 py-1.5 whitespace-nowrap";
const INFERIDO = "Status inferido: sem registro do ADM para esta entrada";

export function SecaoEntradas({ en, dataRef, fundos, marcas }: { en: Entradas; dataRef: string; fundos: string[]; marcas?: Map<string, MarcaLegado> | undefined }) {
  const [ativo, setAtivo] = useState("");
  const [fs, setFs] = useState<string[]>([]);
  const [status, setStatus] = useState<string[]>(STATUS_PADRAO);
  const [pag, setPag] = useState(0);
  const lista = en.entradas ?? [];
  const ordem = en.ordem_status ?? [];
  const opStatus = ordenarStatus([...new Set([...Object.keys(en.por_status ?? {}), ...lista.map((e) => e.status)])], ordem);
  const resumo = ordenarStatus(Object.keys(en.por_status ?? {}), ordem);
  const opFundos = [...new Set([...fundos, ...lista.map((e) => e.fundo)])];
  const linhas = useMemo(() => filtrarEntradas(lista, { ativo, fundos: fs, status }, ordem), [lista, ativo, fs, status, ordem]);
  const paginas = Math.max(1, Math.ceil(linhas.length / TAM_PAGINA_ENTRADAS));
  const p = Math.min(pag, paginas - 1);
  const visiveis = linhas.slice(p * TAM_PAGINA_ENTRADAS, (p + 1) * TAM_PAGINA_ENTRADAS);
  const mudar = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPag(0); };
  return (
    <section className="space-y-4" aria-label="Base de entradas">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <BotaoExcel montar={() => tabelaEntradas(linhas)} arquivo={nomeArquivoTermos("Entradas", dataRef)} />
      </div>
      <div className="flex flex-wrap gap-2">{resumo.map((s) => (
        <div key={s} className="rounded-lg border bg-card px-3 py-2"><div className="flex items-center gap-1 text-xs text-muted-foreground">{rotuloStatusPlural(s)}{DICA_STATUS[s] && <Dica texto={DICA_STATUS[s]!} />}</div><div className="font-display text-lg font-semibold text-primary tabular-nums">{fmtQtd(en.por_status?.[s])}</div></div>
      ))}</div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Ativo</span><Input className="h-9 w-32" value={ativo} onChange={(e) => mudar(setAtivo)(e.target.value)} placeholder="Buscar" /></label>
        <Chips legenda="Fundo" opcoes={opFundos} valor={fs} onChange={mudar(setFs)} />
        <Chips legenda="Status" opcoes={opStatus} valor={status} onChange={mudar(setStatus)} rotulo={rotuloStatusPlural} />
        <span className="text-xs text-muted-foreground">{fmtQtd(linhas.length)} de {fmtQtd(lista.length)}</span>
      </div>
      <div className="max-w-full overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-primary"><tr>{["Data da operação", "Fundo", "Ativo", "Vencimento"].map((c) => <th key={c} className={th}>{c}</th>)}
            {["Qtd", "Qtd aberta", "Preço termo", "Preço à vista"].map((c) => <th key={c} className={`${th} text-right`}>{c}</th>)}
            {["Status", "Data do evento"].map((c) => <th key={c} className={th}>{c}</th>)}</tr></thead>
          <tbody>{visiveis.map((e) => (
            <tr key={e.id} className="border-t">
              <td className={td}>{fmtData(e.data_operacao)}</td><td className={td}>{e.fundo}</td><td className={`${td} font-medium`}>{e.ativo}</td><td className={td}>{fmtData(e.vencimento)}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtQtd(e.qtd)}</td><td className={`${td} text-right tabular-nums`}>{fmtQtd(e.qtd_aberta)}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtPreco(e.preco_termo)}</td><td className={`${td} text-right tabular-nums`}>{fmtPreco(e.preco_spot)}</td>
              <td className={td}><div className="flex items-center gap-1.5"><Selo forte={e.status.startsWith("Aberto")}>{e.status}</Selo>{DICA_STATUS[e.status] && <Dica texto={DICA_STATUS[e.status]!} />}
                {marcas && <SeloLegado m={marcas.get(e.id) ?? null} />}{e.status_fonte === "inferido" && <Tooltip><TooltipTrigger aria-label={INFERIDO}><Info className="h-3.5 w-3.5 text-muted-foreground" /></TooltipTrigger><TooltipContent>{INFERIDO}</TooltipContent></Tooltip>}</div></td>
              <td className={td}>{fmtData(e.data_evento)}</td>
            </tr>
          ))}</tbody>
        </table>
        {!linhas.length && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma entrada com esses filtros.</p>}
      </div>
      {paginas > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={p === 0} onClick={() => setPag(p - 1)}>Anterior</Button>
          <span className="text-muted-foreground">Página {p + 1} de {paginas}</span>
          <Button size="sm" variant="outline" disabled={p >= paginas - 1} onClick={() => setPag(p + 1)}>Próxima</Button>
        </div>
      )}
    </section>
  );
}

const Dica = ({ texto }: { texto: string }) => <Tooltip><TooltipTrigger aria-label={texto}><Info className="h-3.5 w-3.5 text-muted-foreground" /></TooltipTrigger><TooltipContent>{texto}</TooltipContent></Tooltip>;
