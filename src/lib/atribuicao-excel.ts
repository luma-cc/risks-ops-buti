import type { FundoPerformance } from "@/config/performanceFundos";
import { incompleta, JANELAS, linhasTabela, nomeBenchmark, type JanelasMes } from "@/lib/atribuicao";

export interface LinhaExcel {
  tipo: "titulo" | "subtitulo" | "bloco" | "cabecalho" | "categoria" | "total" | "benchmark" | "nota" | "vazia";
  valores: (string | number | null)[];
}
export interface AbaExcel { nome: string; linhas: LinhaExcel[]; cabecalho: number }
export const nomeArquivoExcel = (classe: string, mes: string) => `Atribuicao_${classe.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_")}_${mes}.xlsx`;

/** Shares the screen row resolver, keeping numbers literal and incomplete cells empty. */
export function montarAbasExcel(fundos: readonly FundoPerformance[], dados: JanelasMes, classe: string, mes: string): AbaExcel[] {
  return fundos.map((fundo) => {
    const master = fundo.blocos.find((b) => b.rotulo === "MASTER");
    const jMaster = master ? dados.fundos[master.tag] : undefined;
    const ordemMaster = jMaster ? linhasTabela(jMaster) : [];
    const primeiro = dados.fundos[fundo.blocos[0]?.tag ?? ""];
    const linhas: LinhaExcel[] = [
      { tipo: "titulo", valores: [`${fundo.nome} — ${mes}`] },
      { tipo: "subtitulo", valores: [`${classe} | ${primeiro ? nomeBenchmark(primeiro) ?? "—" : "—"}`] },
    ];
    for (const [indice, bloco] of fundo.blocos.entries()) {
      if (indice > 0) linhas.push({ tipo: "vazia", valores: [] });
      if (bloco.rotulo) linhas.push({ tipo: "bloco", valores: [bloco.rotulo] });
      const j = dados.fundos[bloco.tag];
      linhas.push({ tipo: "cabecalho", valores: ["Categoria", "Mês", "Ano", "6m", "12m", "24m"] });
      if (!j) {
        linhas.push({ tipo: "nota", valores: ["Em atualização: dados deste mês ainda não disponíveis"] });
        continue;
      }
      for (const categoria of linhasTabela(j, bloco.tag === master?.tag ? [] : ordemMaster)) {
        linhas.push({ tipo: "categoria", valores: [categoria, ...JANELAS.map((k) => !j[k] || incompleta(j[k]) ? null : j[k]?.categorias[categoria] ?? 0)] });
      }
      linhas.push({ tipo: "total", valores: ["Total", ...JANELAS.map((k) => incompleta(j[k]) ? null : j[k]?.retorno ?? null)] });
      linhas.push({ tipo: "benchmark", valores: [nomeBenchmark(j) ?? "—", ...JANELAS.map((k) => incompleta(j[k]) ? null : j[k]?.benchmark?.retorno ?? null)] });
      const notas = JANELAS.filter((k) => incompleta(j[k])).map((k) => `${k === "mes" ? "Mês" : k === "ano" ? "Ano" : k}: histórico incompleto (${j[k]?.meses ?? 0} de ${j[k]?.meses_esperados ?? "?"} meses)`);
      if (notas.length) linhas.push({ tipo: "nota", valores: [notas.join("; ")] });
    }
    return { nome: fundo.nome.replace(/[\\/*?:\[\]]/g, " ").slice(0, 31), linhas, cabecalho: linhas.findIndex((l) => l.tipo === "cabecalho") + 1 };
  });
}