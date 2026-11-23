import { createFileRoute, redirect } from "@tanstack/react-router";
import { rotaLamina, rotaVisao, VISAO_PADRAO } from "@/config/rotas";

// Legacy URL → new view pages.
export const Route = createFileRoute("/laminas/$grupo")({
  validateSearch: (s: Record<string, unknown>) => ({ fundo: typeof s["fundo"] === "string" ? s["fundo"] : undefined, mes: typeof s["mes"] === "string" ? s["mes"] : undefined }),
  beforeLoad: ({ search }) => {
    throw redirect(search.fundo ? rotaLamina(VISAO_PADRAO, search.fundo, search.mes) : rotaVisao(VISAO_PADRAO, search.mes));
  },
});
