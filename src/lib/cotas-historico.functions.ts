import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dataValida } from "./cotas";
import { faixaHist } from "./cotas-historico";

const filtro = z.object({ inicio: z.string().refine(dataValida), fim: z.string().refine(dataValida), fundo: z.string().max(80).default("Todos"), visao: z.string().max(80).default("Todas"), pagina: z.number().int().min(0).max(10000).default(0), aba: z.enum(["fundos", "indices", "divergencias"]).default("fundos") }).strict().refine((d) => d.inicio <= d.fim, "Período inválido.");
export const consultarHistoricoCotas = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => filtro.parse(d)).handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: admin, error: eAdmin } = await sb.rpc("cotas_admin");
    if (eAdmin || !admin) throw new Error("Consulta restrita a administradores de Cotas.");
    const { data: cadastro, error: eFundos } = await sb.from("fundos").select("*").order("cod_carteira");
    const fundos = (cadastro ?? []).map(f => ({ cod_carteira: f.cod_carteira, cnpj: f.cnpj, visao_butia: f.excl ? "MFO" : f.classificacao_cvm, ativo: !f.encerramento, encerramento: f.encerramento }));
    if (eFundos) throw new Error("Não foi possível carregar o cadastro histórico.");
    const codigos = (fundos ?? []).filter((f) => (data.fundo === "Todos" || f.cod_carteira === data.fundo) && (data.visao === "Todas" || f.visao_butia === data.visao)).map((f) => f.cod_carteira);
    const faixa = faixaHist(data.pagina);
    let base = sb.from("cotas_hist_consulta").select("*", { count: "exact" }).gte("data", data.inicio).lte("data", data.fim).in("cod_carteira", codigos);
    if (data.aba === "divergencias") base = base.eq("divergente", true);
    const [posicoes, indices, divergencias] = await Promise.all([
      data.aba !== "indices" ? base.order("data", { ascending: false }).order("cod_carteira").range(faixa.inicio, faixa.fim) : Promise.resolve({ data: [], count: 0, error: null }),
      data.aba === "indices" ? sb.from("indices").select("*", { count: "exact" }).gte("data", data.inicio).lte("data", data.fim).order("data", { ascending: false }).range(faixa.inicio, faixa.fim) : Promise.resolve({ data: [], count: 0, error: null }),
      sb.from("cotas_hist_consulta").select("data", { count: "exact", head: true }).gte("data", data.inicio).lte("data", data.fim).in("cod_carteira", codigos).eq("divergente", true),
    ]);
    if (posicoes.error || indices.error || divergencias.error) { console.error("historico", posicoes.error ?? indices.error ?? divergencias.error); throw new Error("Não foi possível carregar o histórico. Tente novamente."); }
    return { fundos: fundos ?? [], linhas: posicoes.data ?? [], indices: indices.data ?? [], total: data.aba === "indices" ? indices.count ?? 0 : posicoes.count ?? 0, divergencias: divergencias.count ?? 0 };
  });

/** One bounded export request per batch; no 45k-row response or API truncation. */
export const exportarLoteHistorico = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inicio: z.string().refine(dataValida), fim: z.string().refine(dataValida), pagina: z.number().int().min(0).max(10000), tipo: z.enum(["hist", "indices", "csv", "divergencias"]), codigos: z.array(z.string().max(80)).max(100) }).strict().refine((d) => d.inicio <= d.fim).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: admin, error } = await sb.rpc("cotas_admin");
    if (error || !admin) throw new Error("Exportação restrita a administradores de Cotas.");
    const faixa = faixaHist(data.pagina, 500);
    const indices = data.tipo === "indices";
    if (indices) {
      const { data: rows, error: e } = await sb.from("indices").select("*").gte("data", data.inicio).lte("data", data.fim).order("data").range(faixa.inicio, faixa.fim);
      if (e) throw new Error("Não foi possível exportar os índices.");
      return { hist: [], indices: rows ?? [], consulta: [] };
    }
    if (data.tipo === "hist") {
      const { data: rows, error: e } = await sb.from("cotas_hist").select("*").gte("data", data.inicio).lte("data", data.fim).order("data").order("cod_carteira").range(faixa.inicio, faixa.fim);
      if (e) throw new Error("Não foi possível exportar o histórico.");
      return { hist: rows ?? [], indices: [], consulta: [] };
    }
    let q = sb.from("cotas_hist_consulta").select("*").gte("data", data.inicio).lte("data", data.fim).in("cod_carteira", data.codigos);
    if (data.tipo === "divergencias") q = q.eq("divergente", true);
    const { data: rows, error: e } = await q.order("data").order("cod_carteira").range(faixa.inicio, faixa.fim);
    if (e) throw new Error("Não foi possível exportar o filtro atual.");
    return { hist: [], indices: [], consulta: rows ?? [] };
  });