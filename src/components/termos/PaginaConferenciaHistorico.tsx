import { useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contarConferencia, csvConferencia, RESULTADOS_HISTORICO } from "@/lib/termos-eventos";
import { fmtData, fmtQtd } from "@/lib/termos";
import { useDadosAdm } from "./dadosAdm";
import { CabecalhoTermos, Th, Selo } from "./Cabecalho";
import { CampoData } from "./CampoData";
import { aceiteDe, filtrarAceite, marcaLegado, type FiltroAceite } from "@/lib/termos-legado";
import { AceiteLegado, SeletorAceite, SeloLegado } from "./Legado";
import type { ConferenciaHistorico } from "@/lib/termos-eventos";

export function baixarCSV(texto: string, arquivo: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = arquivo; a.click(); URL.revokeObjectURL(url);
}
export function PaginaConferenciaHistorico() {
  const d = useDadosAdm(); const [resultado, setResultado] = useState(""); const [busca, setBusca] = useState("");
  const [de, setDe] = useState(""); const [ate, setAte] = useState(""); const [corretora, setCorretora] = useState(""); const [pagina, setPagina] = useState(0);
  const [situacao, setSituacao] = useState<FiltroAceite>("pendentes");
  const todas = d.processamento?.conferencia ?? [];
  const dataC = (c: ConferenciaHistorico) => (c.snapshot ?? c.historico)?.data ?? "";
  const marca = (c: ConferenciaHistorico) => marcaLegado(dataC(c), d.corte, !!c.snapshot);
  const fora = (c: ConferenciaHistorico) => c.resultado !== "Confere" && (marca(c) === "pre-app" || !!aceiteDe(d.aceites, "conferencia", c.id, dataC(c)));
  const cs = filtrarAceite(todas, situacao, fora);
  const linhas = useMemo(() => cs.filter((c) => {
    const e = c.snapshot ?? c.historico, data = e?.data ?? "";
    return (!resultado || resultado === c.resultado) && (!de || data >= de) && (!ate || data <= ate) && (!corretora || String(e?.corretora) === corretora) && `${e?.ativo ?? ""} ${e?.contrato ?? ""} ${c.historico?.contrato ?? ""}`.toLowerCase().includes(busca.toLowerCase());
  }), [cs, resultado, de, ate, corretora, busca]);
  const contagem = contarConferencia(todas.filter((c) => !fora(c))); const paginas = Math.max(1, Math.ceil(linhas.length / 100)); const pag = Math.min(pagina, paginas - 1);
  return <div className="space-y-6 px-4 py-6 sm:px-6">
    <CabecalhoTermos titulo="Conferência do histórico" sub={`Snapshots desde ${fmtData(d.processamento?.primeiraData)} · Originais e versões substituídas preservados.`} />
    {!d.pronto ? <p role="status">{d.erro ? "Não foi possível carregar a conferência." : "Conferindo os snapshots…"}</p> : <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">{RESULTADOS_HISTORICO.map((r) => <div key={r} className="border-b pb-3"><p className="text-xs text-muted-foreground">{r}</p><p className="text-2xl font-semibold tabular-nums text-primary">{contagem[r] ?? 0}</p></div>)}</div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs text-muted-foreground">Resultado<select aria-label="Resultado" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={resultado} onChange={(e) => { setResultado(e.target.value); setPagina(0); }}><option value="">Todos</option>{RESULTADOS_HISTORICO.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label className="space-y-1 text-xs text-muted-foreground">De<CampoData valor={de} alterar={(v) => { setDe(v); setPagina(0); }} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Até<CampoData valor={ate} alterar={(v) => { setAte(v); setPagina(0); }} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Corretora<select aria-label="Corretora" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={corretora} onChange={(e) => { setCorretora(e.target.value); setPagina(0); }}><option value="">Todas</option>{[...new Set(cs.map((c) => String((c.snapshot ?? c.historico)?.corretora ?? "")))].sort().map((c) => <option key={c}>{c}</option>)}</select></label>
        <SeletorAceite valor={situacao} alterar={(v) => { setSituacao(v); setPagina(0); }} aceitos={todas.filter(fora).length} />
        <Input aria-label="Buscar ativo ou contrato" className="w-56" placeholder="Ativo ou contrato" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(0); }} />
        <Button variant="outline" onClick={() => baixarCSV(csvConferencia(linhas), `Termos_Conferencia_${d.emAberto?.data_ref ?? ""}.csv`)}><Download className="size-4" />Exportar CSV</Button>
        <Button variant="outline" onClick={() => void d.reprocessar()}><RefreshCw className="size-4" />Reprocessar</Button>
      </div>
      <p className="text-sm text-muted-foreground">{linhas.length} registros · {cs.filter((c) => c.estado === "Substituído").length} históricos substituídos</p>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Data histórico", "Tipo histórico", "Qtd histórico", "Data evento snapshot", "Tipo snapshot", "Qtd snapshot", "Ativo", "Vencimento", "Corretora", "Contrato", "Resultado", "Estado", "Legado"]} /><tbody>{linhas.slice(pag * 100, (pag + 1) * 100).map((c) => { const e = c.snapshot ?? c.historico; return <tr key={c.id} className="border-t align-top">
        <td className="whitespace-nowrap px-3 py-2">{fmtData(c.historico?.data)}</td><td className="px-3 py-2">{c.historico?.tipo ?? "—"}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(c.historico?.qtd)}</td>
        <td className="whitespace-nowrap px-3 py-2" title={`Snapshot anterior: ${fmtData(c.snapshot?.data_anterior)}; snapshot do evento: ${fmtData(c.snapshot?.data_snapshot)}`}>{fmtData(c.snapshot?.data ?? c.troca?.data)}</td><td className="px-3 py-2">{c.troca ? "Troca de ticker (renumeração)" : c.snapshot?.tipo ?? "—"}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(c.snapshot?.qtd)}</td>
        <td className="px-3 py-2">{e?.ativo}</td><td className="whitespace-nowrap px-3 py-2">{fmtData(e?.vencimento)}</td><td className="px-3 py-2">{e?.corretora}</td><td className="px-3 py-2">{e?.contrato || "—"}</td><td className="px-3 py-2">{c.resultado}{c.quantidade_diferente && <p className="text-xs text-destructive">Quantidade diferente</p>}</td><td className="px-3 py-2"><Selo t={c.estado} /></td><td className="px-3 py-2"><SeloLegado m={marca(c)} />{c.resultado !== "Confere" && marca(c) !== "pre-app" && <AceiteLegado lista="conferencia" chave={c.id} aceite={aceiteDe(d.aceites, "conferencia", c.id, dataC(c))} />}</td>
      </tr>; })}{!linhas.length && <tr><td colSpan={13} className="p-6 text-center text-muted-foreground">Nenhum registro neste filtro.</td></tr>}</tbody></table></div>
      <div className="flex items-center justify-end gap-3 text-sm"><Button variant="outline" size="sm" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</Button>{pag + 1} / {paginas}<Button variant="outline" size="sm" disabled={pag + 1 >= paginas} onClick={() => setPagina(pag + 1)}>Próxima</Button></div>
    </>}
  </div>;
}