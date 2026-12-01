import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { conferirCabecalho, dataCabecalho, decidirVersao, hashConteudo, identificarFundo, ignorarLongBiasedExMaster, prepararCabecalho, type ResultadoArquivo } from "./cotas-importacao";

export async function importarXml(sb: SupabaseClient<Database>, arquivo: string, bytes: Uint8Array, dataPasta: string, origem: "manual" | "sharepoint"): Promise<ResultadoArquivo> {
  const ignorado = ignorarLongBiasedExMaster(arquivo);
  if (ignorado) return ignorado;
  const { data: fundos, error } = await sb.from("fundos").select("*");
  if (error) throw new Error("Não foi possível consultar o cadastro de fundos.");
  const fundo = identificarFundo(arquivo, fundos ?? []);
  if (!fundo) return { arquivo, resultado: "Não cadastrado", motivo: "fundo não cadastrado" };
  try {
    const cab = prepararCabecalho(bytes, fundo), data = dataCabecalho(cab), hash = await hashConteudo(bytes);
    const { data: anteriores, error: eHist } = await sb.from("cotas_versoes").select("hash,versao").eq("fundo_id", fundo.id).eq("data", data);
    if (eHist) throw new Error("Não foi possível consultar o histórico.");
    const decisao = decidirVersao(hash, anteriores ?? []);
    if (decisao.resultado === "Igual") return { arquivo, ...decisao };
    const xmlPath = `${fundo.id}/${data}/${hash}.xml`;
    const { error: eStorage } = await sb.storage.from("cotas-xml").upload(xmlPath, bytes, { contentType: "application/xml", upsert: false });
    // Concurrent imports can upload the same content; no overwrites are ever allowed.
    if (eStorage && !("statusCode" in eStorage && String(eStorage.statusCode) === "409") && !/already exists|duplicate/i.test(eStorage.message)) throw new Error("Não foi possível guardar o XML original. Nenhuma versão foi registrada.");
    const alertas = conferirCabecalho(cab, dataPasta);
    const { data: registro, error: eRegistro } = await sb.rpc("cotas_registrar", { p_fundo: fundo.id, p_data: data, p_hash: hash, p_path: xmlPath, p_cab: cab, p_alertas: alertas as unknown as Json, p_origem: origem, p_pasta: dataPasta });
    if (eRegistro) throw new Error("Não foi possível registrar a versão. O original foi preservado; tente novamente.");
    if (!registro || typeof registro !== "object" || Array.isArray(registro)) throw new Error("Resposta de importação inválida.");
    const resultado = registro["resultado"], versao = registro["versao"];
    if ((resultado !== "Igual" && resultado !== "Importado" && resultado !== "Nova versão") || typeof versao !== "number") throw new Error("Resposta de importação inválida.");
    return { arquivo, resultado, versao };
  } catch (e) { return { arquivo, resultado: "Rejeitado", motivo: e instanceof Error ? e.message : "Não foi possível processar o XML." }; }
}
