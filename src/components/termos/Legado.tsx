import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fmtData } from "@/lib/termos";
import { ROTULO_ACEITO, type Aceite, type FiltroAceite, type ListaAceite, type MarcaLegado } from "@/lib/termos-legado";
import { CHAVE_ADM } from "./dadosAdm";
import { CampoData } from "./CampoData";

/** "Aceito (legado)" badge with who/when/note, or the button that records one (mandatory note). */
export function AceiteLegado({ lista, chave, aceite }: { lista: ListaAceite; chave: string; aceite: Aceite | null }) {
  const qc = useQueryClient(); const [erro, setErro] = useState("");
  if (aceite) return <span title={aceite.observacao} className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-900">{ROTULO_ACEITO} · {aceite.aceito_por} em {new Date(aceite.aceito_em).toLocaleDateString("pt-BR")}<span className="block text-[11px] opacity-80">{aceite.observacao}</span></span>;
  const aceitar = async () => {
    const obs = window.prompt("Observação para marcar como Aceito (legado) — obrigatória:")?.trim();
    if (!obs) { if (obs === "") setErro("A observação é obrigatória."); return; }
    const { error } = await supabase.from("termos_aceites").insert({ lista, chave, observacao: obs });
    setErro(error ? "Não foi possível gravar o aceite." : "");
    await qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "aceites"] });
  };
  return <span><Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void aceitar()}>Aceitar (legado)</Button>{erro && <span role="alert" className="block text-xs text-destructive">{erro}</span>}</span>;
}
export function SeletorAceite({ valor, alterar, aceitos }: { valor: FiltroAceite; alterar: (v: FiltroAceite) => void; aceitos: number }) {
  return <label className="space-y-1 text-xs text-muted-foreground">Situação<select aria-label="Situação" className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={valor} onChange={(e) => alterar(e.target.value as FiltroAceite)}>
    <option value="pendentes">Pendentes</option><option value="aceitos">{ROTULO_ACEITO} ({aceitos})</option><option value="todos">Todos</option></select></label>;
}
export const SeloLegado = ({ m }: { m: MarcaLegado }) => !m ? null : <span className={`ml-1 inline-block rounded px-1.5 py-0.5 text-[11px] ${m === "pre-app" ? "bg-slate-200 text-slate-700" : "bg-sky-100 text-sky-900"}`} title={m === "pre-app" ? "Somente leitura: anterior à data de corte e não confirmado por snapshot do administrador" : "Confirmado por snapshot do administrador"}>{m}</span>;

/** Admin-editable legacy cut-off date. */
export function EditorCorte({ corte, por, em }: { corte: string; por?: string | undefined; em?: string | undefined }) {
  const qc = useQueryClient(); const [v, setV] = useState(""); const [msg, setMsg] = useState("");
  const salvar = async () => {
    if (!v || !window.confirm(`Alterar a data de corte do legado de ${fmtData(corte)} para ${fmtData(v)}?`)) return;
    const { error } = await supabase.from("termos_legado_config").upsert({ id: true, data_corte: v, atualizado_em: new Date().toISOString() });
    setMsg(error ? "Não foi possível salvar." : "Data de corte atualizada."); setV("");
    await qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "corte"] });
  };
  return <div className="flex flex-wrap items-end gap-2 rounded-md border p-3 text-sm">
    <div><p className="text-xs text-muted-foreground">Data de corte do legado</p><p className="font-semibold">{fmtData(corte)}</p>{por && <p className="text-xs text-muted-foreground">por {por}{em ? ` em ${new Date(em).toLocaleDateString("pt-BR")}` : ""}</p>}</div>
    <CampoData valor={v} alterar={setV} /><Button size="sm" variant="outline" disabled={!v} onClick={() => void salvar()}>Alterar</Button>{msg && <span role="status" className="text-xs">{msg}</span>}
  </div>;
}
