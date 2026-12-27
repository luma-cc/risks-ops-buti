import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { codigoValido, dataValida, emailCotasValido, origemConvite, PAPEIS_COTAS, ROTA_SENHA_COTAS } from "./cotas-config";

type Ctx = { supabase: { rpc: (f: "cotas_admin") => PromiseLike<{ data: boolean | null; error: unknown }> } };
async function exigirAdmin(context: unknown) {
  const { data, error } = await (context as Ctx).supabase.rpc("cotas_admin");
  if (error || !data) throw new Error("Sem permissão: esta ação é só para administradores do módulo Cotas.");
}
const mensagem = async (e: unknown) => {
  const { ErroCotas } = await import("./cotas-sharepoint.server");
  if (e instanceof ErroCotas) return e.message;
  console.error("Cotas: erro inesperado", e instanceof Error ? e.message : "");
  return "Não foi possível falar com o SharePoint agora. Tente de novo em instantes.";
};

const sData = z.string().refine(dataValida, "Data inválida (use AAAA-MM-DD).");
const sCodigo = z.string().refine(codigoValido, "Código de carteira inválido.");

export const listarCarteiras = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { listarCarteirasDia } = await import("./cotas-sharepoint.server");
    try { return await listarCarteirasDia(data.data); }
    catch (e) {
      return { site: { ok: false as const, erro: null, mensagem: await mensagem(e) }, biblioteca: null, pasta: null, bibliotecasVisiveis: [] as string[], arquivos: [] as { codigo: string; tamanho: number; modificado: string }[], itens: [] };
    }
  });

export const lerCabecalho = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ data: sData, codigo: sCodigo }).strict().parse(d))
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { lerCabecalhoCarteira } = await import("./cotas-sharepoint.server");
    try { return { ok: true as const, cabecalho: await lerCabecalhoCarteira(data.data, data.codigo) }; }
    catch (e) { return { ok: false as const, erro: await mensagem(e) }; }
  });

/** Admin adds a user: row in the allow-list + invitation e-mail to set a password. */
export const incluirUsuarioCotas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    email: z.string().transform((s) => s.trim().toLowerCase()).refine(emailCotasValido, "Use um e-mail @butiainvestimentos.com.br."),
    nome: z.string().trim().min(1, "Informe o nome.").max(120),
    papel: z.enum(PAPEIS_COTAS),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const sb = (context as unknown as { supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database> }).supabase;
    const { error } = await sb.from("cotas_usuarios").insert(data);
    if (error) return { ok: false as const, erro: error.code === "23505" ? "Este e-mail já está cadastrado." : "Não foi possível incluir o usuário." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const origem = origemConvite(getRequestHeader("origin"));
    const { error: eConv } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, { redirectTo: `${origem}${ROTA_SENHA_COTAS}` });
    const jaTemConta = !!eConv && /already|registered|exists/i.test(eConv.message);
    return { ok: true as const, convite: !eConv ? "enviado" : jaTemConta ? "ja-tem-conta" : "falhou" };
  });
