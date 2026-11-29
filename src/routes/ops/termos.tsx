import { createFileRoute } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ARQUIVOS_TERMOS, ehCurto, fmtBRL, fmtData, fmtPreco, fmtQtd, termosQuery, ORIGENS, DICA_INVESTIGAR, contarOrigem, seloOrigem, type Contrato, type EmAberto, type Entradas, type Eventos, nomeArquivoTermos, tabelaContratos } from "@/lib/termos";
import { BotaoExcel } from "@/components/termos/BotaoExcel";
import { SecaoEventos } from "@/components/termos/SecaoEventos";
import { SecaoEntradas } from "@/components/termos/SecaoEntradas";

export const Route = createFileRoute("/ops/termos")({
  head: () => ({
    meta: [
      { title: "Termos — Butiá Ops & Risks" },
      { name: "description", content: "Contratos a termo em aberto dos fundos Butiá." },
      { property: "og:title", content: "Termos — Butiá Ops & Risks" },
      { property: "og:description", content: "Contratos a termo em aberto dos fundos Butiá." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Pagina,
});

const COR_CURTO = "bg-sky-100";
const COR_LONGO = "bg-card";
const corLinha = (curto: boolean) => (curto ? COR_CURTO : COR_LONGO);
const Discreto = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;
const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary-foreground whitespace-nowrap";
const td = "px-3 py-1.5 whitespace-nowrap";

function Pagina() {
  const qs = useQueries({ queries: ARQUIVOS_TERMOS.map((a) => termosQuery(a)) });
  if (qs.some((q) => q.isPending)) return <Discreto>Carregando…</Discreto>;
  const faltando = ARQUIVOS_TERMOS.filter((_, i) => qs[i]?.isError);
  if (faltando.length) return (
    <div role="alert" className="m-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
      Não foi possível carregar os dados de Termos. Arquivo não encontrado: {faltando.map((f) => `/data/termos/${f}`).join(", ")}.
    </div>
  );
  const d = qs[1]!.data as EmAberto;
  return (
    <TooltipProvider>
      <div className="space-y-8 px-4 py-6 sm:px-6">
        <header>
          <h1 className="font-display text-xl font-semibold text-primary">Termos</h1>
          <p className="text-sm text-muted-foreground">Posição do ADM em {fmtData(d.data_ref)} (D-1)</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Indicador rotulo="Valor total em aberto" valor={fmtBRL(d.totais.valor)} />
            <Indicador rotulo="Contratos" valor={fmtQtd(d.totais.contratos)} />
            <Indicador rotulo="Sem entrada na base" valor={fmtQtd(d.totais.a_investigar ?? contarOrigem(d.contratos, "sem_entrada"))} detalhe={`e ${fmtQtd(contarOrigem(d.contratos, "anterior_a_base"))} anteriores à base`} ajuda="Contratos recentes sem entrada na base, a investigar" />
          </div>
        </header>
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="font-display text-lg font-semibold text-primary">Em aberto</h2>
            <Legenda limite={d.limite_cor_dias} />
          </div>
          <PorPrazo d={d} />
          <PorVencimento d={d} />
          <Contratos d={d} />
          <ALiquidarBloco d={d} />
        </section>
        <SecaoEventos ev={qs[2]!.data as Eventos} dataRef={d.data_ref} fundos={d.fundos} />
        <SecaoEntradas en={qs[3]!.data as Entradas} dataRef={d.data_ref} fundos={d.fundos} />
      </div>
    </TooltipProvider>
  );
}

function Indicador({ rotulo, valor, ajuda, detalhe }: { rotulo: string; valor: string; ajuda?: string; detalhe?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        {rotulo}
        {ajuda && <Tooltip><TooltipTrigger aria-label={ajuda}><Info className="h-3.5 w-3.5" /></TooltipTrigger><TooltipContent>{ajuda}</TooltipContent></Tooltip>}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold text-primary tabular-nums">{valor}</div>
      {detalhe && <div className="text-xs text-muted-foreground">{detalhe}</div>}
    </div>
  );
}

function Legenda({ limite }: { limite: number }) {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm border ${COR_CURTO}`} />até {limite} dias</span>
      <span className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm border ${COR_LONGO}`} />acima de {limite} dias</span>
    </div>
  );
}

const Caixa = ({ titulo, children, nota }: { titulo: string; children: React.ReactNode; nota?: string }) => (
  <div className="space-y-2">
    <h3 className="text-sm font-semibold text-foreground">{titulo}</h3>
    {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
    <div className="max-w-full overflow-x-auto rounded-lg border">{children}</div>
  </div>
);

function PorPrazo({ d }: { d: EmAberto }) {
  const total = (f: string) => d.fundos.reduce((a, k) => {
    const c = d.por_faixa[k]?.[f]; return { valor: a.valor + (c?.valor ?? 0), contratos: a.contratos + (c?.contratos ?? 0) };
  }, { valor: 0, contratos: 0 });
  const Cel = ({ v, n, forte }: { v: number; n: number; forte?: boolean }) => (
    <td className={`${td} text-right tabular-nums ${forte ? "font-semibold" : ""}`}><div>{fmtBRL(v)}</div><div className="text-xs text-muted-foreground">{fmtQtd(n)} {n === 1 ? "contrato" : "contratos"}</div></td>
  );
  return (
    <Caixa titulo="Por prazo">
      <table className="w-full text-sm">
        <thead className="bg-primary"><tr><th className={th}>Prazo</th>{d.fundos.map((f) => <th key={f} className={`${th} text-right`}>{f}</th>)}<th className={`${th} text-right`}>Total</th></tr></thead>
        <tbody>{d.faixas.map((fx) => {
          const t = total(fx.id);
          return (
            <tr key={fx.id} className={`border-t ${corLinha(ehCurto(fx.ate_dias, d.limite_cor_dias))}`}>
              <td className={`${td} font-medium`}>{fx.rotulo}</td>
              {d.fundos.map((f) => <Cel key={f} v={d.por_faixa[f]?.[fx.id]?.valor ?? 0} n={d.por_faixa[f]?.[fx.id]?.contratos ?? 0} />)}
              <Cel v={t.valor} n={t.contratos} forte />
            </tr>
          );
        })}</tbody>
      </table>
    </Caixa>
  );
}

function PorVencimento({ d }: { d: EmAberto }) {
  return (
    <Caixa titulo="Por vencimento">
      <table className="w-full text-sm">
        <thead className="bg-primary"><tr><th className={th}>Vencimento</th><th className={`${th} text-right`}>Dias</th><th className={`${th} text-right`}>Valor</th><th className={`${th} text-right`}>Contratos</th></tr></thead>
        <tbody>{d.por_vencimento.map((v) => (
          <Tooltip key={v.vencimento}>
            <TooltipTrigger asChild>
              <tr className={`border-t cursor-default ${corLinha(ehCurto(v.dias, d.limite_cor_dias))}`}>
                <td className={td}>{fmtData(v.vencimento)}</td><td className={`${td} text-right tabular-nums`}>{fmtQtd(v.dias)}</td>
                <td className={`${td} text-right tabular-nums`}>{fmtBRL(v.valor)}</td><td className={`${td} text-right tabular-nums`}>{fmtQtd(v.contratos)}</td>
              </tr>
            </TooltipTrigger>
            <TooltipContent side="right"><div className="space-y-0.5 text-xs">{Object.entries(v.por_fundo).map(([f, val]) => <div key={f} className="flex justify-between gap-4"><span>{f}</span><span className="tabular-nums">{fmtBRL(val)}</span></div>)}</div></TooltipContent>
          </Tooltip>
        ))}</tbody>
      </table>
    </Caixa>
  );
}

type Coluna = "fundo" | "ativo" | "vencimento" | "dias" | "qtd" | "preco" | "valor" | "corretora" | "entrada";
const COLUNAS: { id: Coluna; rotulo: string; num?: boolean }[] = [
  { id: "fundo", rotulo: "Fundo" }, { id: "ativo", rotulo: "Ativo" }, { id: "vencimento", rotulo: "Vencimento" },
  { id: "dias", rotulo: "Dias", num: true }, { id: "qtd", rotulo: "Qtd", num: true }, { id: "preco", rotulo: "Preço", num: true },
  { id: "valor", rotulo: "Valor", num: true }, { id: "corretora", rotulo: "Corretora (ADM)" }, { id: "entrada", rotulo: "Entrada" },
];
const chave = (c: Contrato, k: Coluna): string | number =>
  k === "entrada" ? c.entrada?.data_operacao ?? "" : k === "corretora" ? String(c.corretora) : c[k];

function Contratos({ d }: { d: EmAberto }) {
  const [fundos, setFundos] = useState<string[]>([]);
  const [corretora, setCorretora] = useState("");
  const [ativo, setAtivo] = useState("");
  const [faixa, setFaixa] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [origem, setOrigem] = useState("");
  const [ordem, setOrdem] = useState<{ k: Coluna; asc: boolean }>({ k: "vencimento", asc: true });
  const corretoras = useMemo(() => [...new Set(d.contratos.map((c) => String(c.corretora)))].sort(), [d]);
  const linhas = useMemo(() => d.contratos
    .filter((c) => (!fundos.length || fundos.includes(c.fundo)) && (!corretora || String(c.corretora) === corretora)
      && (!ativo || c.ativo.toLowerCase().includes(ativo.trim().toLowerCase())) && (!faixa || c.faixa === faixa)
      && (!de || c.vencimento >= de) && (!ate || c.vencimento <= ate) && (!origem || c.origem === origem))
    .sort((a, b) => {
      const x = chave(a, ordem.k), y = chave(b, ordem.k);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return ordem.asc ? r : -r;
    }), [d, fundos, corretora, ativo, faixa, de, ate, origem, ordem]);
  const sel = "h-9 rounded-md border bg-background px-2 text-sm";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="mr-auto text-sm font-semibold text-foreground">Contratos</h3>
        <BotaoExcel montar={() => tabelaContratos(linhas)} arquivo={nomeArquivoTermos("EmAberto", d.data_ref)} />
      </div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-xs text-muted-foreground">Fundo</legend>
          <div className="flex flex-wrap gap-1">{d.fundos.map((f) => {
            const on = fundos.includes(f);
            return <button key={f} type="button" aria-pressed={on} onClick={() => setFundos(on ? fundos.filter((x) => x !== f) : [...fundos, f])}
              className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{f}</button>;
          })}</div>
        </fieldset>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Corretora</span>
          <select className={sel} value={corretora} onChange={(e) => setCorretora(e.target.value)}><option value="">Todas</option>{corretoras.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Ativo</span>
          <Input className="h-9 w-32" value={ativo} onChange={(e) => setAtivo(e.target.value)} placeholder="Buscar" /></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Faixa</span>
          <select className={sel} value={faixa} onChange={(e) => setFaixa(e.target.value)}><option value="">Todas</option>{d.faixas.map((f) => <option key={f.id} value={f.id}>{f.rotulo}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Origem</span>
          <select className={sel} value={origem} onChange={(e) => setOrigem(e.target.value)}><option value="">Todas</option>{ORIGENS.map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Vencimento de</span>
          <Input type="date" className="h-9 w-40" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">até</span>
          <Input type="date" className="h-9 w-40" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
        <span className="text-xs text-muted-foreground">{fmtQtd(linhas.length)} de {fmtQtd(d.contratos.length)}</span>
      </div>
      <div className="max-w-full overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-primary"><tr>{COLUNAS.map((c) => (
            <th key={c.id} className={`${th} ${c.num ? "text-right" : ""}`} aria-sort={ordem.k === c.id ? (ordem.asc ? "ascending" : "descending") : "none"}>
              <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setOrdem({ k: c.id, asc: ordem.k === c.id ? !ordem.asc : true })}>
                {c.rotulo}{ordem.k === c.id && (ordem.asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
              </button>
            </th>
          ))}</tr></thead>
          <tbody>{linhas.map((c) => (
            <tr key={c.contrato} className={`border-t ${corLinha(c.cor === "curto")}`}>
              <td className={td}>{c.fundo}</td><td className={`${td} font-medium`}>{c.ativo}</td><td className={td}>{fmtData(c.vencimento)}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtQtd(c.dias)}</td><td className={`${td} text-right tabular-nums`}>{fmtQtd(c.qtd)}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtPreco(c.preco)}</td><td className={`${td} text-right tabular-nums`}>{fmtBRL(c.valor)}</td>
              <td className={td}>{c.corretora}</td>
              <td className={td}><div className="flex items-center gap-1.5">
                {c.entrada && <span className="tabular-nums">{fmtData(c.entrada.data_operacao)} · à vista {fmtPreco(c.entrada.preco_spot)}</span>}
                {seloOrigem(c.origem) === "Anterior à base" && <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">Anterior à base</span>}
                {seloOrigem(c.origem) === "Investigar" && <Tooltip><TooltipTrigger aria-label={DICA_INVESTIGAR} className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Investigar</TooltipTrigger><TooltipContent>{DICA_INVESTIGAR}</TooltipContent></Tooltip>}
                {!c.entrada && !seloOrigem(c.origem) && "—"}
              </div></td>
            </tr>
          ))}</tbody>
        </table>
        {!linhas.length && <Discreto>Nenhum contrato com esses filtros.</Discreto>}
      </div>
    </div>
  );
}

function ALiquidarBloco({ d }: { d: EmAberto }) {
  if (!d.a_liquidar?.length) return null;
  const cols = ["Data da operação", "Ativo", "Corretora", "Preço", "Qtd", "Vencimento", "Preço à vista", "Liquidação"];
  return (
    <Caixa titulo="Alocados em D0, ainda não no ADM" nota="Do Alocacao.csv de D0; entram no ADM em D+2">
      <table className="w-full text-sm">
        <thead className="bg-primary"><tr>{cols.map((c) => <th key={c} className={th}>{c}</th>)}</tr></thead>
        <tbody>{d.a_liquidar.map((a, i) => (
          <tr key={i} className="border-t">
            <td className={td}>{fmtData(a.data_operacao)}</td><td className={`${td} font-medium`}>{a.ativo}</td><td className={td}>{a.corretora}</td>
            <td className={`${td} tabular-nums`}>{fmtPreco(a.preco)}</td><td className={`${td} tabular-nums`}>{fmtQtd(a.qtd_restante)}</td>
            <td className={td}>{fmtData(a.vencimento)}</td><td className={`${td} tabular-nums`}>{fmtPreco(a.preco_spot)}</td><td className={td}>{fmtData(a.liquidacao)}</td>
          </tr>
        ))}</tbody>
      </table>
    </Caixa>
  );
}
