import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaCorretagem } from "@/components/termos/PaginaCorretagem";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
export const Route = createFileRoute("/ops/termos/corretagem")({
  ssr: false,
  head: () => headTermos("Corretagem e rebate", "Controle administrativo de corretagem por corretora, contrato e mês, com conferência do CDI."),
  component: () => <PortaoCotas><SoAdmin><PaginaCorretagem /></SoAdmin></PortaoCotas>,
});