import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { caminhoPasta, dataValida, hojeSaoPaulo } from "./cotas";
import { SERIES_MRD, alertasIndices, arquivoMrd, chaveApelido, escolherMrd, type Apelido, type LinhaIndices, type SerieMrd } from "./cotas-mrd";
import { NOMES_INDICES } from "./cotas-historico";
import { hashConteudo } from "./cotas-importacao";
import { referenciaArquivo } from "./cotas-extrato";

const sData = z.string().refine(dataValida);
async function admin(sb: SupabaseClient<Database>) { const r = await sb.rpc("cotas_admin"); if (r.error || !r.data) throw new Error("Acesso exclusivo de administradores de Cotas."); }
const NOMES = Object.fromEntries(SERIES_MRD.map((s, i) => [s, NOMES_INDICES[i] ?? s])) as Record<SerieMrd, string>;

export const importarMrdCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, arquivo: z.string().max(40).refine(arquivoMrd) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase; await admin(sb);
    const { listarCarteirasDia, baixarArquivoCarteira } = await import("./cotas-sharepoint.server");
    const { processarMrd } = await import("./cotas-mrd.server");
    const item = escolherMrd((await listarCarteirasDia(data.data)).itens);
    if (!item || item.nome !== data.arquivo) throw new Error("mrd.xlsx não encontrado (ou não é o mais recente) na pasta escolhida.");
    const [ap, fu] = await Promise.all([sb.from("cotas_apelidos").select("apelido,tipo,alvo"), sb.from("fundos").select("cod_carteira,cod_arquivo,cod_quantum,apelido").neq("cod_arquivo", "")]);
    if (ap.error || fu.error) throw new Error("Não foi possível carregar apelidos ou cadastro.");
    const bytes = await baixarArquivoCarteira(data.data, item.nome), hash = await hashConteudo(bytes);
    const r = await processarMrd(bytes, (ap.data ?? []) as Apelido[], fu.data ?? []);
    const resumo = { erros: r.erros, avisos: r.avisos, nao_mapeados: r.naoMapeados, linhas_indices: r.linhasIndices, linhas_selic: r.selic.length, modificado: item.modificado };
    const { data: g, error } = await sb.rpc("cotas_mrd_registrar", { p_pasta: data.data, p_arquivo: `${caminhoPasta(data.data)}/${item.nome}`, p_referencia: referenciaArquivo(item.nome, item.modificado), p_hash: hash, p_indices: r.indices as unknown as Json, p_cotas: r.cotas as unknown as Json, p_selic: r.selic as unknown as Json, p_resumo: resumo as unknown as Json });
    if (error) { console.error("mrd", error.message); throw new Error("Não foi possível gravar os dados do mrd. Tente novamente."); }
    return { arquivo: item.nome, erros: r.erros, avisos: r.avisos, naoMapeados: r.naoMapeados.length, gravado: g as Record<string, number> };
  });

export const consultarPainelIndices = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({}).strict().parse(d ?? {}))
  .handler(async ({ context }) => {
    const sb = context.supabase; await admin(sb);
    const ultimas = await Promise.all(SERIES_MRD.map((s) => sb.from("indices").select("data").not(s, "is", null).order("data", { ascending: false }).limit(1)));
    const [recentes, leitura, revisoes, apelidos, limites, fundos, feriados] = await Promise.all([
      sb.from("indices").select("*").order("data", { ascending: false }).limit(15),
      sb.from("cotas_mrd_leituras").select("*").order("lido_em", { ascending: false }).limit(1),
      sb.from("indices_revisoes").select("*").order("revisado_em", { ascending: false }).order("data", { ascending: false }).limit(300),
      sb.from("cotas_apelidos").select("*").order("tipo").order("nome"),
      sb.from("cotas_alerta_limites").select("serie,limite"),
      sb.from("fundos").select("cod_carteira,cod_arquivo").neq("cod_arquivo", "").order("cod_carteira"),
      sb.from("feriados").select("data"),
    ]);
    const erro = [...ultimas, recentes, leitura, revisoes, apelidos, limites, fundos, feriados].find((q) => q.error)?.error;
    if (erro) { console.error("painel indices", erro.message); throw new Error("Não foi possível carregar o painel de índices."); }
    const { diaUtilAnterior } = await import("./termos-adm");
    const ultimoDiaUtil = diaUtilAnterior(hojeSaoPaulo(), new Set((feriados.data ?? []).map((f) => f.data)));
    const lim = Object.fromEntries((limites.data ?? []).map((l) => [l.serie, Number(l.limite)])) as Partial<Record<SerieMrd, number>>;
    const linhas = (recentes.data ?? []) as unknown as LinhaIndices[];
    const ultima = leitura.data?.[0] ?? null;
    const resumo = (ultima?.resumo ?? {}) as { erros?: string[]; nao_mapeados?: { nome: string; linhas: number; sugestao: string | null }[] };
    const mapeados = new Set((apelidos.data ?? []).map((a) => a.apelido));
    return {
      ultimas: SERIES_MRD.map((s, i) => ({ serie: s, nome: NOMES[s], data: ultimas[i]?.data?.[0]?.data ?? null })),
      ultimaLeitura: ultima ? { pasta: ultima.pasta, arquivo: ultima.arquivo, lido_em: ultima.lido_em, lido_por: ultima.lido_por, erros: resumo.erros ?? [] } : null,
      naoMapeados: (resumo.nao_mapeados ?? []).filter((n) => !mapeados.has(chaveApelido(n.nome))),
      alertas: alertasIndices(linhas, lim, ultimoDiaUtil, NOMES),
      ultimoDiaUtil, revisoes: revisoes.data ?? [], apelidos: apelidos.data ?? [], limites: lim, fundos: fundos.data ?? [], nomes: NOMES,
    };
  });

export const salvarApelidoCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ nome: z.string().min(1).max(200), tipo: z.enum(["indice", "fundo"]), alvo: z.string().min(1).max(80) }).strict().refine((v) => v.tipo !== "indice" || (SERIES_MRD as readonly string[]).includes(v.alvo), "Série inválida.").parse(d))
  .handler(async ({ data, context }) => {
    await admin(context.supabase);
    const { error } = await context.supabase.from("cotas_apelidos").upsert({ apelido: chaveApelido(data.nome), nome: data.nome.trim(), tipo: data.tipo, alvo: data.alvo });
    if (error) throw new Error(error.code === "P0001" ? "Fundo não existe no cadastro." : "Não foi possível salvar o apelido.");
    return { ok: true };
  });

export const salvarLimiteAlerta = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ serie: z.enum(SERIES_MRD), limite: z.number().gt(0).lt(1) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await admin(context.supabase);
    const { error } = await context.supabase.from("cotas_alerta_limites").upsert({ serie: data.serie, limite: data.limite, atualizado_em: new Date().toISOString() });
    if (error) throw new Error("Não foi possível salvar o limite.");
    return { ok: true };
  });
