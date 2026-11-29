import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, Download, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { termosQuery, fmtBRL, fmtData, fmtPreco, fmtQtd } from "@/lib/termos";
import { escolherCombo, fmtRepasse, lerDevolucao, linhasBoleta, nomeArquivoAlocacao, podeBaixar, repasseEspecial, type Alocacao } from "@/lib/alocacao";

const th = "sticky top-0 z-10 bg-primary px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary-foreground";
const td = "px-2 py-1.5";
const pct = (v: number | undefined) => (v == null ? "" : `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);

export function PaginaAlocacao() {
  const q = useQuery(termosQuery("alocacao.json"));
  const [marcados, setMarcados] = useState<string[]>([]);
  const [devTxt, setDevTxt] = useState("0");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  if (q.isPending) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Carregando…</p>;
  if (q.isError) return <div role="alert" className="m-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">Não foi possível carregar os dados de Termos. Arquivo não encontrado: /data/termos/alocacao.json.</div>;
  const a = q.data as Alocacao;
  const fundos = a.fundos_termo ?? [];
  const semCombos = !a.combos || !Object.keys(a.combos).length;
  const ativa = escolherCombo(a.combos, marcados);
  const combo = ativa?.combo ?? null;
  const dev = lerDevolucao(devTxt);
  const habilitado = podeBaixar(combo, dev);
  const alternar = (f: string, v: boolean) => setMarcados((m) => (v ? [...m, f] : m.filter((x) => x !== f)));
  const baixar = async () => {
    if (!combo || dev == null || !habilitado) return;
    setGerando(true); setErro("");
    try { const { baixarBoleta } = await import("@/lib/alocacao-excel-download"); await baixarBoleta(linhasBoleta(a, combo, dev, marcados), nomeArquivoAlocacao(a.data_alocacao)); }
    catch { setErro("Não foi possível gerar o Excel. Tente novamente."); } finally { setGerando(false); }
  };
  const ch = combo?.checks;
  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">Termos</p>
        <h1 className="font-display text-xl font-semibold text-primary">Alocação</h1>
        <p className="text-sm text-muted-foreground">Alocação de {fmtData(a.data_alocacao)} (D0) · PL de {fmtData(a.pl_data)}</p>
        <p className="text-xs text-muted-foreground">{fmtQtd(a.resumo?.linhas ?? a.linhas.length)} linhas · {fmtQtd(a.resumo?.linhas_termo ?? a.linhas.filter((l) => l.tipo === "termo").length)} de termo</p>
      </header>
      {semCombos ? (
        <div role="alert" className="rounded-md border border-warning bg-warning/10 p-3 text-sm text-warning-foreground">PL dos fundos não encontrado: a alocação não pôde ser calculada</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="rounded-lg border bg-card p-4" aria-label="Fundos">
            <h2 className="mb-2 text-sm font-semibold text-primary">1. Fundos</h2>
            <ul className="space-y-2 text-sm">{fundos.map((f) => (
              <li key={f.fundo} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <Checkbox id={`f-${f.fundo}`} checked={marcados.includes(f.fundo)} onCheckedChange={(v) => alternar(f.fundo, v === true)} />
                <label htmlFor={`f-${f.fundo}`} className="min-w-0 truncate">{f.fundo} <span className="text-xs text-muted-foreground">PL {fmtBRL(f.pl)}</span></label>
                <span className="tabular-nums text-xs font-medium text-primary">{marcados.includes(f.fundo) ? pct(combo?.pesos?.[f.fundo]) : ""}</span>
              </li>))}</ul>
            {!marcados.length && <p className="mt-2 text-xs text-muted-foreground">Selecione ao menos um fundo</p>}
            {marcados.length > 0 && !combo && <p className="mt-2 text-xs text-destructive">Combinação não encontrada nos dados</p>}
          </section>
          <section className="rounded-lg border bg-card p-4" aria-label="Devolução">
            <h2 className="mb-2 text-sm font-semibold text-primary">2. % de devolução</h2>
            <Input inputMode="decimal" aria-label="% de devolução" className="h-9 w-32" value={devTxt} onChange={(e) => setDevTxt(e.target.value)} />
            {dev == null ? <p className="mt-2 text-xs text-destructive">Informe um número de -100 a 100</p>
              : <p className="mt-2 text-sm">Repasse especial = <span className="font-semibold tabular-nums">{fmtRepasse(repasseEspecial(dev))}</span></p>}
          </section>
          <section className="rounded-lg border bg-card p-4 text-sm" aria-label="Checks">
            <h2 className="mb-2 text-sm font-semibold text-primary">3. Checks</h2>
            {ch ? <>
              {([["Quantidades inteiras", ch.inteiros], ["Soma dos fundos = total da linha", ch.soma], ["Compra = venda por ativo e fundo", ch.espelho]] as const).map(([t, v]) => (
                <p key={t} className="flex items-center gap-1.5">{v ? <CheckCircle2 className="h-4 w-4 text-primary" aria-label="ok" /> : <XCircle className="h-4 w-4 text-destructive" aria-label="erro" />}{t}</p>))}
              {!!ch.ajustes?.length && <details className="mt-2"><summary className="flex cursor-pointer items-center gap-1 text-xs"><ChevronDown className="h-3 w-3" />{ch.ajustes.length} ajustes automáticos aplicados</summary>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">{ch.ajustes.map((j, i) => <li key={i}>{j.ativo_base ?? j.ativo} · {j.fundo} · linha {j.linha} · delta {j.delta}</li>)}</ul></details>}
              {!!ch.descasamentos?.length && <ul className="mt-2 space-y-0.5 text-xs text-destructive">{ch.descasamentos.map((d, i) => <li key={i}>{d && typeof d === "object" ? Object.values(d).join(" · ") : String(d)}</li>)}</ul>}
            </> : <p className="text-xs text-muted-foreground">Selecione ao menos um fundo</p>}
          </section>
        </div>
      )}
      <section aria-label="Boleta" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-primary">4. Boleta</h2>
          {!semCombos && <div className="flex items-center gap-2">{erro && <span role="alert" className="text-xs text-destructive">{erro}</span>}
            <Button size="sm" onClick={baixar} disabled={!habilitado || gerando}>{gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{gerando ? "Gerando..." : "Baixar boleta (Excel)"}</Button></div>}
        </div>
        <div className="max-h-[70vh] max-w-full overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead><tr>{["Ativo", "Lado"].map((c) => <th key={c} className={th}>{c}</th>)}{["Quantidade", "Preço"].map((c) => <th key={c} className={`${th} text-right`}>{c}</th>)}
              <th className={th}>Corretora</th><th className={`${th} text-right`}>Repasse especial</th>{fundos.map((f) => <th key={f.fundo} className={`${th} text-right`}>{f.fundo}</th>)}</tr></thead>
            <tbody>{a.linhas.map((l, i) => (
              <tr key={i} className={`border-t ${l.tipo === "termo" ? "bg-muted" : ""}`}>
                <td className={`${td} font-medium`}>{l.ativo}</td><td className={td}>{l.lado}</td>
                <td className={`${td} text-right tabular-nums`}>{fmtQtd(l.quantidade)}</td><td className={`${td} text-right tabular-nums`}>{fmtPreco(l.preco)}</td>
                <td className={td}>{String(l.corretora)}</td><td className={`${td} text-right tabular-nums`}>{dev == null ? "" : fmtRepasse(repasseEspecial(dev))}</td>
                {fundos.map((f, j) => { const v = combo?.qtd[i]?.[j]; return <td key={f.fundo} className={`${td} text-right tabular-nums`}>{v == null ? "" : fmtQtd(v)}</td>; })}
              </tr>))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
