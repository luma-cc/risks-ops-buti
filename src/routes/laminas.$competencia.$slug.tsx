import { createFileRoute, redirect } from "@tanstack/react-router";
import { rotaLamina, VISAO_PADRAO } from "@/config/rotas";

export const Route = createFileRoute("/laminas/$competencia/$slug")({
  beforeLoad: ({ params }) => { throw redirect(rotaLamina(VISAO_PADRAO, params.slug, params.competencia)); },
});
