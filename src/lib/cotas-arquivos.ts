import { arquivoExtrato } from "./cotas-extrato";

export function agruparNaoImportados(resultados: unknown) {
  const tipos = new Map<string, number>();
  const atencao: { arquivo: string; motivo: string }[] = [];
  if (!Array.isArray(resultados)) return { grupos: [], atencao };
  for (const r of resultados) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    const arquivo = String(r["arquivo"] ?? ""), resultado = String(r["resultado"] ?? ""), motivo = String(r["motivo"] ?? resultado);
    if (!["Rejeitado", "Não cadastrado"].includes(resultado) || arquivoExtrato(arquivo)) continue;
    const tipo = /^\d{4}_.+\.(pdf|xlsx)$/i.exec(arquivo)?.[1]?.toUpperCase();
    if (tipo && resultado === "Rejeitado" && motivo === "Formato de arquivo não utilizado pelo módulo Cotas.") tipos.set(tipo, (tipos.get(tipo) ?? 0) + 1);
    else atencao.push({ arquivo, motivo });
  }
  return { grupos: [...tipos].sort(([a], [b]) => a.localeCompare(b)).map(([tipo, quantidade]) => ({ tipo, quantidade })), atencao };
}