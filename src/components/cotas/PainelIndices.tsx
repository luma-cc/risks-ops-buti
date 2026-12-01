import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { consultarPainelIndices, salvarApelidoCotas, salvarLimiteAlerta } from "@/lib/cotas-mrd.functions";
import { SERIES_MRD, type SerieMrd } from "@/lib/cotas-mrd";
import { isoParaBr } from "@/lib/cotas";

const dataHora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
const num = (v: number | string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 10 });

function LinhaNaoMapeado({ nome, sugestao, fundos, salvar }: { nome: string; sugestao: string | null; fundos: string[]; salvar: (alvo: string, tipo: "fundo" | "indice") => void }) {
  const [alvo, setAlvo] = useState(sugestao ?? "");
  return <tr className="border-t"><td className="px-3 py-2">{nome}</td><td className="px-3 py-2"><Select value={alvo} onValueChange={setAlvo}><SelectTrigger aria-label={`Apelido de ${nome}`} className="h-8 w-64"><SelectValue placeholder="Escolher fundo ou índice" /></SelectTrigger><SelectContent>{SERIES_MRD.map((s) => <SelectItem key={s} value={`indice:${s}`}>Índice · {s}</SelectItem>)}{fundos.map((f) => <SelectItem key={f} value={f}>{f}{f === sugestao ? " (sugerido)" : ""}</SelectItem>)}</SelectContent></Select></td>
    <td className="px-3 py-2"><Button size="sm" disabled={!alvo} onClick={() => alvo.startsWith("indice:") ? salvar(alvo.slice(7), "indice") : salvar(alvo, "fundo")}>Confirmar</Button></td></tr>;
}

export function PainelIndices() {
  const qc = useQueryClient();
  const consultar = useServerFn(consultarPainelIndices), salvarAp = useServerFn(salvarApelidoCotas), salvarLim = useServerFn(salvarLimiteAlerta);
  const q = useQuery({ queryKey: ["cotas", "painel-indices"], queryFn: () => consultar({ data: {} }) });
  const [erro, setErro] = useState("");
  const ap = useMutation({ mutationFn: (v: { nome: string; tipo: "fundo" | "indice"; alvo: string }) => salvarAp({ data: v }), onSuccess: () => qc.invalidateQueries({ queryKey: ["cotas", "painel-indices"] }), onError: (e) => setErro(e instanceof Error ? e.message : "Falha ao salvar.") });
  const lim = useMutation({ mutationFn: (v: { serie: SerieMrd; limite: number }) => salvarLim({ data: v }), onSuccess: () => qc.invalidateQueries({ queryKey: ["cotas", "painel-indices"] }), onError: (e) => setErro(e instanceof Error ? e.message : "Falha ao salvar.") });
  if (q.isPending) return <p className="mb-4 text-sm text-muted-foreground">Carregando situação dos índices...</p>;
  if (q.isError || !q.data) return <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível carregar a situação dos índices.</p>;
  const d = q.data;
  return <section aria-label="Situação dos índices" className="mb-5 space-y-4 rounded-md border p-4 text-sm">
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{d.ultimas.map((u) => <div key={u.serie} className="rounded border p-2"><p className="text-xs text-muted-foreground">{u.nome}</p><p className="font-semibold">{u.data ? isoParaBr(u.data) : "—"}</p></div>)}</div>
    <p className="text-muted-foreground">Último mrd lido: {d.ultimaLeitura ? <><span className="font-medium text-foreground">{d.ultimaLeitura.arquivo}</span> · pasta {isoParaBr(d.ultimaLeitura.pasta)} · lido em {dataHora(d.ultimaLeitura.lido_em)}</> : "nenhum ainda"}</p>
    {d.ultimaLeitura?.erros.map((e) => <p key={e} role="alert" className="text-destructive">{e}</p>)}
    {erro && <p role="alert" className="text-destructive">{erro}</p>}
    <div><h3 className="mb-1 font-semibold">Avisos ({d.alertas.length})</h3>{d.alertas.length === 0 ? <p className="text-muted-foreground">Nenhum aviso nos últimos 15 dias.</p> : <ul className="space-y-1">{d.alertas.map((a, i) => <li key={i} className="flex gap-2 text-warning-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{a.mensagem.replace(/(\d{4})-(\d{2})-(\d{2})/g, "$3/$2/$1")}</li>)}</ul>}</div>
    <details><summary className="cursor-pointer font-semibold">Limites de variação diária</summary><div className="mt-2 flex flex-wrap gap-3">{SERIES_MRD.filter((s) => s !== "cdi").map((s) => <label key={s} className="flex items-center gap-2 text-xs">{d.nomes[s]}<Input aria-label={`Limite ${d.nomes[s]} (%)`} className="h-8 w-20" type="number" step="0.1" defaultValue={d.limites[s] !== undefined ? (d.limites[s]! * 100).toString() : ""} placeholder="sem" onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (e.target.value && v > 0 && v < 100 && v / 100 !== d.limites[s]) lim.mutate({ serie: s, limite: v / 100 }); }} />%</label>)}</div></details>
    <details open={d.naoMapeados.length > 0}><summary className="cursor-pointer font-semibold">Não mapeados ({d.naoMapeados.length})</summary>{d.naoMapeados.length > 0 && <table className="mt-2 w-full text-xs"><thead className="text-left text-muted-foreground"><tr><th className="px-3 py-1">Nome no mrd</th><th className="px-3 py-1">Associar a</th><th /></tr></thead><tbody>{d.naoMapeados.map((n) => <LinhaNaoMapeado key={n.nome} nome={n.nome} sugestao={n.sugestao} fundos={d.fundos.map((f) => f.cod_carteira)} salvar={(alvo, tipo) => ap.mutate({ nome: n.nome, tipo, alvo })} />)}</tbody></table>}</details>
    <details><summary className="cursor-pointer font-semibold">Apelidos de ativos ({d.apelidos.length})</summary><table className="mt-2 w-full text-xs"><thead className="text-left text-muted-foreground"><tr><th className="px-3 py-1">Nome</th><th className="px-3 py-1">Tipo</th><th className="px-3 py-1">Associado a</th><th className="px-3 py-1">Confirmado</th></tr></thead><tbody>{d.apelidos.map((a) => <tr key={a.apelido} className="border-t"><td className="px-3 py-1">{a.nome}</td><td className="px-3 py-1">{a.tipo === "indice" ? "Índice" : "Fundo"}</td><td className="px-3 py-1">{a.alvo}</td><td className="px-3 py-1">{a.confirmado_por} · {dataHora(a.confirmado_em)}</td></tr>)}</tbody></table><p className="mt-1 text-xs text-muted-foreground">Para trocar uma associação, escolha de novo na lista de não mapeados após a próxima leitura.</p></details>
    <details><summary className="cursor-pointer font-semibold">Revisões de índices ({d.revisoes.length})</summary>{d.revisoes.length === 0 ? <p className="mt-2 text-muted-foreground">Nenhuma revisão registrada.</p> : <div className="mt-2 max-h-72 overflow-auto"><table className="w-full text-xs tabular-nums"><thead className="sticky top-0 bg-muted text-left"><tr>{["Data", "Série", "Valor antigo", "Valor novo", "Arquivo", "Quando"].map((h) => <th key={h} className="px-3 py-1">{h}</th>)}</tr></thead><tbody>{d.revisoes.map((r) => <tr key={r.id} className="border-t"><td className="px-3 py-1">{isoParaBr(r.data)}</td><td className="px-3 py-1">{d.nomes[r.serie as SerieMrd] ?? r.serie}</td><td className="px-3 py-1 text-right">{num(r.valor_antigo)}</td><td className="px-3 py-1 text-right">{num(r.valor_novo)}</td><td className="px-3 py-1">{r.arquivo}</td><td className="px-3 py-1">{dataHora(r.revisado_em)}</td></tr>)}</tbody></table></div>}<p className="mt-1 text-xs text-muted-foreground">O IPCA é recalculado pró-rata, então revisões nele são esperadas.</p></details>
  </section>;
}
