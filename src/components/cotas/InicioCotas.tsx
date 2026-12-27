import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, History } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CabecalhoCotas, useAcessoCotas } from "./AcessoCotas";
import { AcoesCotas } from "./AcoesCotas";
import { cotaFormatada, dinheiroCotas, instanteCotas, percentualCotas, SeletorVisao, SeloCotas } from "./ControlesCotas";
import { consultarCotas } from "@/lib/cotas-serie.functions";
import { alertasVersao, linhasDia, type VersaoCotas } from "@/lib/cotas-importacao";
import { consultarCalendarioCotas } from "@/lib/cotas-calendario.functions";
import { agruparNaoImportados } from "@/lib/cotas-arquivos";
import { dataValida, hojeSaoPaulo, isoParaBr, ultimoDiaUtil } from "@/lib/cotas";

export function InicioCotas() {
  const a = useAcessoCotas(), consultar = useServerFn(consultarCotas);
  const [incluirEncerrados, setIncluirEncerrados] = useState(false);
  const [escolhida, setData] = useState(""), [visao, setVisao] = useState("Todas");
  const [detalhe, setDetalhe] = useState<VersaoCotas | null>(null);
  const calendarioFn = useServerFn(consultarCalendarioCotas);
  const calendario = useQuery({ queryKey: ["cotas", "calendario"], queryFn: () => calendarioFn() });
  const data = escolhida || ultimoDiaUtil(hojeSaoPaulo(), calendario.data ?? []);
  const anterior = ultimoDiaUtil(dataValida(data) ? data : hojeSaoPaulo(), calendario.data ?? []);
  const serie = useQuery({ queryKey: ["cotas", "serie", data, anterior], enabled: dataValida(data) && !!calendario.data, queryFn: () => consultar({ data: { inicio: anterior, fim: data } }) });
  const linhas = linhasDia((serie.data?.fundos ?? []).filter(f => incluirEncerrados || !f.encerramento), serie.data?.versoes ?? [], data, visao, serie.data?.feriados ?? []);
  const ultimaSync = serie.data?.sincronizacoes.find((s) => s.data === data);
  const naoImportados = agruparNaoImportados(ultimaSync?.resultados);
  const headers = ["Fundo", "Visão Butiá", "Status", "Cota", "Δ cota (%)", "PL (R$)", "Δ PL (%)", "A emitir (XML)", "A resgatar (XML)", "Alertas"];
  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas titulo="Início" subtitulo={dataValida(data) ? `Posição em ${isoParaBr(data)}` : "Selecione uma data válida"} />
    <div className="mb-5 flex flex-wrap items-end gap-4"><div className="space-y-1"><Label htmlFor="cotas-data" className="text-xs text-muted-foreground">Data da posição</Label><Input id="cotas-data" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div><SeletorVisao valor={visao} alterar={setVisao} /><div className="flex items-center gap-2"><Switch id="cotas-encerrados" checked={incluirEncerrados} onCheckedChange={setIncluirEncerrados} /><Label htmlFor="cotas-encerrados">Incluir encerrados</Label></div></div>
    {a?.papel === "admin" && dataValida(data) && <AcoesCotas key={data} data={data} visao={visao} />}
    {ultimaSync && <div className="mb-4 text-xs text-muted-foreground"><p>Última sincronização: {instanteCotas(ultimaSync.ultima_em)}</p>{naoImportados.grupos.length + naoImportados.atencao.length > 0 && <details className="mt-2"><summary>Arquivos não importados</summary><ul className="mt-2 space-y-1">{naoImportados.grupos.map((g) => <li key={g.tipo}>{g.quantidade} arquivos {g.tipo} de carteira do administrador — formato não utilizado</li>)}{naoImportados.atencao.map((r, i) => <li key={`${r.arquivo}/${i}`}>{r.arquivo} — {r.motivo}</li>)}</ul></details>}</div>}
    {calendario.isError && <p role="alert" className="text-destructive">Não foi possível carregar o calendário. <Button variant="link" onClick={() => void calendario.refetch()}>Tentar novamente</Button></p>}
    {serie.isPending && <p className="py-6 text-sm text-muted-foreground">Carregando posições...</p>}
    {serie.isError && <p role="alert" className="py-4 text-sm text-destructive">Não foi possível carregar as posições. <Button variant="link" onClick={() => void serie.refetch()}>Tentar novamente</Button></p>}
    {serie.data && <>
      <div className="mb-6 grid grid-cols-3 divide-x border-b pb-5">{["Recebido", "Com alerta", "Pendente"].map((s, i) => <div key={s} className="px-3 first:pl-0"><p className="text-xs text-muted-foreground">{["Recebidos", "Com alerta", "Pendentes"][i]}</p><p className={`mt-1 font-display text-3xl font-bold ${s === "Com alerta" ? "text-warning-foreground" : "text-primary"}`}>{linhas.filter((r) => r.status === s).length}</p></div>)}</div>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-xs tabular-nums"><thead className="bg-primary text-primary-foreground"><tr>{headers.map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-3 ${i > 2 && i < 9 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{linhas.map((r) => <tr key={r.fundo.id} className="border-t hover:bg-muted/40"><td className="whitespace-nowrap px-3 py-3 font-medium">{r.fundo.cod_carteira}{r.atual && r.atual.versao > 1 && <Button variant="link" className="mt-1 flex h-auto p-0 text-xs" onClick={() => setDetalhe(r.atual ?? null)}><History className="mr-1 h-3 w-3" />reenviado · {instanteCotas(r.atual.importado_em)}</Button>}</td><td className="whitespace-nowrap px-3 py-3">{r.fundo.visao_butia}</td><td className="px-3 py-3"><SeloCotas status={r.status} /></td><td className="px-3 py-3 text-right">{cotaFormatada(r.atual?.valorcota)}</td><td className="px-3 py-3 text-right" title={r.variacaoCota === null ? "Sem cota no dia útil anterior ou base igual a zero." : undefined}>{percentualCotas(r.variacaoCota)}</td><td className="whitespace-nowrap px-3 py-3 text-right">{dinheiroCotas(r.atual?.patliq)}</td><td className="px-3 py-3 text-right" title={r.variacaoPl === null ? "Sem PL no dia útil anterior ou base igual a zero." : undefined}>{percentualCotas(r.variacaoPl)}</td><td className="whitespace-nowrap px-3 py-3 text-right">{dinheiroCotas(r.atual?.vlcotasemitir)}</td><td className="whitespace-nowrap px-3 py-3 text-right">{dinheiroCotas(r.atual?.vlcotasresgatar)}</td><td className="px-3 py-3">{r.atual && alertasVersao(r.atual).length > 0 ? <Button variant="ghost" size="icon" title={`Ver alertas de ${r.fundo.cod_carteira}`} aria-label={`Ver alertas de ${r.fundo.cod_carteira}`} onClick={() => setDetalhe(r.atual ?? null)}><AlertTriangle className="h-4 w-4 text-warning-foreground" /></Button> : "—"}</td></tr>)}</tbody></table></div>
    </>}
    <Dialog open={!!detalhe} onOpenChange={(v) => { if (!v) setDetalhe(null); }}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{detalhe?.nome}</DialogTitle></DialogHeader>{detalhe && <div className="space-y-4 text-sm"><p className="text-muted-foreground">{isoParaBr(detalhe.data)} · Versão {detalhe.versao} · Importado em {instanteCotas(detalhe.importado_em)}</p>{alertasVersao(detalhe).map((al) => <div key={al.codigo} className="border-l-2 border-warning pl-3"><p>{al.mensagem}</p>{al.diferenca && <p className="mt-1 text-xs text-muted-foreground">Diferença: R$ {dinheiroCotas(Number(al.diferenca))} · Tolerância: R$ {dinheiroCotas(Number(al.tolerancia))}</p>}</div>)}{detalhe.versao > 1 && <div><h3 className="mb-2 font-semibold">Histórico de reenvios</h3>{serie.data?.versoes.filter((v) => v.data === detalhe.data && v.fundo_id === detalhe.fundo_id).map((v) => <p key={v.id}>Versão {v.versao} · {instanteCotas(v.importado_em)} · {v.origem === "manual" ? "Envio manual" : "SharePoint"}</p>)}</div>}</div>}</DialogContent></Dialog>
  </div>;
}
