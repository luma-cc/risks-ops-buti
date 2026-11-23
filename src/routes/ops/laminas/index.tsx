import { createFileRoute, redirect } from "@tanstack/react-router";
import { rotaVisao, VISAO_PADRAO } from "@/config/rotas";

export const Route = createFileRoute("/ops/laminas/")({
  beforeLoad: () => { throw redirect(rotaVisao(VISAO_PADRAO)); },
});
