import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CabecalhoCotas } from "./AcessoCotas";
import { dinheiroCotas, SeletorVisao } from "./ControlesCotas";
import { consultarExtratoCotas } from "@/lib/cotas-extrato.functions";
import { csvExtrato, dataHoraExtrato, resumoExtrato, type BlocoExtrato } from "@/lib/cotas-extrato";
import { dataValida, isoParaBr } from "@/lib/cotas";
import { downloadBlob } from "@/lib/download";

export function ExtratoCotas() {
  const consultar = useServerFn(consultarExtratoCotas);
  const [data, setData] = useState(""), [visao, setVisao] = useState("Todas"), [detalhe, setDetalhe] = useState<BlocoExtrato | null>(null);
  const q = useQuery({ queryKey: ["cotas", "extrato", data], enabled: !data || dataValida(data), queryFn: () => consultar({ data: data ? { data } : {} }) });
  const selecionada = data || q.data?.data || "";
  const linhas = (q.data?.fundos ?? []).filter((f) => visao === "Todas" || f.visao_butia === visao).map((f) => { const b = q.data?.blocos.find((b) => b.cnpj === f.cnpj); return { f, b, r: b ? resumoExtrato(b) : null }; });
  function exportar() {
    const tabela: unknown[][] = [["Data", "Fundo", "Visão Butiá", "Aplicações", "Resgates", "Outros", "Saldo final", "Nº de linhas", "Arquivo", "Pasta"]];
    for (const { f, b, r } of linhas) tabela.push([selecionada, f.cod_carteira, f.visao_butia, r?.aplicacoes, r?.resgates, r?.outros, r?.saldo, r?.quantidade, b?.arquivo, b?.pasta]);
    downloadBlob(new Blob([csvExtrato(tabela)], { type: "text/csv;charset=utf-8" }), `Extrato_${visao.replace(/\s/g, "_")}_${selecionada}.csv`);
  }
  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas titulo="Extrato" subtitulo={selecionada ? `Movimentações em ${isoParaBr(selecionada)}` : "Sem extrato"} />
    {q.data?.exportadoEm && <div className="mb-4 rounded-md border bg-muted/30 px-4 py-3 text-sm" role="status">
      Extrato cob {q.data.dataCob ? isoParaBr(q.data.dataCob).slice(0, 5) : "—"} · exportado em {dataHoraExtrato(q.data.exportadoEm)} · D0 parcial (não considerado)
      <span className="ml-2 text-xs text-muted-foreground">{q.data.arquivo}</span>
    </div>}
    {q.data?.cobAusente && <p role="alert" className="mb-4 text-sm text-destructive">D-1 ausente no último arquivo carregado.</p>}
    {!q.data?.cobAusente && q.data?.cobIncompleta && <p role="alert" className="mb-4 text-sm text-destructive">D-1 incompleto no último arquivo: sem lançamentos para {q.data.cobAusentes.join(", ")}.</p>}
    {selecionada && selecionada === q.data?.d0 && <p role="alert" className="mb-4 text-sm text-destructive">D0 parcial: extrato incompleto</p>}
    <div className="mb-5 flex flex-wrap items-end gap-4"><div className="space-y-1"><Label htmlFor="extrato-data" className="text-xs text-muted-foreground">Data de competência (D-1 por padrão)</Label><Input id="extrato-data" type="date" value={selecionada} onChange={(e) => setData(e.target.value)} /></div><SeletorVisao valor={visao} alterar={setVisao} /><Button variant="outline" disabled={!q.data || !selecionada || q.isFetching} onClick={exportar}><Download className="mr-2 h-4 w-4" />Exportar CSV</Button></div>
    {q.isPending && <p className="py-6 text-sm text-muted-foreground">Carregando extrato...</p>}
    {q.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar o extrato. <Button variant="link" onClick={() => void q.refetch()}>Tentar novamente</Button></p>}
    {q.data && <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm tabular-nums"><thead className="bg-primary text-primary-foreground"><tr>{["Fundo", "Aplicações", "Resgates", "Outros", "Saldo final do dia", "Nº de linhas", "Arquivo de origem"].map((h, i) => <th key={h} className={`px-3 py-3 whitespace-nowrap ${i > 0 && i < 6 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{linhas.map(({ f, b, r }) => <tr key={f.id} className="border-t hover:bg-muted/40"><td className="px-3 py-3 whitespace-nowrap">{b ? <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setDetalhe(b)}>{f.cod_carteira}</Button> : f.cod_carteira}</td>{r ? <>{[r.aplicacoes, r.resgates, r.outros, r.saldo].map((v, i) => <td key={i} className="px-3 py-3 text-right whitespace-nowrap">{dinheiroCotas(v)}</td>)}<td className="px-3 py-3 text-right">{r.quantidade}</td><td className="px-3 py-3 break-all" title={b?.pasta}>{b?.arquivo}</td></> : <td colSpan={6} className="px-3 py-3 text-muted-foreground">Sem extrato</td>}</tr>)}</tbody></table></div>}
    <Dialog open={!!detalhe} onOpenChange={(v) => { if (!v) setDetalhe(null); }}><DialogContent className="max-h-[85vh] max-w-5xl overflow-y-auto"><DialogHeader><DialogTitle>{detalhe?.linhas[0]?.nome ?? "Detalhe do extrato"}</DialogTitle></DialogHeader>{detalhe && <><p className="text-xs text-muted-foreground">{isoParaBr(detalhe.data)} · {detalhe.pasta} · {detalhe.arquivo}</p><div className="overflow-x-auto"><table className="w-full text-xs tabular-nums"><thead><tr>{["Nome", "Conta", "Estrutura", "CNPJ", "Código CVM", "Data", "Lançamento", "Tipo", "Financeiro", "Saldo"].map((h) => <th key={h} className="p-2 text-left whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{detalhe.linhas.map((l, i) => <tr key={i} className="border-t">{[l.nome, l.conta, l.estrutura, l.cnpj, l.codigoCvm, isoParaBr(l.data), l.lancamento, l.tipo, dinheiroCotas(Number(l.financeiro)), dinheiroCotas(Number(l.saldo))].map((v, j) => <td key={j} className="p-2">{v}</td>)}</tr>)}</tbody></table></div></>}</DialogContent></Dialog>
  </div>;
}
