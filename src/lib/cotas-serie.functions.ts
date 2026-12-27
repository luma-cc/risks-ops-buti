import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dataValida, codigoValido, BASE64_MAX_XML } from "./cotas";
import { diasPeriodo, semPasta, ehDiaUtil, ignorarLongBiasedExMaster, type ResultadoArquivo, type VersaoCotas } from "./cotas-importacao";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const sData = z.string().refine(dataValida, "Data inválida.");
async function autorizar(sb: SupabaseClient<Database>, admin = false) {
  const { data, error } = await sb.rpc(admin ? "cotas_admin" : "cotas_autorizado");
  if (error || !data) throw new Error(admin ? "Ação restrita a administradores de Cotas." : "Sem acesso ao módulo Cotas.");
}
export const consultarCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inicio: sData, fim: sData, exportar: z.boolean().default(false) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await autorizar(context.supabase, data.exportar);
    diasPeriodo(data.inicio, data.fim);
    const { data: fundos, error } = await context.supabase.from("fundos").select("*").neq("cod_arquivo", "").order("cod_carteira");
    if (error) throw new Error("Não foi possível carregar os fundos.");
    const versoes: VersaoCotas[] = [];
    // Paginate all versions so neither the export nor latest-row selection truncates at the API row limit.
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error: e } = await context.supabase.from("cotas_versoes").select("*").gte("data", data.inicio).lte("data", data.fim).order("data").order("fundo_id").order("versao").range(offset, offset + 499);
      if (e) throw new Error("Não foi possível carregar a série diária.");
      versoes.push(...(rows ?? [])); if (!rows || rows.length < 500) break;
    }
    const { data: feriados, error: eF } = await context.supabase.from("feriados").select("data");
    const { data: sincronizacoes, error: eS } = await context.supabase.from("cotas_sincronizacoes").select("*").gte("data", data.inicio).lte("data", data.fim);
    if (eF || eS) throw new Error("Não foi possível carregar o calendário ou a última sincronização.");
    return { fundos: fundos ?? [], versoes, feriados: (feriados ?? []).map((f) => f.data), sincronizacoes: sincronizacoes ?? [] };
  });
export const listarFundosCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({}).strict().parse(d ?? {}))
  .handler(async ({ context }) => {
    await autorizar(context.supabase);
    const { data: fundos, error } = await context.supabase.from("fundos").select("*").neq("cod_carteira", "Long_Biased_FIAx").order("cod_carteira");
    if (error) throw new Error("Não foi possível carregar o cadastro de fundos.");
    const ultimaCarga = (fundos ?? []).reduce<string | null>((ultima, f) => !ultima || f.atualizado_em > ultima ? f.atualizado_em : ultima, null);
    return { fundos: fundos ?? [], ultimaCarga };
  });
export const prepararSincronizacao = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await autorizar(context.supabase, true);
    const { data: feriados, error: eF } = await context.supabase.from("feriados").select("data");
    if (eF) throw new Error("Não foi possível carregar os feriados.");
    if (!ehDiaUtil(data.data, (feriados ?? []).map((f) => f.data))) return { estado: "Sem expediente" as const, arquivos: [], itens: [] };
    const { listarCarteirasDia } = await import("./cotas-sharepoint.server");
    const r = await listarCarteirasDia(data.data);
    if (r.pasta?.ok) return { estado: "ok" as const, arquivos: r.arquivos, itens: r.itens };
    if (r.pasta?.ok === false && semPasta(r.pasta.erro?.status)) return { estado: "sem pasta" as const, arquivos: [], itens: [] };
    const passo = [r.site, r.biblioteca, r.pasta].find((p) => p?.ok === false);
    const erro = passo?.ok === false ? `${passo.mensagem} ${passo.erro ? `${passo.erro.codigo}: ${passo.erro.mensagem}` : ""}` : "SharePoint indisponível.";
    throw new Error(erro);
  });
export const importarSharePointCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, codigo: z.string().refine(codigoValido) }).strict().parse(d))
  .handler(async ({ data, context }): Promise<ResultadoArquivo> => {
    await autorizar(context.supabase, true);
    const arquivo = `${data.codigo}.xml`;
    const ignorado = ignorarLongBiasedExMaster(arquivo);
    if (ignorado) return ignorado;
    const { data: fundos, error } = await context.supabase.from("fundos").select("id,cod_carteira,cod_arquivo").neq("cod_arquivo", "");
    const fundo = fundos?.find((f) => f.cod_carteira.toLowerCase() === data.codigo.toLowerCase());
    if (error) throw new Error("Não foi possível consultar o cadastro.");
    if (!fundo) return { arquivo, resultado: "Não cadastrado", motivo: "fundo não cadastrado" };
    const { baixarXmlCarteira } = await import("./cotas-sharepoint.server");
    const { importarXml } = await import("./cotas-importacao.server");
    try { return await importarXml(context.supabase, arquivo, await baixarXmlCarteira(data.data, data.codigo), data.data, "sharepoint"); }
    catch (e) { return { arquivo, resultado: "Rejeitado", motivo: e instanceof Error ? e.message : "Falha de rede ao baixar o arquivo. Tente novamente." }; }
  });
export const importarManualCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, arquivo: z.string().max(110), base64: z.string().max(BASE64_MAX_XML, "Arquivo acima do tamanho máximo de 5 MB.").regex(/^[A-Za-z0-9+/]*={0,2}$/) }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await autorizar(context.supabase, true);
    const { importarXml } = await import("./cotas-importacao.server");
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    return importarXml(context.supabase, data.arquivo, bytes, data.data, "manual");
  });
