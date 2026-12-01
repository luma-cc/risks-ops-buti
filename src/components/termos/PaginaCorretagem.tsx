import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calcularCorretagem, diferencaSelic, idaDaPlanilha, parametroPadrao, resumirCorretagem, type ParametroCorretagem } from "@/lib/termos-corretagem";
import type { LinhaGenial, Selic } from "@/lib/genial";
import { lerIndicesCorretagem } from "@/lib/termos-processamento.functions";
import { fmtData, fmtQtd, fmtBRL } from "@/lib/termos";
import { useDadosAdm, CHAVE_ADM } from "./dadosAdm";
import { CabecalhoTermos, Selo, Th } from "./Cabecalho";

const td = "px-3 py-2 whitespace-nowrap";
const fmtFator = (n: number | null) => (n == null ? "—" : n.toFixed(8));
const fmtPct = (n: number | null) => (n == null ? "—" : `${n.toFixed(4)}%`);

function Parametro({ p, salvo }: { p: ParametroCorretagem; salvo: () => void }) {
  const [v, setV] = useState(p), [msg, setMsg] = useState(""), [ocupado, setOcupado] = useState(false);
  const salvar = async () => {
    if (!Number.isFinite(v.custo_b3) || v.custo_b3 < 0 || v.custo_b3 >= 100) { setMsg("Custo B3 inválido."); return; }
    if (v.percentual_divisao != null && (v.percentual_divisao < 0 || v.percentual_divisao > 100)) { setMsg("Divisão deve estar entre 0% e 100%."); return; }
    setOcupado(true);
    const { error } = await supabase.from("termos_corretagem_parametros").upsert({ ...v, atualizado_em: new Date().toISOString() });
    setMsg(error ? "Não foi possível salvar." : "Salvo."); setOcupado(false); if (!error) salvo();
  };
  const num = (s: string) => (s === "" ? null : Number(s));
  return <tr className="border-t"><td className={td}>{p.corretora}</td>
    <td className={td}><Input className="w-28" aria-label={`Custo B3 corretora ${p.corretora}`} type="number" min="0" step="0.0001" value={v.custo_b3} onChange={(e) => setV({ ...v, custo_b3: Number(e.target.value) })} /></td>
    <td className={td}><Input className="w-24" aria-label={`Divisão corretora ${p.corretora}`} type="number" min="0" max="100" step="0.01" value={v.percentual_divisao ?? ""} onChange={(e) => setV({ ...v, percentual_divisao: num(e.target.value) })} /></td>
    <td className={td}><select aria-label={`Vale para vencimento ${p.corretora}`} className="h-9 rounded-md border bg-background px-2" value={v.vale_vencimento == null ? "" : String(v.vale_vencimento)} onChange={(e) => setV({ ...v, vale_vencimento: e.target.value === "" ? null : e.target.value === "true" })}><option value="">—</option><option value="true">Sim</option><option value="false">Não</option></select></td>
    <td className={td}><Input className="w-28" aria-label={`Rebate corretora ${p.corretora}`} type="number" step="0.01" value={v.rebate ?? ""} onChange={(e) => setV({ ...v, rebate: num(e.target.value) })} /></td>
    <td className={td}><Button size="sm" variant="outline" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? "Salvando…" : "Salvar"}</Button><p role="status" className="text-xs">{msg}</p></td></tr>;
}

export function PaginaCorretagem() {
  const d = useDadosAdm(), qc = useQueryClient(); const lerIndices = useServerFn(lerIndicesCorretagem);
  const [modo, setModo] = useState<"contrato" | "corretora" | "mes">("contrato"), [corretora, setCorretora] = useState(""), [mes, setMes] = useState("");
  const parametros = useQuery({ queryKey: [...CHAVE_ADM, "corretagem-parametros"], queryFn: async () => { const r = await supabase.from("termos_corretagem_parametros").select("corretora,custo_b3,percentual_divisao,vale_vencimento,rebate"); if (r.error) throw r.error; return r.data as ParametroCorretagem[]; } });
  const planilha = useQuery({ queryKey: [...CHAVE_ADM, "corretagem-planilha"], queryFn: async () => {
    const r = await supabase.from("termos_genial_uploads").select("data_devolucao,linhas,selic").order("data_devolucao", { ascending: false }).order("enviado_em", { ascending: false }).limit(1);
    if (r.error) throw r.error; const u = r.data[0]; return u ? { data: u.data_devolucao, linhas: u.linhas as unknown as LinhaGenial[], selic: u.selic as unknown as Selic } : null;
  } });
  const inicio = d.entradas.map((e) => e.data_operacao).filter(Boolean).sort()[0] ?? "2026-01-01";
  const fim = d.processamento?.eventos.map((e) => e.data).sort().at(-1) ?? "2026-12-01";
  const indices = useQuery({ queryKey: [...CHAVE_ADM, "indices-corretagem", inicio, fim], queryFn: () => lerIndices({ data: { inicio, fim } }), enabled: d.pronto });
  const ps = useMemo(() => {
    const codigos = new Set([...(parametros.data ?? []).map((p) => p.corretora), ...(d.processamento?.eventos ?? []).map((e) => e.corretora)]);
    return [...codigos].filter((c) => c !== "186").sort().map((c) => { const p = parametros.data?.find((x) => x.corretora === c); return p ? { ...p, custo_b3: Number(p.custo_b3) } : parametroPadrao(c); });
  }, [parametros.data, d.processamento]);
  const todas = useMemo(() => (d.processamento?.eventos ?? []).flatMap((e) => {
    const entrada = d.entradas.find((x) => x.contratos?.includes(e.contrato) || e.origens?.some((o) => x.contratos?.includes(o.contrato)));
    const p = ps.find((x) => x.corretora === e.corretora) ?? parametroPadrao(e.corretora);
    const data_operacao = entrada?.data_operacao ?? null;
    const ida_planilha = e.corretora === "120" ? idaDaPlanilha(planilha.data?.linhas ?? [], data_operacao, e.ativo, e.qtd) : null;
    const r = calcularCorretagem({ contrato: e.contrato, corretora: e.corretora, ativo: e.ativo, data_operacao, data_liquidacao: e.data, tipo: e.tipo, qtd: e.qtd, preco_spot: entrada?.preco_spot ?? null, preco_termo: entrada?.preco_termo ?? null, ida_planilha }, p, indices.data ?? [], d.feriados);
    if (r && !entrada) r.lacunas.unshift("Entrada da operação não encontrada");
    return r ? [{ ...r, dif_selic: diferencaSelic(r, planilha.data?.selic ?? []) }] : [];
  }), [d.processamento, d.entradas, d.feriados, indices.data, ps, planilha.data]);
  const linhas = todas.filter((l) => (!corretora || l.corretora === corretora) && (!mes || l.data_liquidacao.startsWith(mes)));
  const grupos = modo === "contrato" ? [] : resumirCorretagem(linhas, modo);
  const difSelic = linhas.filter((l) => l.dif_selic != null && Math.abs(l.dif_selic) > 1e-8);
  const lacunasCdi = [...new Set(linhas.flatMap((l) => l.lacunas.filter((x) => x.startsWith("CDI ausente"))))].sort();
  return <div className="space-y-6 px-4 py-6 sm:px-6"><CabecalhoTermos titulo="Corretagem e rebate" sub="Resultado 100% por contrato · todas as corretoras executoras · carrying broker 186 excluída." />
    {!d.pronto || parametros.isPending || indices.isPending ? <p>{d.erro ? "Não foi possível carregar os dados." : "Carregando…"}</p> : <>
      <section className="space-y-3"><h2 className="font-semibold">Parâmetros por corretora</h2>
        <p className="text-sm text-muted-foreground">Divisão, vencimento e rebate ficam guardados para conferir a reversão da Genial e não entram no cálculo.</p>
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Corretora", "Custo B3 (%)", "Divisão (%)", "Vale para vencimento", "Rebate", ""]} /><tbody>{ps.map((p) => <Parametro key={`${p.corretora}|${p.custo_b3}|${p.percentual_divisao}|${p.vale_vencimento}|${p.rebate}`} p={p} salvo={() => void qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "corretagem-parametros"] })} />)}</tbody></table></div></section>
      {indices.isError && <p role="alert" className="text-destructive">Não foi possível carregar o CDI; nenhum valor foi estimado.</p>}
      <p className="rounded-md border bg-muted p-3 text-sm">Resultado = valor crédito − IDA × (CDI liquidação ÷ CDI D+2). {planilha.data ? `IDA da planilha Genial de ${fmtData(planilha.data.data)} quando houver; demais linhas usam FIN PREGÃO × (1 + custo B3).` : "Nenhuma planilha Genial carregada: todo IDA é estimado."}</p>
      {!!lacunasCdi.length && <p role="alert" className="rounded-md border border-destructive p-3 text-sm">Lacunas no CDI (sem estimativa): {lacunasCdi.map((x) => fmtData(x.slice(-10))).join(", ")}.</p>}
      {!!difSelic.length && <p role="alert" className="rounded-md border border-destructive p-3 text-sm">{difSelic.length} linha(s) com taxa de carrego diferente da aba selic da Genial (maior diferença {fmtFator(Math.max(...difSelic.map((l) => Math.abs(l.dif_selic!))))}).</p>}
      <div className="flex flex-wrap items-end gap-3"><label className="text-xs text-muted-foreground">Visão<select aria-label="Visão da corretagem" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}><option value="contrato">Por contrato</option><option value="corretora">Por corretora</option><option value="mes">Por mês e corretora</option></select></label>
        <label className="text-xs text-muted-foreground">Corretora<select aria-label="Filtro corretora" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={corretora} onChange={(e) => setCorretora(e.target.value)}><option value="">Todas</option>{ps.map((p) => <option key={p.corretora}>{p.corretora}</option>)}</select></label>
        <label className="text-xs text-muted-foreground">Mês<Input aria-label="Mês da corretagem" type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
        <p className="text-sm text-muted-foreground">{linhas.length} eventos · {linhas.filter((l) => l.resultado == null).length} pendentes · {linhas.filter((l) => l.ida_estimado).length} com IDA estimado</p></div>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm">{modo === "contrato" ? <><Th c={["Corretora", "Contrato", "Ativo", "Operação", "D+2", "Liquidação", "Qtd", "FIN PREGÃO", "Taxa", "Valor crédito", "IDA", "Dif. IDA", "Taxa carrego", "Custo carrego", "Resultado (100%)", "Lacunas"]} />
        <tbody>{linhas.map((l, i) => <tr key={`${l.contrato}|${l.data_liquidacao}|${i}`} className="border-t"><td className={td}>{l.corretora}</td><td className={td}>{l.contrato}</td><td className={td}>{l.ativo}</td><td className={td}>{fmtData(l.data_operacao)}</td><td className={td}>{fmtData(l.d2)}</td><td className={td}>{fmtData(l.data_liquidacao)}</td><td className={`${td} text-right`}>{fmtQtd(l.qtd)}</td><td className={`${td} text-right`}>{fmtBRL(l.fin_pregao)}</td><td className={`${td} text-right`}>{fmtPct(l.taxa)}</td><td className={`${td} text-right`}>{fmtBRL(l.valor_credito)}</td>
          <td className={`${td} text-right`}>{fmtBRL(l.ida)} {l.ida_estimado && l.ida != null && <Selo t="IDA estimado" alerta />}</td><td className={`${td} text-right`}>{fmtBRL(l.dif_ida)}</td><td className={`${td} text-right`}>{fmtFator(l.taxa_carrego)}</td><td className={`${td} text-right`}>{fmtBRL(l.custo_carrego)}</td><td className={`${td} text-right font-medium`}>{fmtBRL(l.resultado)}</td><td className="min-w-64 px-3 py-2 text-xs text-muted-foreground">{l.lacunas.join("; ")}</td></tr>)}</tbody></>
        : <><Th c={[modo === "mes" ? "Mês · corretora" : "Corretora", "Calculados", "IDA estimado", "Pendentes", "Resultado (100%)"]} /><tbody>{grupos.map((g) => <tr key={g.grupo} className="border-t"><td className={td}>{g.grupo}</td><td className={td}>{g.calculados}</td><td className={td}>{g.estimados}</td><td className={td}>{g.pendentes}</td><td className={td}>{g.calculados ? fmtBRL(g.resultado) : "—"}</td></tr>)}</tbody></>}</table></div>
    </>}
  </div>;
}
