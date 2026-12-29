import { createFileRoute, redirect } from "@tanstack/react-router";
import { ROTA_COTAS } from "@/config/rotas";

export const Route = createFileRoute("/ops/cotas/inicio")({
  beforeLoad: () => { throw redirect({ to: ROTA_COTAS, statusCode: 301 }); },
});
