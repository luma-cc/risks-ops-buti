import { useQuery } from "@tanstack/react-query";
import { listarCompetencias, manifestQuery } from "./laminas";
import { agruparPorVisao, categoriasQuery } from "./visoes";

/** Loads manifest + categorias and groups funds for one view and month (default = latest). */
export function useVisao(visao: string, mes?: string) {
  const mq = useQuery(manifestQuery());
  const cq = useQuery(categoriasQuery());
  const comps = mq.data ? listarCompetencias(mq.data) : [];
  const comp = mes && comps.includes(mes) ? mes : mq.data?.competencia_mais_recente ?? "";
  const grupos = mq.data && cq.data ? agruparPorVisao(cq.data, mq.data, visao, comp) : null;
  const nomeVisao = cq.data?.visoes.find((v) => v.id === visao)?.nome;
  return { mq, cq, comps, comp, grupos, nomeVisao };
}
