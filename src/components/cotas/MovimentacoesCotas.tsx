import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { listarCadastro } from "@/lib/cadastro.functions";
import { opcoesFundosCadastro } from "@/lib/cadastro";
import { visaoDoFundo } from "@/lib/cotas-fundos";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CabecalhoCotas } from "./AcessoCotas";
import { BarrasLiquida, GraficoAum, GraficoFluxo } from "./MovimentacoesGraficos";
import { dataValida, hojeSaoPaulo, isoParaBr } from "@/lib/cotas";
import { csvExtrato } from "@/lib/cotas-extrato";
import { downloadBlob } from "@/lib/download";
import { AVISO_DERIVADO, SEM_DISTRIBUIDOR, formatoMi, lerMovimentos, lotesMov, montarDetalhe, montarSerie, nomeCategoria, periodoAtalho, somar, topComOutros, variacaoAnual, type AtalhoPeriodo, type AumMov, type BaseMov, type Granularidade, type LinhaDetalhe, type OpcoesMov, type PainelMov, type ResumoCargaMov } from "@/lib/cotas-movimentos";

const PREMISSAS = [
  "Captação = aplicações de cotistas externos. Fluxos entre fundos da casa não exclusivos (master/feeder) são excluídos. Fundos exclusivos que investem em fundos da casa contam como captação.",
  "Come-cotas é apresentado à parte e não entra em resgates.",
  "Data-base padrão: cotização; alternativa: impacto.",
  "Linhas com data futura (programadas) não entram nos totais até a data.",
  "Distribuidor: contato BUTIA.*/BS2 ASSET.* informa a distribuidora; demais = BTG; BUTIA.BUTIA = Distribuição própria. 'Bs2 Asset' é distinto de 'BS2'.",
  "TOP_PREV_ICATU 2019–2026: série derivada do histórico de PL e cota (líquida), não do arquivo de movimentos.",
  "Linhas com status 'Disponível' do BTG (456, TOP_CP_CIC 2023) estão fora da base.",
];
const nomeDistribuidor = (d: string) => d || SEM_DISTRIBUIDOR;
const reais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const instante = (s: string | null) => s ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(s)) : "—";
const Mi = ({ v, sinal = false }: { v: number; sinal?: boolean }) => <span className={`tabular-nums ${Math.round(v / 1e5) < 0 ? "text-destructive" : ""}`}>{formatoMi(v, sinal)}</span>;
const Selo = ({ children, titulo }: { children: string; titulo?: string }) => <span title={titulo} className="inline-flex whitespace-nowrap rounded border px-1.5 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">{children}</span>;

function MultiSelecao({ rotulo, opcoes, valor, alterar, nome = (s: string) => s, busca = false }: { rotulo: string; opcoes: string[]; valor: string[]; alterar: (v: string[]) => void; nome?: (s: string) => string; busca?: boolean }) {
  const [filtro, setFiltro] = useState("");
  const visiveis = opcoes.filter((o) => nome(o).toLowerCase().includes(filtro.trim().toLowerCase()));
  const resumo = valor.length === 0 ? "Todos" : valor.length === 1 ? nome(valor[0] ?? "") : `${valor.length} selecionados`;
  return <div className="min-w-40 space-y-1"><Label className="text-xs text-muted-foreground">{rotulo}</Label>
    <Popover><PopoverTrigger asChild><Button variant="outline" aria-label={rotulo} className="w-full justify-between gap-2 font-normal"><span className="truncate">{resumo}</span><ChevronDown className="h-4 w-4 shrink-0 opacity-60" /></Button></PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        {busca && <Input placeholder="Buscar" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="mb-2 h-8" />}
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {visiveis.map((o) => <label key={o} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent"><Checkbox checked={valor.includes(o)} onCheckedChange={(c) => alterar(c === true ? [...valor, o] : valor.filter((v) => v !== o))} /><span className="min-w-0 truncate">{nome(o)}</span></label>)}
          {visiveis.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">Nada encontrado.</p>}
        </div>
        {valor.length > 0 && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => alterar([])}>Limpar seleção</Button>}
      </PopoverContent></Popover></div>;
}

function Importar({ carga }: { carga: OpcoesMov["carga"] }) {
  const qc = useQueryClient(), entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false), [progresso, setProgresso] = useState<{ feito: number; total: number } | null>(null);
  const [erro, setErro] = useState(""), [resumo, setResumo] = useState<ResumoCargaMov | null>(null);
  async function importar(arquivo: File) {
    setOcupado(true); setErro(""); setResumo(null); setProgresso(null);
    try {
      const { linhas } = lerMovimentos(await arquivo.text());
      const inicio = await supabase.rpc("cotas_mov_iniciar", { p_arquivo: arquivo.name, p_linhas: linhas.length });
      if (inicio.error || !inicio.data) throw new Error("Não foi possível iniciar a carga. Só administradores de Cotas importam.");
      let feito = 0; setProgresso({ feito, total: linhas.length });
      for (const lote of lotesMov(linhas)) {
        const r = await supabase.rpc("cotas_mov_lote", { p_carga: inicio.data, p_linhas: lote });
        if (r.error) throw new Error(`A carga parou em ${feito.toLocaleString("pt-BR")} de ${linhas.length.toLocaleString("pt-BR")} linhas. Os dados anteriores continuam valendo; importe o arquivo de novo.`);
        feito += lote.length; setProgresso({ feito, total: linhas.length });
      }
      const fim = await supabase.rpc("cotas_mov_concluir", { p_carga: inicio.data });
      if (fim.error) throw new Error("A carga não fechou com o número de linhas do arquivo. Os dados anteriores continuam valendo; importe o arquivo de novo.");
      setResumo(fim.data as unknown as ResumoCargaMov);
      await qc.invalidateQueries({ queryKey: ["cotas", "mov"] });
    } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível importar o arquivo."); }
    finally { setOcupado(false); if (entrada.current) entrada.current.value = ""; }
  }
  const r = resumo ?? carga?.resumo ?? null;
  return <section className="mb-6 rounded-md border p-4">
    <div className="flex flex-wrap items-center gap-3">
      <input ref={entrada} type="file" accept=".csv,text/csv" className="hidden" aria-label="Arquivo de movimentações" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); }} />
      <Button disabled={ocupado} onClick={() => entrada.current?.click()}><Upload className="mr-2 h-4 w-4" />Importar movimentações</Button>
      <p className="min-w-0 text-sm text-muted-foreground">{carga ? `Carga atual: ${carga.arquivo} · ${instante(carga.concluido_em)} · ${carga.importado_por}. Uma nova importação substitui a base inteira.` : "Envie o arquivo movimentos_diario_final.csv (histórico completo) para ver captação, resgates, come-cotas e AuM."}</p>
    </div>
    {progresso && ocupado && <div className="mt-3 space-y-1" role="status"><Progress value={progresso.feito / progresso.total * 100} /><p className="text-xs text-muted-foreground">{progresso.feito.toLocaleString("pt-BR")} de {progresso.total.toLocaleString("pt-BR")} linhas</p></div>}
    {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
    {r && <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
      {resumo && <div className="w-full font-medium text-primary">Importação concluída.</div>}
      <div><dt className="text-xs text-muted-foreground">Linhas</dt><dd className="tabular-nums">{r.linhas.toLocaleString("pt-BR")}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Primeira data</dt><dd className="tabular-nums">{r.primeira ? isoParaBr(r.primeira) : "—"}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Última data</dt><dd className="tabular-nums">{r.ultima ? isoParaBr(r.ultima) : "—"}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Fundos</dt><dd className="tabular-nums">{r.fundos}</dd></div>
      {Object.entries(r.por_origem).map(([o, n]) => <div key={o}><dt className="text-xs text-muted-foreground">Origem {o}</dt><dd className="tabular-nums">{Number(n).toLocaleString("pt-BR")} linhas</dd></div>)}
    </dl>}
  </section>;
}

type Coluna = "chave" | "captacao" | "resgate" | "liquida" | "comeCotas";
export function MovimentacoesCotas() {
  const lerCadastro = useServerFn(listarCadastro);
  const registro = useQuery({ queryKey: ["cotas", "cadastro"], queryFn: () => lerCadastro({ data: {} }) });
  const [incluirEncerrados, setIncluirEncerrados] = useState(false);
  const opcoes = useQuery({ queryKey: ["cotas", "mov", "opcoes"], queryFn: async () => { const { data, error } = await supabase.rpc("cotas_mov_opcoes"); if (error) throw error; return data as unknown as OpcoesMov; } });
  const hoje = opcoes.data?.hoje ?? hojeSaoPaulo();
  const [atalho, setAtalho] = useState<AtalhoPeriodo | "">("YTD");
  const [manual, setManual] = useState<{ inicio: string; fim: string } | null>(null);
  const [gran, setGran] = useState<Granularidade>("month"), [base, setBase] = useState<BaseMov>("cotizacao");
  const [fundosSel, setFundosSel] = useState<string[]>([]), [visoesSel, setVisoesSel] = useState<string[]>([]), [distSel, setDistSel] = useState<string[]>([]);
  const [interno, setInterno] = useState(false), [excluirCasa, setExcluirCasa] = useState(false), [derivados, setDerivados] = useState(true), [aposCc, setAposCc] = useState(false);
  const [porDistribuidor, setPorDistribuidor] = useState(false), [ordem, setOrdem] = useState<{ coluna: Coluna; desc: boolean }>({ coluna: "liquida", desc: false });
  const periodo = manual ?? periodoAtalho(atalho || "YTD", hoje, opcoes.data?.carga?.resumo.primeira ?? undefined);
  const valido = dataValida(periodo.inicio) && dataValida(periodo.fim) && periodo.inicio <= periodo.fim;
  const cadastro = (registro.data?.fundos ?? []).map(f => ({ ...f, fundo: f.cod_carteira, visao: visaoDoFundo(f) || "Sem classificação" }));
  const opcoesFundo = opcoesFundosCadastro(cadastro, incluirEncerrados);
  const visoes = [...new Set(cadastro.map((f) => f.visao))].sort();
  // Fund and Visão Butiá filters combine into one fund list; null = no restriction.
  const fundosFiltro = fundosSel.length || visoesSel.length ? cadastro.filter((f) => (!fundosSel.length || fundosSel.includes(f.fundo)) && (!visoesSel.length || visoesSel.includes(f.visao))).map((f) => f.fundo) : null;
  const temCarga = !!opcoes.data?.carga;
  const args = { p_base: base, p_inicio: periodo.inicio, p_fim: periodo.fim, p_gran: gran, p_fundos: fundosFiltro, p_distribuidores: distSel.length ? distSel : null, p_excluir_casa: excluirCasa, p_derivados: derivados };
  const painel = useQuery({ queryKey: ["cotas", "mov", "painel", args], enabled: temCarga && valido, placeholderData: keepPreviousData,
    queryFn: async () => { const { data, error } = await supabase.rpc("cotas_mov_painel", args as never); if (error) throw error; return data as unknown as PainelMov; } });
  const aum = useQuery({ queryKey: ["cotas", "mov", "aum", periodo.inicio, periodo.fim, gran], enabled: temCarga && valido, placeholderData: keepPreviousData,
    queryFn: async () => { const { data, error } = await supabase.rpc("cotas_mov_aum", { p_inicio: periodo.inicio, p_fim: periodo.fim, p_gran: gran }); if (error) throw error; return data as unknown as AumMov; } });

  const d = painel.data;
  const pontos = useMemo(() => montarSerie(d?.serie ?? []), [d]);
  const total = useMemo(() => somar(d?.serie ?? []), [d]);
  const anterior = useMemo(() => somar(d?.anterior ?? []), [d]);
  const porFundo = useMemo(() => montarDetalhe(d?.fundos ?? []), [d]);
  const porDist = useMemo(() => montarDetalhe(d?.distribuidores ?? []), [d]);
  const rotulo = porDistribuidor ? nomeDistribuidor : (s: string) => s;
  const linhas = useMemo(() => {
    const l = [...(porDistribuidor ? porDist : porFundo)].filter((x) => interno || x.captacao || x.resgate || x.comeCotas);
    const k = ordem.coluna;
    l.sort((a, b) => (k === "chave" ? a.chave.localeCompare(b.chave, "pt-BR") : a[k] - b[k]) * (ordem.desc ? -1 : 1));
    return l;
  }, [porDistribuidor, porDist, porFundo, ordem, interno]);
  const temDerivado = total.nDeriv > 0;
  const mudarGran = (g: Granularidade) => { setGran(g); setDerivados(g !== "day"); };
  const ordenar = (coluna: Coluna) => setOrdem((o) => ({ coluna, desc: o.coluna === coluna ? !o.desc : coluna !== "chave" }));
  function exportar() {
    const rows: unknown[][] = [[porDistribuidor ? "Distribuidor" : "Fundo", "Captação (R$)", "Resgates (R$)", "Captação líquida (R$)", "Come-cotas (R$)", "Operações", "Linhas derivadas"],
      ...linhas.map((l) => [rotulo(l.chave), l.captacao, l.resgate, l.liquida, l.comeCotas, l.n, l.nDeriv]),
      ["Total", total.captacao, total.resgate, total.liquida, total.comeCotas, total.n, total.nDeriv]];
    downloadBlob(new Blob([csvExtrato(rows)], { type: "text/csv;charset=utf-8" }), `Movimentacoes_${porDistribuidor ? "distribuidor" : "fundo"}_${base}_${periodo.inicio}_${periodo.fim}.csv`);
  }
  const ano = Number(hoje.slice(0, 4));
  const atalhos: [AtalhoPeriodo, string][] = [["12M", "12M"], ["YTD", "YTD"], ["ano-1", String(ano - 1)], ["ano-2", String(ano - 2)], ["Tudo", "Tudo"]];
  const ultimoAum = aum.data?.serie.at(-1);
  const cabecalho = (coluna: Coluna, titulo: string) => <th className={`px-3 py-3 ${coluna === "chave" ? "text-left" : "text-right"}`}><button type="button" className="inline-flex items-center gap-1 whitespace-nowrap" onClick={() => ordenar(coluna)}>{titulo}{ordem.coluna === coluna && (ordem.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}</button></th>;

  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas titulo="Movimentações" subtitulo="Captação, resgates, come-cotas e AuM da Asset · valores em R$ mi" />
    {registro.isError && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível carregar o Cadastro para os filtros. <Button variant="link" onClick={() => void registro.refetch()}>Tentar novamente</Button></p>}
    {opcoes.isPending && <p className="py-6 text-sm text-muted-foreground">Carregando...</p>}
    {opcoes.isError && <p role="alert" className="py-4 text-sm text-destructive">Não foi possível carregar as movimentações. <Button variant="link" onClick={() => void opcoes.refetch()}>Tentar novamente</Button></p>}
    {opcoes.data && <Importar carga={opcoes.data.carga} />}
    {temCarga && <>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">Período</Label>
          <ToggleGroup type="single" variant="outline" value={manual ? "" : atalho} onValueChange={(v) => { if (v) { setAtalho(v as AtalhoPeriodo); setManual(null); } }}>{atalhos.map(([v, t]) => <ToggleGroupItem key={v} value={v} aria-label={`Período ${t}`}>{t}</ToggleGroupItem>)}</ToggleGroup></div>
        <div className="space-y-1"><Label htmlFor="mov-inicio" className="text-xs text-muted-foreground">De</Label><Input id="mov-inicio" type="date" value={periodo.inicio} onChange={(e) => setManual({ inicio: e.target.value, fim: periodo.fim })} /></div>
        <div className="space-y-1"><Label htmlFor="mov-fim" className="text-xs text-muted-foreground">Até</Label><Input id="mov-fim" type="date" value={periodo.fim} onChange={(e) => setManual({ inicio: periodo.inicio, fim: e.target.value })} /></div>
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">Granularidade</Label>
          <ToggleGroup type="single" variant="outline" value={gran} onValueChange={(v) => { if (v) mudarGran(v as Granularidade); }}><ToggleGroupItem value="day">Dia</ToggleGroupItem><ToggleGroupItem value="month">Mês</ToggleGroupItem><ToggleGroupItem value="year">Ano</ToggleGroupItem></ToggleGroup></div>
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">Data-base</Label>
          <ToggleGroup type="single" variant="outline" value={base} onValueChange={(v) => { if (v) setBase(v as BaseMov); }}><ToggleGroupItem value="cotizacao">Cotização</ToggleGroupItem><ToggleGroupItem value="impacto">Impacto</ToggleGroupItem></ToggleGroup></div>
        <MultiSelecao rotulo="Fundo" opcoes={opcoesFundo.map((f) => f.fundo)} valor={fundosSel} alterar={setFundosSel} busca />
        <MultiSelecao rotulo="Visão Butiá" opcoes={visoes} valor={visoesSel} alterar={setVisoesSel} />
        <MultiSelecao rotulo="Distribuidor" opcoes={opcoes.data?.distribuidores ?? []} valor={distSel} alterar={setDistSel} nome={nomeDistribuidor} busca />
      </div>
      <div className="mb-3 flex items-center gap-2 text-sm"><Switch id="mov-encerrados" checked={incluirEncerrados} onCheckedChange={v => { setIncluirEncerrados(v); if (!v) setFundosSel(s => s.filter(c => cadastro.some(f => f.fundo === c && !f.encerramento))); }} /><Label htmlFor="mov-encerrados">Incluir encerrados</Label><span className="text-xs text-muted-foreground">Altera apenas as opções; totais históricos permanecem completos.</span></div>
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-3 border-b pb-4 text-sm">
        {([["mov-interno", "Mostrar fluxo interno", interno, setInterno], ["mov-casa", "Excluir recursos da casa", excluirCasa, setExcluirCasa], ["mov-derivados", "Incluir derivados", derivados, setDerivados], ["mov-apos", "Captação líquida após come-cotas", aposCc, setAposCc]] as const).map(([id, t, v, set]) =>
          <div key={id} className="flex items-center gap-2"><Switch id={id} checked={v} onCheckedChange={set} /><Label htmlFor={id} className="font-normal">{t}</Label></div>)}
      </div>
      {!valido && <p role="alert" className="mb-4 text-sm text-destructive">Informe um período válido.</p>}
      {painel.isError && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível calcular o período. <Button variant="link" onClick={() => void painel.refetch()}>Tentar novamente</Button></p>}
      {painel.isPending && valido && <p className="py-6 text-sm text-muted-foreground">Calculando...</p>}
      {d && valido && <div className={painel.isFetching ? "opacity-60" : ""}>
        {temDerivado && <p className="mb-4 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{AVISO_DERIVADO}</p>}
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([["Captação", total.captacao, anterior.captacao, false], ["Resgates", total.resgate, anterior.resgate, false], ["Captação líquida", total.liquida, anterior.liquida, true], ["Come-cotas", total.comeCotas, anterior.comeCotas, false]] as const).map(([t, v, a, liq]) =>
            <div key={t} className="rounded-md border p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t}</p>
              <p className="mt-1 font-display text-2xl font-bold">R$ <Mi v={v} /> mi</p>
              <p className="mt-1 text-xs text-muted-foreground">Mesmo período do ano anterior: R$ <Mi v={a} /> mi · {liq ? <>diferença <Mi v={v - a} sinal /> mi</> : variacaoAnual(v, a)}</p>
            </div>)}
        </div>
        <section className="mb-6 rounded-md border p-4">
          <h2 className="mb-3 text-sm font-semibold">Captação e resgates por {gran === "day" ? "dia" : gran === "month" ? "mês" : "ano"} · {base === "cotizacao" ? "data de cotização" : "data de impacto"}</h2>
          {pontos.length ? <GraficoFluxo pontos={pontos} gran={gran} interno={interno} aposComeCotas={aposCc} /> : <p className="py-10 text-center text-sm text-muted-foreground">Sem movimentação no filtro selecionado.</p>}
        </section>
        <Collapsible className="mb-6 rounded-md border">
          <CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold">Premissas<ChevronDown className="h-4 w-4" /></CollapsibleTrigger>
          <CollapsibleContent><ul className="list-disc space-y-1.5 px-8 pb-4 text-sm text-muted-foreground">{PREMISSAS.map((p) => <li key={p}>{p}</li>)}</ul></CollapsibleContent>
        </Collapsible>
      </div>}

      <section className="mb-6 rounded-md border p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold">AuM da Asset (R$ mi)</h2>
          {ultimoAum && <p className="text-sm">Em {isoParaBr(ultimoAum.data)}: bruto <strong><Mi v={Number(ultimoAum.bruto)} /></strong> · dupla contagem <strong><Mi v={-Number(ultimoAum.deducao)} /></strong> · líquido <strong><Mi v={Number(ultimoAum.liquido)} /></strong></p>}
        </div>
        {aum.isPending && valido && <p className="py-6 text-sm text-muted-foreground">Calculando AuM...</p>}
        {aum.isError && <p role="alert" className="text-sm text-destructive">Não foi possível calcular o AuM. <Button variant="link" onClick={() => void aum.refetch()}>Tentar novamente</Button></p>}
        {aum.data && (aum.data.serie.length ? <>
          <GraficoAum serie={aum.data.serie} gran={gran} />
          {aum.data.serie.some((s) => s.teto) && <p className="mt-3 flex items-start gap-2 text-sm text-warning-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Teto de segurança acionado em ao menos uma data: a dedução de um investidor foi limitada ao PL dele.</p>}
          <details className="mt-4 rounded-md border">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Dupla contagem em {ultimoAum ? isoParaBr(ultimoAum.data) : "—"}</summary>
            <div className="overflow-x-auto"><table className="w-full text-xs tabular-nums"><thead className="bg-muted text-left"><tr><th className="px-3 py-2">Investidor</th><th className="px-3 py-2">Fundo investido</th><th className="px-3 py-2 text-right">Cotas</th><th className="px-3 py-2 text-right">Valor (R$ mi)</th><th className="px-3 py-2">Teto aplicado</th></tr></thead><tbody>
              {aum.data.dupla.map((x) => <tr key={`${x.investidor}/${x.fundo}`} className="border-t"><td className="px-3 py-2">{x.investidor}</td><td className="px-3 py-2">{x.fundo}</td><td className={`px-3 py-2 text-right ${Number(x.cotas) < 0 ? "text-destructive" : ""}`}>{Number(x.cotas).toLocaleString("pt-BR", { maximumFractionDigits: 2 }).replace("-", "−")}</td><td className="px-3 py-2 text-right"><Mi v={Number(x.valor)} /></td><td className="px-3 py-2">{x.teto ? "Sim" : "Não"}</td></tr>)}
              {aum.data.dupla.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">Nenhuma posição de fundo da casa não exclusivo em fundo de ponta.</td></tr>}
            </tbody></table></div>
          </details>
        </> : <p className="py-6 text-sm text-muted-foreground">Sem histórico de PL no período.</p>)}
        <p className="mt-3 text-xs text-muted-foreground">AuM da Asset (fundos). Não inclui carteiras administradas; o AuM total da gestora virá quando elas forem integradas.{aum.data?.completo ? ` Série até ${isoParaBr(aum.data.completo)}, última data com PL de todos os fundos de ponta ativos. O AuM não segue os filtros de fundo e distribuidor.` : ""}</p>
      </section>

      {d && valido && <div className={painel.isFetching ? "opacity-60" : ""}>
        <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <BarrasLiquida titulo="Captação líquida por distribuidor (R$ mi) · top 10" dados={topComOutros(porDist).map((x) => ({ ...x, rotulo: x.outros ? x.chave : nomeDistribuidor(x.chave) }))} aoClicar={(c) => setDistSel([c])} />
          <BarrasLiquida titulo="Captação líquida por fundo (R$ mi)" dados={topComOutros(porFundo, 100).map((x) => ({ ...x, rotulo: x.chave }))} aoClicar={(c) => setFundosSel([c])} />
        </div>
        <section className="mb-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup type="single" variant="outline" value={porDistribuidor ? "dist" : "fundo"} onValueChange={(v) => { if (v) setPorDistribuidor(v === "dist"); }}><ToggleGroupItem value="fundo">Por fundo</ToggleGroupItem><ToggleGroupItem value="dist">Por distribuidor</ToggleGroupItem></ToggleGroup>
            <Button variant="outline" onClick={exportar}><Download className="mr-2 h-4 w-4" />Exportar CSV</Button>
          </div>
          <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm tabular-nums">
            <thead className="bg-primary text-primary-foreground"><tr>{cabecalho("chave", porDistribuidor ? "Distribuidor" : "Fundo")}{cabecalho("captacao", "Captação")}{cabecalho("resgate", "Resgates")}{cabecalho("liquida", "Líquida")}{cabecalho("comeCotas", "Come-cotas")}</tr></thead>
            <tbody>
              {linhas.map((l: LinhaDetalhe) => <tr key={l.chave} className="border-t hover:bg-muted/40">
                <td className="px-3 py-3"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{rotulo(l.chave)}</span>
                  {l.exclusivo > 0 && <Selo titulo={`R$ ${formatoMi(l.exclusivo)} mi movimentados por fundos exclusivos`}>exclusivo</Selo>}
                  {l.casa > 0 && <Selo titulo={`R$ ${formatoMi(l.casa)} mi de recursos da casa`}>recursos da casa</Selo>}
                  {l.nDeriv > 0 && <Selo titulo={AVISO_DERIVADO}>derivado</Selo>}</div>
                  {interno && (l.interno.captacao > 0 || l.interno.resgate > 0) && <p className="mt-1 text-xs text-muted-foreground">Fluxo interno (fora dos totais): aplicações {formatoMi(l.interno.captacao)} · resgates {formatoMi(l.interno.resgate)}</p>}</td>
                <td className="px-3 py-3 text-right"><Mi v={l.captacao} /></td><td className="px-3 py-3 text-right"><Mi v={l.resgate} /></td><td className="px-3 py-3 text-right"><Mi v={l.liquida} /></td><td className="px-3 py-3 text-right"><Mi v={l.comeCotas} /></td>
              </tr>)}
              {linhas.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">Sem movimentação no filtro selecionado.</td></tr>}
            </tbody>
            <tfoot><tr className="border-t-2 bg-muted/50 font-semibold"><td className="px-3 py-3">Total</td><td className="px-3 py-3 text-right"><Mi v={total.captacao} /></td><td className="px-3 py-3 text-right"><Mi v={total.resgate} /></td><td className="px-3 py-3 text-right"><Mi v={total.liquida} /></td><td className="px-3 py-3 text-right"><Mi v={total.comeCotas} /></td></tr></tfoot>
          </table></div>
        </section>
        <section className="mb-6 rounded-md border p-4">
          <h2 className="text-sm font-semibold">Programadas</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">Datas posteriores a {isoParaBr(d.hoje)}: R$ {formatoMi(Number(d.programadas_total))} mi, fora dos totais e dos gráficos.</p>
          {d.programadas.length > 0 && <div className="max-h-80 overflow-auto rounded-md border"><table className="w-full text-xs tabular-nums"><thead className="sticky top-0 bg-muted text-left"><tr><th className="px-3 py-2">Data</th><th className="px-3 py-2">Fundo</th><th className="px-3 py-2">Categoria</th><th className="px-3 py-2 text-right">Valor (R$)</th></tr></thead><tbody>
            {d.programadas.map((p) => <tr key={`${p.data}/${p.fundo}/${p.categoria}`} className="border-t"><td className="px-3 py-2">{isoParaBr(p.data)}</td><td className="px-3 py-2">{p.fundo}</td><td className="px-3 py-2">{nomeCategoria[p.categoria]}</td><td className="px-3 py-2 text-right">{reais(Number(p.valor))}</td></tr>)}
          </tbody></table></div>}
        </section>
      </div>}
    </>}
  </div>;
}
