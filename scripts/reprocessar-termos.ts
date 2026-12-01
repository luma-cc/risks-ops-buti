// One-off administrative replay; reads the configured database and local historical JSON.
// Never prints credentials or writes the source files. App replay uses the same pure helper.
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { prepararProcessamento, contarConferencia } from "../src/lib/termos-eventos";
import type { Snapshot, EventoTermos, CorrecaoData } from "../src/lib/termos-adm";
const url = process.env["SUPABASE_DB_URL"];
if (!url) throw new Error("Conexão de conferência indisponível.");
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const snapshots = await sql`select id,data::text as data,hash,arquivo,enviado_em::text as enviado_em,enviado_por,linhas from public.termos_snapshots order by data,id` as unknown as Snapshot[];
  const feriados = await sql`select data::text as data from public.feriados` as { data: string }[];
  const correcoes = await sql`select * from public.termos_correcoes_data order by corrigido_em` as unknown as CorrecaoData[];
  const hist = JSON.parse(await readFile(new URL("../public/data/termos/eventos.json", import.meta.url), "utf8")) as { detalhe: EventoTermos[] };
  // postgres maps date to strings but timestamps to Date; normalize before replay.
  const ss = snapshots.map((s) => ({ ...s, enviado_em: new Date(s.enviado_em).toISOString() }));
  const { fonte, ...r } = prepararProcessamento(ss, hist.detalhe, feriados, correcoes);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fonte));
  const hash = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const gravados = await sql`insert into public.termos_processamentos(hash,primeira_data,snapshots,eventos,trocas,conferencia,processado_por)
    values(${hash},${r.primeiraData},${sql.json({ fontes: ss.map((s) => ({ id: s.id, data: s.data, hash: s.hash })), substituidos: r.substituidosSnapshots } as never)},${sql.json(r.eventos as never)},${sql.json(r.trocas as never)},${sql.json(r.conferencia as never)},'reprocessamento administrativo') on conflict(hash) do nothing returning id`;
  console.log(JSON.stringify({ gravados: gravados.length, snapshots: ss.length, eventos: r.eventos.length, trocas: r.trocas.length, substituidosSnapshots: r.substituidosSnapshots.length, conferencia: contarConferencia(r.conferencia) }));
} finally { await sql.end(); }