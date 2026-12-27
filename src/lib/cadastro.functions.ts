import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { diffCadastro } from "./cadastro";
export const listarCadastro = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({}).strict().parse(d ?? {}))
  .handler(async ({ context }) => {
    const { data: autorizado, error: e } = await context.supabase.rpc("cotas_autorizado");
    if (e || !autorizado) throw new Error("Sem acesso ao Cadastro.");
    const { data, error } = await context.supabase.from("fundos").select("*").order("cod_carteira");
    if (error) throw new Error("Não foi possível ler o Cadastro.");
    const { completarCadastro, lerSupportCadastro } = await import("./cadastro.server");
    return { fundos: completarCadastro(data ?? []), arquivo: lerSupportCadastro().arquivo };
  });
export const compararSupportCadastro = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({}).strict().parse(d ?? {}))
  .handler(async ({ context }) => {
    const { data: admin, error: e } = await context.supabase.rpc("cotas_admin");
    if (e || !admin) throw new Error("Recarga restrita a administradores.");
    const { data, error } = await context.supabase.from("fundos").select("*").order("cod_carteira");
    if (error) throw new Error("Não foi possível comparar o Cadastro.");
    const { completarCadastro, lerSupportCadastro } = await import("./cadastro.server");
    const fonte = lerSupportCadastro();
    return { arquivo: fonte.arquivo, ultimaCarga: (data ?? []).reduce<string | null>((ultima, f) => !ultima || f.atualizado_em > ultima ? f.atualizado_em : ultima, null), ...diffCadastro(completarCadastro(data ?? []), fonte.fundos) };
  });

export const confirmarRecargaCadastro = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ultimaCarga: z.string().max(80).nullable() }).strict().parse(d))
  .handler(async ({ data, context }) => {
    const { data: admin, error: e } = await context.supabase.rpc("cotas_admin");
    if (e || !admin) throw new Error("Recarga restrita a administradores.");
    const { lerSupportCadastro } = await import("./cadastro.server");
    const fonte = lerSupportCadastro();
    const fundos = fonte.fundos.map(({ estrutura, conta_btg, inception, classificacao_anbima, ...f }) => f);
    const { data: total, error } = await context.supabase.rpc("cadastro_recarregar", { p_fundos: fundos, p_ultima: data.ultimaCarga! });
    if (error) throw new Error("Não foi possível confirmar a recarga. O cadastro pode ter sido alterado; compare novamente.");
    return { total };
  });
