import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fmtData, fmtQtd } from "@/lib/termos";
import { vigentes } from "@/lib/termos-adm";
import type { LinhaGenial } from "@/lib/genial";
import { csvLinhas, reconciliarEstoque, type EntradaEstoque } from "@/lib/termos-legado";
import { useDadosAdm } from "./dadosAdm";
import { CabecalhoTermos, Th } from "./Cabecalho";
import { baixarCSV } from "./PaginaConferenciaHistorico";

export function PaginaEstoque() {
  const d = useDadosAdm(); const [corretora, setCorretora] = useState("");
  const genial = useQuery({ queryKey: ["termos-genial", "ultima"], queryFn: async () => {
    const { data, error } = await supabase.from("termos_genial_uploads").select("data_devolucao,arquivo,linhas").order("data_devolucao", { ascending: false }).order("enviado_em", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error; return data as unknown as { data_devolucao: string; arquivo: string; linhas: LinhaGenial[] } | null;
  } });
  const snap = useMemo(() => vigentes(d.snapshots).sort((a, b) => a.data.localeCompare(b.data)).at(-1) ?? null, [d.snapshots]);
  const r = useMemo(() => {
    if (!d.pronto || !snap || !genial.isSuccess) return null;
    const p = d.processamento;
    const comEvento = new Set<string>([
      ...d.eventos.map((e) => e.contrato).filter(Boolean),
      ...(p?.eventos ?? []).flatMap((e) => [e.contrato, ...(e.origens ?? []).map((o) => o.contrato)]),
      ...(p?.trocas ?? []).flatMap((t) => (t.antigos ?? []).map((l) => l.contrato)),
    ]);
    return reconciliarEstoque({ snapshot: snap.linhas, entradas: d.entradas as unknown as EntradaEstoque[], contratosComEvento: comEvento,
      genial: (genial.data?.linhas ?? []).map((l) => ({ data: l.data, papel: l.papel, qtde: l.qtde, liquidacao: l.liquidacao, encerrado: l.encerrado })) });
  }, [d.pronto, d.processamento, d.eventos, d.entradas, snap, genial.isSuccess, genial.data]);
  const corretoras = [...new Set([...(snap?.linhas ?? []).map((l) => String(l.corretora)), ...(r?.sumiram ?? []).map((e) => String(e.corretora ?? "")), "120"])].filter(Boolean).sort();
  const a = (r?.semEntrada ?? []).filter((l) => !corretora || String(l.corretora) === corretora);
  const b = (r?.sumiram ?? []).filter((e) => !corretora || String(e.corretora ?? "") === corretora);
  const c = (r?.genialSemPar ?? []).filter(() => !corretora || corretora === "120");
  const exportar = () => baixarCSV(csvLinhas(["Lista", "Contrato/Entrada", "Data", "Ativo", "Quantidade", "Vencimento", "Corretora"], [
    ...a.map((l) => ["Snapshot sem entrada", l.contrato, snap?.data, l.ativo, l.qtd, l.vencimento, l.corretora]),
    ...b.map((e) => ["Entrada sem snapshot nem evento", e.id, e.data_operacao, e.ativo, e.qtd_aberta, e.vencimento, e.corretora]),
    ...c.map((g) => ["Genial sem contrato nem entrada", "", g.data, g.papel, g.qtde, g.liquidacao, "120"]),
  ]), `Termos_Estoque_x_Entradas_${snap?.data ?? ""}.csv`);
  const Cont = ({ t, n }: { t: string; n: number }) => <div className="border-b pb-3"><p className="text-xs text-muted-foreground">{t}</p><p className={`text-2xl font-semibold tabular-nums ${n ? "text-amber-700" : "text-primary"}`}>{n}</p></div>;
  const vazio = (n: number) => <tr><td colSpan={n} className="p-4 text-center text-muted-foreground">Nenhum item.</td></tr>;
  return <div className="space-y-6 px-4 py-6 sm:px-6">
    <CabecalhoTermos titulo="Estoque x Entradas" sub={`Último snapshot: ${fmtData(snap?.data)} · Genial: ${genial.data ? `${fmtData(genial.data.data_devolucao)} (${genial.data.arquivo})` : "nenhuma devolução"}. Somente leitura.`} />
    {!d.pronto || !genial.isSuccess ? <p role="status">{d.erro || genial.isError ? "Não foi possível carregar." : "Carregando…"}</p> : !snap ? <p>Nenhum snapshot carregado.</p> : <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><Cont t="Em aberto no snapshot sem entrada" n={a.length} /><Cont t="Entradas abertas que sumiram sem evento" n={b.length} /><Cont t="Genial sem contrato nem entrada" n={c.length} /></div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs text-muted-foreground">Corretora<select aria-label="Corretora" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={corretora} onChange={(e) => setCorretora(e.target.value)}><option value="">Todas</option>{corretoras.map((x) => <option key={x}>{x}</option>)}</select></label>
        <Button variant="outline" onClick={exportar}><Download className="size-4" />Exportar CSV</Button>
      </div>
      <section className="space-y-2"><h2 className="font-semibold">(a) Contratos em aberto no snapshot sem entrada ({a.length})</h2>
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Contrato", "Ativo", "Quantidade", "Vencimento", "Corretora"]} /><tbody>{a.map((l) => <tr key={l.contrato} className="border-t"><td className="px-3 py-2">{l.contrato}</td><td className="px-3 py-2">{l.ativo}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(l.qtd)}</td><td className="px-3 py-2">{fmtData(l.vencimento)}</td><td className="px-3 py-2">{l.corretora}</td></tr>)}{!a.length && vazio(5)}</tbody></table></div></section>
      <section className="space-y-2"><h2 className="font-semibold">(b) Entradas em aberto fora do snapshot e sem evento ({b.length})</h2>
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Data da operação", "Ativo", "Qtd aberta", "Vencimento", "Corretora", "Contratos", "Status"]} /><tbody>{b.map((e) => <tr key={e.id} className="border-t"><td className="px-3 py-2">{fmtData(e.data_operacao)}</td><td className="px-3 py-2">{e.ativo}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(e.qtd_aberta)}</td><td className="px-3 py-2">{fmtData(e.vencimento)}</td><td className="px-3 py-2">{e.corretora ?? "—"}</td><td className="px-3 py-2">{e.contratos.join(", ") || "—"}</td><td className="px-3 py-2">{e.status}</td></tr>)}{!b.length && vazio(7)}</tbody></table></div></section>
      <section className="space-y-2"><h2 className="font-semibold">(c) Operações da Genial sem contrato em aberto nem entrada ({c.length})</h2>
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Data", "Papel", "Quantidade", "Vencimento"]} /><tbody>{c.map((g, i) => <tr key={i} className="border-t"><td className="px-3 py-2">{fmtData(g.data)}</td><td className="px-3 py-2">{g.papel}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(g.qtde)}</td><td className="px-3 py-2">{fmtData(g.liquidacao)}</td></tr>)}{!c.length && vazio(4)}</tbody></table></div></section>
    </>}
  </div>;
}
