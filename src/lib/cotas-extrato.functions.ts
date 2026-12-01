import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { caminhoPasta, dataValida } from "./cotas";
import { arquivoExtrato, dataCobExtrato, dataLocalExtrato, extratosRecentes, referenciaArquivo, type BlocoExtrato, type LinhaExtrato } from "./cotas-extrato";
import { hashConteudo } from "./cotas-importacao";
const sData = z.string().refine(dataValida);
async function admin(sb: SupabaseClient<Database>) { const r = await sb.rpc("cotas_admin"); if (r.error || !r.data) throw new Error("Acesso exclusivo de administradores de Cotas."); }

export const importarExtratoCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, arquivo: z.string().max(240).refine(arquivoExtrato) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await admin(context.supabase);
    const { listarCarteirasDia, baixarArquivoCarteira } = await import("./cotas-sharepoint.server");
    const { lerXlsxExtrato } = await import("./cotas-extrato-xlsx.server");
    const r = await listarCarteirasDia(data.data), item = r.itens.find((i) => i.arquivo && i.nome === data.arquivo);
    if (!item) throw new Error("Extrato não encontrado na pasta escolhida.");
    const { data: fundos, error } = await context.supabase.from("fundos").select("cnpj").neq("cod_arquivo", "");
    if (error) throw new Error("Não foi possível consultar o cadastro ativo.");
    const bytes = await baixarArquivoCarteira(data.data, item.nome), hash = await hashConteudo(bytes);
    const linhas = await lerXlsxExtrato(bytes, (fundos ?? []).map((f) => f.cnpj));
    const grupos = new Map<string, LinhaExtrato[]>();
    for (const l of linhas) { const k = `${l.cnpj}/${l.data}`; grupos.set(k, [...(grupos.get(k) ?? []), l]); }
    let novos = 0;
    const exportadoEm = referenciaArquivo(item.nome, item.modificado);
    for (const ls of grupos.values()) {
      const l = ls[0]; if (!l) continue;
      const { error: e } = await context.supabase.from("cotas_extratos").insert({ cnpj: l.cnpj, data: l.data, arquivo: item.nome, pasta: caminhoPasta(data.data), referencia: exportadoEm, hash, linhas: ls as unknown as Json[] });
      if (e && e.code !== "23505") throw new Error("Não foi possível guardar o extrato. Tente novamente; linhas já registradas serão preservadas.");
      if (!e) novos++;
    }
    return { arquivo: item.nome, exportadoEm, linhas: linhas.length, novos };
  });

export const registrarSincronizacaoCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, estado: z.string().max(500), resultados: z.array(z.object({ arquivo: z.string(), resultado: z.string(), motivo: z.string().optional(), versao: z.number().optional() })) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await admin(context.supabase);
    const { error } = await context.supabase.from("cotas_sincronizacoes").upsert({ data: data.data, estado: data.estado, resultados: data.resultados as Json[], ultima_em: new Date().toISOString() });
    if (error) throw new Error("Não foi possível registrar a última sincronização.");
    return { ok: true };
  });

export const consultarExtratoCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData.optional() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await admin(context.supabase);
    const { data: fundos, error: eF } = await context.supabase.from("fundos").select("*").neq("cod_arquivo", "").order("cod_carteira");
    const { data: feriados, error: eH } = await context.supabase.from("feriados").select("data");
    const ultimoR = await context.supabase.from("cotas_extratos").select("arquivo,referencia").order("referencia", { ascending: false }).limit(1);
    if (eF || eH || ultimoR.error) throw new Error("Não foi possível carregar fundos, feriados ou a exportação mais recente.");
    const calendario = (feriados ?? []).map((f) => f.data);
    const ultimo = ultimoR.data?.[0] ?? null;
    const dataCob = ultimo ? dataCobExtrato(ultimo.referencia, calendario) : null;
    const d0 = ultimo ? dataLocalExtrato(ultimo.referencia) : null;
    const ativos = new Set((fundos ?? []).map((f) => f.cnpj));
    const arquivoLinhas: { cnpj: string; data: string }[] = [];
    if (ultimo) for (let offset = 0; ; offset += 500) {
      const r = await context.supabase.from("cotas_extratos").select("cnpj,data").eq("arquivo", ultimo.arquivo).eq("referencia", ultimo.referencia).order("id").range(offset, offset + 499);
      if (r.error) throw new Error("Não foi possível conferir a competência do último arquivo.");
      arquivoLinhas.push(...(r.data ?? []));
      if (!r.data || r.data.length < 500) break;
    }
    const noArquivo = new Set(arquivoLinhas.filter((l) => ativos.has(l.cnpj)).map((l) => l.cnpj));
    const noCob = new Set(arquivoLinhas.filter((l) => ativos.has(l.cnpj) && l.data === dataCob).map((l) => l.cnpj));
    const cobAusentes = [...noArquivo].filter((cnpj) => !noCob.has(cnpj)).map((cnpj) => fundos?.find((f) => f.cnpj === cnpj)?.cod_carteira ?? cnpj);
    const dataEscolhida = data.data ?? dataCob;
    const blocos: BlocoExtrato[] = [];
    if (dataEscolhida) for (let offset = 0; ; offset += 500) {
      const r = await context.supabase.from("cotas_extratos").select("*").eq("data", dataEscolhida).order("id").range(offset, offset + 499);
      if (r.error) throw new Error("Não foi possível carregar o extrato.");
      for (const b of r.data ?? []) if (Array.isArray(b.linhas)) blocos.push({ ...b, linhas: b.linhas as unknown as LinhaExtrato[] });
      if (!r.data || r.data.length < 500) break;
    }
    return {
      data: dataEscolhida ?? null, dataCob, d0, exportadoEm: ultimo?.referencia ?? null, arquivo: ultimo?.arquivo ?? null,
      datasDisponiveis: [...new Set(arquivoLinhas.filter((l) => ativos.has(l.cnpj)).map((l) => l.data))].sort().reverse(),
      cobAusentes, cobAusente: noArquivo.size > 0 && noCob.size === 0, cobIncompleta: cobAusentes.length > 0,
      fundos: fundos ?? [], blocos: extratosRecentes(blocos),
    };
  });
