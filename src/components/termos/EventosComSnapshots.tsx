import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
import { eventosVigentes } from "@/lib/termos-eventos";
import { fmtData, type EmAberto, type Evento, type Eventos } from "@/lib/termos";
import { useDadosAdm } from "./dadosAdm";
import { SecaoEventos } from "./SecaoEventos";
import { marcaLegado } from "@/lib/termos-legado";

function EventosReprocessados() {
  const d = useDadosAdm(); const p = d.processamento;
  if (!d.pronto || !d.emAberto || !p) return <p role="status">{d.erro ? "Não foi possível conferir os eventos." : "Conferindo os snapshots…"}</p>;
  const fundoPorConta = new Map<string, string>();
  for (const e of d.eventos) if (e.conta && e.fundo) fundoPorConta.set(e.conta, e.fundo);
  const nomes = new Map(d.eventos.map((e) => [String(e.corretora), e.corretora_nome]));
  const historicos = eventosVigentes(d.eventos, p.eventos, p.primeiraData, p.trocas);
  const consolidado: Evento[] = [
    ...historicos.map((e) => ({ ...e, fundo: e.fundo ?? fundoPorConta.get(e.conta ?? "") ?? e.conta ?? "", valor: e.valor ?? null, contratos: e.contrato ? 1 : null, aproximada: false, fonte: e.fonte ?? "histórico", estado: "Histórico sem snapshot", legado: marcaLegado(e.data, d.corte, false) })),
    ...p.eventos.map((e) => ({ ...e, fonte: "snapshot_adm", fundo: fundoPorConta.get(e.conta) ?? e.conta, corretora_nome: nomes.get(e.corretora) ?? e.corretora, contratos: 1, aproximada: e.lacuna, estado: "Vigente", legado: marcaLegado(e.data, d.corte, true), contrato_original: e.origens?.map((o) => o.contrato).join(", ") })),
    ...p.conferencia.filter((c) => c.estado === "Substituído" && c.historico).flatMap((c) => c.historico ? [{ ...c.historico, fundo: c.historico.fundo ?? "", valor: c.historico.valor ?? null, contratos: c.historico.contrato ? 1 : null, aproximada: false, fonte: c.historico.fonte ?? "histórico", estado: "Substituído" }] : []),
    ...p.substituidosSnapshots.map((e) => ({ ...e, fundo: e.fundo ?? fundoPorConta.get(e.conta ?? "") ?? "", valor: e.valor ?? null, contratos: 1, aproximada: false, fonte: "snapshot_adm", estado: "Substituído" })),
    ...p.trocas.map((t) => ({ data: t.data, tipo: "Troca de ticker (renumeração)", ativo: `${t.de} → ${t.para}`, contrato: (t.antigos ?? []).map((l) => l.contrato).join(", ") || t.contrato, fundo: fundoPorConta.get(t.antigos?.[0]?.conta ?? "") ?? "", corretora: t.antigos?.[0]?.corretora ?? "", vencimento: t.antigos?.[0]?.vencimento ?? "", qtd: (t.antigos ?? []).reduce((s, l) => s + l.qtd, 0), valor: null, contratos: t.antigos?.length ?? 1, aproximada: false, fonte: "snapshot_adm", estado: "Vigente" })),
  ];
  return <><p className="text-sm text-muted-foreground">Conferência desde {fmtData(p.primeiraData)} · versões anteriores preservadas.</p><SecaoEventos ev={{ consolidado }} dataRef={d.emAberto.data_ref} fundos={d.emAberto.fundos} /></>;
}
/** Public JSON remains public; private snapshot details are only loaded for a verified admin session. */
export function useEhAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let ativo = true;
    const conferir = async () => {
      const s = await supabase.auth.getSession();
      if (!s.data.session) { if (ativo) setAdmin(false); return; }
      const r = await supabase.rpc("cotas_admin"); if (ativo) setAdmin(!r.error && r.data === true);
    };
    void conferir();
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(() => void conferir(), 0); });
    return () => { ativo = false; data.subscription.unsubscribe(); };
  }, []);
  return admin;
}
export function EventosComSnapshots({ ev, d }: { ev: Eventos; d: EmAberto }) {
  const admin = useEhAdmin();
  return admin ? <PortaoCotas><SoAdmin><EventosReprocessados /></SoAdmin></PortaoCotas> : <SecaoEventos ev={ev} dataRef={d.data_ref} fundos={d.fundos} />;
}