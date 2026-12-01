import { useQueries, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { reprocessarTermos } from "@/lib/termos-processamento.functions";
import { supabase } from "@/integrations/supabase/client";
import { termosQuery, type EmAberto } from "@/lib/termos";
import type { CorrecaoData, EventoTermos, Lote, Snapshot } from "@/lib/termos-adm";
import { DATA_CORTE_PADRAO, type Aceite } from "@/lib/termos-legado";

export const CHAVE_ADM = ["termos-adm"] as const;
const ler = <T,>(nome: string, fn: () => PromiseLike<{ data: unknown; error: unknown }>) => ({
  queryKey: [...CHAVE_ADM, nome],
  queryFn: async () => { const { data, error } = await fn(); if (error) throw error; return data as T; },
});
export interface EntradaJson { id: string; data_operacao: string; vencimento: string; prazo: number | null; fundo: string; ativo: string; preco_termo: number | null; preco_spot?: number | null; contratos: string[] }

/** Admin-only data for phase 3B pages plus the Termos JSON files. */
export function useDadosAdm() {
  const snapshots = useQuery(ler<Snapshot[]>("snapshots", () => supabase.from("termos_snapshots").select("id,data,hash,arquivo,enviado_em,enviado_por,linhas").order("data")));
  const correcoes = useQuery(ler<CorrecaoData[]>("correcoes", () => supabase.from("termos_correcoes_data").select("origem,chave,campo,valor_original,valor_corrigido,corrigido_em,corrigido_por")));
  const lotes = useQuery(ler<Lote[]>("lotes", () => supabase.from("termos_genial_lotes").select("id,tipo,corrige_lote_id,inicio,fim,chaves,eventos,alteracoes,marcado_em,marcado_por").order("marcado_em", { ascending: false })));
  const exclusoes = useQuery(ler<{ chave: string; motivo: string; excluido_em: string; excluido_por: string }[]>("exclusoes", () => supabase.from("termos_envio_exclusoes").select("chave,motivo,excluido_em,excluido_por")));
  const config = useQuery(ler<{ destinatarios: string[]; ultimo_fim_manual: string | null } | null>("config", () => supabase.from("termos_envio_config").select("destinatarios,ultimo_fim_manual").maybeSingle()));
  const feriados = useQuery({ queryKey: [...CHAVE_ADM, "feriados"], queryFn: async () => { const { data, error } = await supabase.from("feriados").select("data"); if (error) throw error; return new Set(data.map((d) => d.data)); } });
  const [emAberto, entradas, eventos] = useQueries({ queries: [termosQuery("em_aberto.json"), termosQuery("entradas.json"), termosQuery("eventos.json")] });
  const aceites = useQuery(ler<Aceite[]>("aceites", () => supabase.from("termos_aceites").select("lista,chave,ate,observacao,aceito_em,aceito_por").order("aceito_em")));
  const corte = useQuery(ler<{ data_corte: string; atualizado_por: string; atualizado_em: string } | null>("corte", () => supabase.from("termos_legado_config").select("data_corte,atualizado_por,atualizado_em").maybeSingle()));
  const reprocessar = useServerFn(reprocessarTermos);
  const processamento = useQuery({ queryKey: [...CHAVE_ADM, "processamento", snapshots.data?.map((s) => s.id).join("|"), correcoes.data?.map((c) => c.corrigido_em).join("|")], queryFn: () => reprocessar(), enabled: snapshots.isSuccess && correcoes.isSuccess, staleTime: 300_000 });
  const todas = [snapshots, correcoes, lotes, exclusoes, config, feriados, emAberto, entradas, eventos, processamento, aceites, corte];
  const pronto = todas.every((q) => q?.isSuccess);
  return {
    pronto, erro: todas.some((q) => q?.isError),
    snapshots: snapshots.data ?? [], correcoes: correcoes.data ?? [], lotes: lotes.data ?? [], exclusoes: exclusoes.data ?? [], config: config.data ?? null,
    aceites: aceites.data ?? [], corte: corte.data?.data_corte ?? DATA_CORTE_PADRAO, corteInfo: corte.data ?? null,
    processamento: processamento.data, reprocessar: () => processamento.refetch(),
    feriados: feriados.data ?? new Set<string>(),
    emAberto: emAberto?.data as (EmAberto & { contratos: (EmAberto["contratos"][number] & { entrada: { data_operacao: string } | null })[] }) | undefined,
    entradas: ((entradas?.data as { entradas?: EntradaJson[] } | undefined)?.entradas ?? []),
    eventos: ((eventos?.data as { detalhe?: EventoTermos[] } | undefined)?.detalhe ?? []),
  };
}
export const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export async function sha256(buf: ArrayBuffer) { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); }

