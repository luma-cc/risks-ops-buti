import { createFileRoute } from "@tanstack/react-router";
import { InicioCotas } from "@/components/cotas/InicioCotas";
import { headCotas } from "@/lib/cotas-importacao";

export const Route = createFileRoute("/ops/cotas/")({ head: () => headCotas("Início", "Posições e série diária de cotas dos fundos Butiá, com conferências e histórico de importações."), component: InicioCotas });
