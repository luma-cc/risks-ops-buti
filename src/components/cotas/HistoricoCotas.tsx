import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CabecalhoCotas } from "./AcessoCotas";
import { PainelIndices } from "./PainelIndices";
import { SeletorVisao, percentualCotas } from "./ControlesCotas";
import { consultarHistoricoCotas, exportarLoteHistorico } from "@/lib/cotas-historico.functions";
import { CAMPOS_INDICES, NOMES_INDICES, TAM_PAGINA_HIST, type LinhaHist, type LinhaIndice, type ConsultaHist } from "@/lib/cotas-historico";
import { dataValida, hojeSaoPaulo, isoParaBr } from "@/lib/cotas";
import { csvExtrato } from "@/lib/cotas-extrato";
import { downloadBlob } from "@/lib/download";

const numero = (v: number | null, casas = 2) => v === null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
type AbaHist = "fundos" | "indices" | "divergencias";
const COLUNAS_HIST = ["Data", "Fundo", "Cota", "Δ cota %", "Qtd cotas", "PL", "Captação", "Resgate", "Origem"];
const COLUNAS_DIVERGENCIAS = ["Data", "Fundo", "Cota Excel", "Cota XML", "Δ Cota", "Qtd Excel", "Qtd XML", "Δ Qtd cotas", "PL Excel", "PL XML", "Δ PL"];
const valoresHist = (h: ConsultaHist) => [h.data, h.cod_carteira, h.cota, h.delta_cota, h.qtd_cotas, h.pl, h.captacao, h.resgate, h.origem];
const valoresDivergencia = (h: ConsultaHist) => [h.data, h.cod_carteira, h.excel_cota, h.cota, h.diferenca_cota, h.excel_qtd_cotas, h.qtd_cotas, h.diferenca_qtd_cotas, h.excel_pl, h.pl, h.diferenca_pl];

export function HistoricoCotas() {
  const consultar = useServerFn(consultarHistoricoCotas), lote = useServerFn(exportarLoteHistorico);
  const [inicio, setInicio] = useState("2014-06-23"), [fim, setFim] = useState(hojeSaoPaulo);
  const [incluirEncerrados, setIncluirEncerrados] = useState(false);
  const [fundo, setFundo] = useState("Todos"), [visao, setVisao] = useState("Todas");
  const [aba, setAba] = useState<AbaHist>("fundos"), [pagina, setPagina] = useState(0);
  const [ocupado, setOcupado] = useState(false), [mensagem, setMensagem] = useState(""), [progresso, setProgresso] = useState("");
  const valido = dataValida(inicio) && dataValida(fim) && inicio <= fim;
  const q = useQuery({ queryKey: ["cotas", "historico", inicio, fim, fundo, visao, pagina, aba], enabled: valido, queryFn: () => consultar({ data: { inicio, fim, fundo, visao, pagina, aba } }) });
  const total = q.data?.total ?? 0, paginas = Math.max(1, Math.ceil(total / TAM_PAGINA_HIST));
  const fundos = q.data?.fundos ?? [];
  function mudarAba(valor: string) { if (valor === "fundos" || valor === "indices" || valor === "divergencias") { setAba(valor); setPagina(0); } }
  async function exportar(xlsx: boolean) {
    setOcupado(true); setMensagem(""); setProgresso("Gerando...");
    try {
      const codigos = fundos.filter((f) => (fundo === "Todos" || f.cod_carteira === fundo) && (visao === "Todas" || f.visao_butia === visao)).map((f) => f.cod_carteira);
      const hist: LinhaHist[] = [], indices: LinhaIndice[] = [], consulta: ConsultaHist[] = [];
      const tipos = xlsx ? ["hist", "indices"] as const : [aba === "indices" ? "indices" : aba === "divergencias" ? "divergencias" : "csv"] as const;
      for (const tipo of tipos) {
        for (let p = 0; ; p++) {
          const r = await lote({ data: { inicio, fim, pagina: p, tipo, codigos } });
          hist.push(...r.hist); indices.push(...r.indices); consulta.push(...r.consulta);
          const quantidade = r.hist.length + r.indices.length + r.consulta.length;
          setProgresso(`Gerando... ${(hist.length + indices.length + consulta.length).toLocaleString("pt-BR")} registros`);
          if (quantidade < 500) break;
        }
      }
      if (xlsx) {
        const { baixarHistExcel } = await import("@/lib/cotas-historico-excel");
        const ausentes = await baixarHistExcel(fundos, hist, indices, inicio, fim);
        if (ausentes.length) setMensagem(`CNPJ ausente no cadastro: ${ausentes.join(", ")}. As células ficaram em branco.`);
      } else {
        const rows: unknown[][] = aba === "indices" ? [["Data", ...NOMES_INDICES], ...indices.map((i) => [i.data, ...CAMPOS_INDICES.map((k) => i[k])])] : [aba === "divergencias" ? COLUNAS_DIVERGENCIAS : COLUNAS_HIST, ...consulta.map(aba === "divergencias" ? valoresDivergencia : valoresHist)];
        downloadBlob(new Blob([csvExtrato(rows)], { type: "text/csv;charset=utf-8" }), `Historico_${aba}_${inicio}_${fim}.csv`);
      }
    } catch { setMensagem("Não foi possível gerar o arquivo. Tente novamente."); }
    finally { setOcupado(false); setProgresso(""); }
  }
  const headers = aba === "indices" ? ["Data", ...NOMES_INDICES] : aba === "divergencias" ? COLUNAS_DIVERGENCIAS : COLUNAS_HIST;
  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas titulo="Histórico" />
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-56 space-y-1"><Label className="text-xs text-muted-foreground">Fundo</Label><Select value={fundo} disabled={ocupado || aba === "indices"} onValueChange={(v) => { setFundo(v); setPagina(0); }}><SelectTrigger aria-label="Fundo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Todos">Todos</SelectItem>{fundos.filter(f => incluirEncerrados || f.ativo).map((f) => <SelectItem key={f.cod_carteira} value={f.cod_carteira}>{f.cod_carteira}{!f.ativo ? " · encerrado" : ""}</SelectItem>)}</SelectContent></Select></div>
      <div className="flex items-center gap-2"><Switch id="hist-encerrados" checked={incluirEncerrados} onCheckedChange={v => { setIncluirEncerrados(v); if (!v && fundos.some(f => f.cod_carteira === fundo && !f.ativo)) { setFundo("Todos"); setPagina(0); } }} /><Label htmlFor="hist-encerrados">Incluir encerrados</Label></div>
      <SeletorVisao valor={visao} disabled={ocupado || aba === "indices"} alterar={(v) => { setVisao(v); setFundo("Todos"); setPagina(0); }} />
      <div className="space-y-1"><Label htmlFor="hist-inicio" className="text-xs text-muted-foreground">Data inicial</Label><Input id="hist-inicio" type="date" value={inicio} disabled={ocupado} onChange={(e) => { setInicio(e.target.value); setPagina(0); }} /></div>
      <div className="space-y-1"><Label htmlFor="hist-fim" className="text-xs text-muted-foreground">Data final</Label><Input id="hist-fim" type="date" value={fim} disabled={ocupado} onChange={(e) => { setFim(e.target.value); setPagina(0); }} /></div>
      <Button variant="outline" disabled={ocupado || !q.data || !valido || q.isFetching} onClick={() => void exportar(false)}><Download className="mr-2 h-4 w-4" />Exportar CSV</Button>
      <Button disabled={ocupado || !q.data || !valido || q.isFetching} title="Todos os fundos, no período selecionado" onClick={() => void exportar(true)}><Download className="mr-2 h-4 w-4" />EXPORTAR HIST</Button>
    </div>
    {progresso && <p role="status" className="mb-4 text-sm text-muted-foreground">{progresso}</p>}
    {mensagem && <p role="alert" className="mb-4 text-sm text-warning-foreground">{mensagem}</p>}
    {!valido && <p role="alert" className="mb-4 text-sm text-destructive">Informe um período válido.</p>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
      <Tabs value={aba} onValueChange={mudarAba}><TabsList><TabsTrigger value="fundos" disabled={ocupado}>Fundos</TabsTrigger><TabsTrigger value="indices" disabled={ocupado}>Índices</TabsTrigger><TabsTrigger value="divergencias" disabled={ocupado}>Divergências</TabsTrigger></TabsList></Tabs>
      <Button variant="ghost" disabled={ocupado} className="h-auto gap-2 text-sm text-warning-foreground" onClick={() => mudarAba("divergencias")}><AlertTriangle className="h-4 w-4" />Divergências Excel x XML: {q.data?.divergencias.toLocaleString("pt-BR") ?? "—"}</Button>
    </div>
    {aba === "indices" && <PainelIndices />}
    {q.isPending && valido && <p className="py-6 text-sm text-muted-foreground">Carregando histórico...</p>}
    {q.isError && <p role="alert" className="py-4 text-sm text-destructive">Não foi possível carregar o histórico. <Button variant="link" onClick={() => void q.refetch()}>Tentar novamente</Button></p>}
    {q.data && valido && <>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-xs tabular-nums"><thead className="bg-primary text-primary-foreground"><tr>{headers.map((h, i) => <th key={h} className={`whitespace-nowrap px-3 py-3 ${i > (aba === "indices" ? 0 : 1) && h !== "Origem" ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>
        {aba === "indices" ? q.data.indices.map((i) => <tr key={i.data} className="border-t hover:bg-muted/40"><td className="whitespace-nowrap px-3 py-3">{isoParaBr(i.data)}</td>{CAMPOS_INDICES.map((k) => <td key={k} className="whitespace-nowrap px-3 py-3 text-right">{numero(i[k], 7)}</td>)}</tr>) : q.data.linhas.map((h) => <tr key={`${h.data}/${h.cod_carteira}`} className="border-t hover:bg-muted/40">
          <td className="whitespace-nowrap px-3 py-3">{h.data ? isoParaBr(h.data) : "—"}</td><td className="whitespace-nowrap px-3 py-3 font-medium">{h.cod_carteira}</td>
          {aba === "divergencias" ? [h.excel_cota, h.cota, h.diferenca_cota, h.excel_qtd_cotas, h.qtd_cotas, h.diferenca_qtd_cotas, h.excel_pl, h.pl, h.diferenca_pl].map((v, i) => <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{numero(v, i < 6 ? 7 : 2)}</td>) : <><td className="px-3 py-3 text-right">{numero(h.cota, 7)}</td><td className="px-3 py-3 text-right">{percentualCotas(h.delta_cota)}</td>{[h.qtd_cotas, h.pl, h.captacao, h.resgate].map((v, i) => <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{numero(v, i === 0 ? 7 : 2)}</td>)}<td className="whitespace-nowrap px-3 py-3" title={h.xml_versao ? `Versão ${h.xml_versao}` : undefined}>{h.origem}</td></>}
        </tr>)}
        {total === 0 && <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-muted-foreground">Nenhum registro no filtro selecionado.</td></tr>}
      </tbody></table></div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"><p>{total.toLocaleString("pt-BR")} registros · Página {pagina + 1} de {paginas}</p><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Página anterior" title="Página anterior" disabled={pagina === 0 || q.isFetching || ocupado} onClick={() => setPagina((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Próxima página" title="Próxima página" disabled={pagina + 1 >= paginas || q.isFetching || ocupado} onClick={() => setPagina((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div>
    </>}
  </div>;
}