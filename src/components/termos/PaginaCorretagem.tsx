import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calcularCorretagem, parametroPadrao, resumirCorretagem, type ParametroCorretagem } from "@/lib/termos-corretagem";
import { lerIndicesCorretagem } from "@/lib/termos-processamento.functions";
import { fmtData, fmtQtd, fmtBRL } from "@/lib/termos";
import { useDadosAdm, CHAVE_ADM } from "./dadosAdm";
import { CabecalhoTermos, Th } from "./Cabecalho";

function Parametro({ p, salvo }: { p: ParametroCorretagem; salvo: () => void }) {
  const [valor, setValor] = useState(p), [msg, setMsg] = useState(""); const [ocupado, setOcupado] = useState(false);
  const salvar = async () => {
    if (valor.percentual_divisao < 0 || valor.percentual_divisao > 100 || !Number.isFinite(valor.percentual_divisao)) { setMsg("Divisão deve estar entre 0% e 100%."); return; }
    setOcupado(true);
    const { error } = await supabase.from("termos_corretagem_parametros").upsert({ ...valor, atualizado_em: new Date().toISOString() });
    setMsg(error ? "Não foi possível salvar." : "Salvo."); setOcupado(false); if (!error) salvo();
  };
  return <tr className="border-t"><td className="px-3 py-2">{p.corretora}</td><td className="px-3 py-2"><Input className="w-24" aria-label={`Divisão corretora ${p.corretora}`} type="number" min="0" max="100" step="0.01" value={valor.percentual_divisao} onChange={(e) => setValor({ ...valor, percentual_divisao: Number(e.target.value) })} /></td>
    <td className="px-3 py-2"><label className="flex items-center gap-2"><input type="checkbox" checked={valor.vale_vencimento} onChange={(e) => setValor({ ...valor, vale_vencimento: e.target.checked })} />Sim</label></td>
    <td className="px-3 py-2"><label className="flex items-center gap-2"><input type="checkbox" checked={valor.vencimento_confirmado} onChange={(e) => setValor({ ...valor, vencimento_confirmado: e.target.checked })} />Confirmado</label></td>
    <td className="px-3 py-2"><Input className="w-28" aria-label={`Rebate corretora ${p.corretora}`} type="number" step="0.01" value={valor.rebate ?? ""} onChange={(e) => setValor({ ...valor, rebate: e.target.value === "" ? null : Number(e.target.value) })} /></td>
    <td className="px-3 py-2"><select aria-label={`Unidade rebate ${p.corretora}`} className="h-9 rounded-md border bg-background px-2" value={valor.rebate_unidade ?? ""} onChange={(e) => setValor({ ...valor, rebate_unidade: e.target.value || null })}><option value="">A confirmar</option><option value="percentual">%</option><option value="reais">R$</option></select></td>
    <td className="px-3 py-2"><Button size="sm" variant="outline" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? "Salvando…" : "Salvar"}</Button><p role="status" className="text-xs">{msg}</p></td></tr>;
}
export function PaginaCorretagem() {
  const d = useDadosAdm(), qc = useQueryClient(); const lerIndices = useServerFn(lerIndicesCorretagem);
  const [modo, setModo] = useState<"contrato" | "corretora" | "mes">("contrato"), [corretora, setCorretora] = useState(""), [mes, setMes] = useState("");
  const parametros = useQuery({ queryKey: [...CHAVE_ADM, "corretagem-parametros"], queryFn: async () => { const r = await supabase.from("termos_corretagem_parametros").select("*"); if (r.error) throw r.error; return r.data; } });
  const inicio = d.entradas.map((e) => e.data_operacao).filter(Boolean).sort()[0] ?? "2026-01-01";
  const fim = d.processamento?.eventos.map((e) => e.data).sort().at(-1) ?? "2026-12-01";
  const indices = useQuery({ queryKey: [...CHAVE_ADM, "indices-corretagem", inicio, fim], queryFn: () => lerIndices({ data: { inicio, fim } }), enabled: d.pronto });
  const ps = useMemo(() => {
    const codigos = new Set([...(parametros.data ?? []).map((p) => p.corretora), ...(d.processamento?.eventos ?? []).map((e) => e.corretora)]);
    return [...codigos].filter((c) => c !== "186").sort().map((c) => parametros.data?.find((p) => p.corretora === c) ?? parametroPadrao(c));
  }, [parametros.data, d.processamento]);
  const linhas = useMemo(() => (d.processamento?.eventos ?? []).flatMap((e) => {
    // Financial meaning is held pending confirmation: no invented monetary results.
    const entrada = d.entradas.find((x) => x.contratos?.includes(e.contrato) || e.origens?.some((o) => x.contratos?.includes(o.contrato)));
    const p = ps.find((p) => p.corretora === e.corretora) ?? parametroPadrao(e.corretora);
    const r = calcularCorretagem({ contrato: e.contrato, corretora: e.corretora, ativo: e.ativo, data_operacao: entrada?.data_operacao ?? null, data_liquidacao: e.data, tipo: e.tipo, qtd: e.qtd, valor: null, juros_embutidos: null }, p, indices.data ?? [], d.feriados);
    return r ? [r] : [];
  }).filter((l) => (!corretora || l.corretora === corretora) && (!mes || l.data_liquidacao.startsWith(mes))), [d.processamento, d.entradas, d.feriados, indices.data, ps, corretora, mes]);
  const grupos = modo === "contrato" ? [] : resumirCorretagem(linhas, modo);
  return <div className="space-y-6 px-4 py-6 sm:px-6"><CabecalhoTermos titulo="Corretagem e rebate" sub="Controle de todas as corretoras executoras · carrying broker 186 excluída · e-mail somente Genial (120)." />
    {!d.pronto || parametros.isPending || indices.isPending ? <p>{d.erro ? "Não foi possível carregar os dados." : "Carregando…"}</p> : <>
      <section className="space-y-3"><h2 className="font-semibold">Parâmetros por corretora</h2><div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Corretora", "Divisão (%)", "Vale para vencimento", "Confirmação", "Rebate", "Unidade", ""]} /><tbody>{ps.map((p) => <Parametro key={`${p.corretora}|${p.percentual_divisao}|${p.vencimento_confirmado}|${p.rebate}`} p={p} salvo={() => void qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "corretagem-parametros"] })} />)}</tbody></table></div></section>
      {indices.isError && <p role="alert" className="text-destructive">Não foi possível carregar o CDI; nenhum valor foi estimado.</p>}
      <p role="status" className="rounded-md border border-border bg-muted p-3 text-sm">Base financeira e definição dos juros embutidos aguardam confirmação. Valores a pagar permanecem em branco. Rebate informado não é descontado automaticamente.</p>
      <div className="flex flex-wrap items-end gap-3"><label className="text-xs text-muted-foreground">Visão<select aria-label="Visão da corretagem" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}><option value="contrato">Por contrato</option><option value="corretora">Por corretora</option><option value="mes">Por mês e corretora</option></select></label>
        <label className="text-xs text-muted-foreground">Corretora<select aria-label="Filtro corretora" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={corretora} onChange={(e) => setCorretora(e.target.value)}><option value="">Todas</option>{ps.map((p) => <option key={p.corretora}>{p.corretora}</option>)}</select></label>
        <label className="text-xs text-muted-foreground">Mês<Input aria-label="Mês da corretagem" type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label><p className="text-sm text-muted-foreground">{linhas.length} contratos/eventos · {linhas.filter((l) => l.lacunas.length).length} pendentes</p></div>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm">{modo === "contrato" ? <><Th c={["Corretora", "Contrato", "Ativo", "Operação", "Liquidação", "Qtd", "Carrego", "Resultado", "A pagar", "Lacunas"]} /><tbody>{linhas.map((l, i) => <tr key={`${l.contrato}|${l.data_liquidacao}|${i}`} className="border-t"><td className="px-3 py-2">{l.corretora}</td><td className="px-3 py-2">{l.contrato}</td><td className="px-3 py-2">{l.ativo}</td><td className="whitespace-nowrap px-3 py-2">{fmtData(l.data_operacao)}</td><td className="whitespace-nowrap px-3 py-2">{fmtData(l.data_liquidacao)}</td><td className="px-3 py-2">{fmtQtd(l.qtd)}</td><td className="px-3 py-2">{fmtBRL(l.carrego)}</td><td className="px-3 py-2">{fmtBRL(l.resultado)}</td><td className="px-3 py-2">{fmtBRL(l.valor_pagar)}</td><td className="min-w-64 px-3 py-2 text-xs text-muted-foreground">{l.lacunas.join("; ")}</td></tr>)}</tbody></> : <><Th c={[modo === "mes" ? "Mês · corretora" : "Corretora", "Calculados", "Pendentes", "A pagar (calculados)"]} /><tbody>{grupos.map((g) => <tr key={g.grupo} className="border-t"><td className="px-3 py-2">{g.grupo}</td><td className="px-3 py-2">{g.calculados}</td><td className="px-3 py-2">{g.pendentes}</td><td className="px-3 py-2">{g.calculados ? fmtBRL(g.valor_pagar) : "—"}</td></tr>)}</tbody></>}</table></div>
    </>}
  </div>;
}