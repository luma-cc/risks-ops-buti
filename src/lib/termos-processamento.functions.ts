import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { prepararProcessamento } from "./termos-eventos";
import type { Snapshot, EventoTermos, CorrecaoData } from "./termos-adm";
import eventosArquivo from "../../public/data/termos/eventos.json";

/** Immutable replay: each input/algorithm version retains its original output. */
export const reprocessarTermos = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const sb = context.supabase;
  const a = await sb.rpc("cotas_admin"); if (a.error || !a.data) throw new Error("Acesso restrito a administradores.");
  const ss: Snapshot[] = [];
  for (let pagina = 0; ; pagina++) {
    const r = await sb.from("termos_snapshots").select("*").order("data").order("id").range(pagina * 100, pagina * 100 + 99);
    if (r.error) throw new Error("Não foi possível ler os snapshots.");
    ss.push(...r.data as unknown as Snapshot[]); if (r.data.length < 100) break;
  }
  const [fer, cor] = await Promise.all([sb.from("feriados").select("data"), sb.from("termos_correcoes_data").select("*").order("corrigido_em")]);
  if (fer.error || cor.error) throw new Error("Não foi possível ler calendário ou correções.");
  const correcoes = cor.data as unknown as CorrecaoData[];
  const { fonte, ...der } = prepararProcessamento(ss, eventosArquivo.detalhe as EventoTermos[], fer.data, correcoes);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fonte));
  const hash = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const existente = await sb.from("termos_processamentos").select("id").eq("hash", hash).maybeSingle();
  if (existente.error) throw new Error("Não foi possível consultar o reprocessamento.");
  if (!existente.data) {
    const r = await sb.from("termos_processamentos").insert({ hash, primeira_data: der.primeiraData, snapshots: { fontes: ss.map((s) => ({ id: s.id, data: s.data, hash: s.hash })), substituidos: der.substituidosSnapshots as never }, eventos: der.eventos as never, trocas: der.trocas as never, conferencia: der.conferencia as never });
    if (r.error && r.error.code !== "23505") throw new Error("Não foi possível guardar o reprocessamento.");
  }
  return { ...der, hash };
});

export const lerIndicesCorretagem = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).refine((d) => d.inicio <= d.fim).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase; const a = await sb.rpc("cotas_admin"); if (a.error || !a.data) throw new Error("Acesso restrito a administradores.");
    const linhas: { data: string; cdi: number | null }[] = [];
    for (let p = 0; ; p++) {
      const r = await sb.from("indices").select("data,cdi").gte("data", data.inicio).lte("data", data.fim).order("data").range(p * 500, p * 500 + 499);
      if (r.error) throw new Error("Não foi possível consultar os índices CDI.");
      linhas.push(...r.data); if (r.data.length < 500) break;
    }
    return linhas;
  });