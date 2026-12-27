import { createFileRoute, redirect } from "@tanstack/react-router";
import { ROTA_CADASTRO } from "@/config/rotas";
export const Route = createFileRoute("/ops/cotas/fundos")({ beforeLoad: () => { throw redirect({ to: ROTA_CADASTRO, statusCode: 301 }); } });
