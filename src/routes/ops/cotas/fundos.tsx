import { createFileRoute } from "@tanstack/react-router";
import { FundosCotas } from "@/components/cotas/FundosCotas";
import { headCotas } from "@/lib/cotas-importacao";
export const Route = createFileRoute("/ops/cotas/fundos")({ head: () => headCotas("Fundos", "Cadastro único e situação dos fundos Butiá no módulo Cotas."), component: FundosCotas });
