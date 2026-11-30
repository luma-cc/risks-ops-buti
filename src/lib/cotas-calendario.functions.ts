import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const consultarCalendarioCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const papel = await context.supabase.rpc("cotas_autorizado");
  if (papel.error || !papel.data) throw new Error("Sem acesso ao módulo Cotas.");
  const { data, error } = await context.supabase.from("feriados").select("data");
  if (error) throw new Error("Não foi possível carregar os feriados.");
  return (data ?? []).map((f) => f.data);
});