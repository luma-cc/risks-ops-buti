import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaConferenciaHistorico } from "@/components/termos/PaginaConferenciaHistorico";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
export const Route = createFileRoute("/ops/termos/conferencia-historico")({
  ssr: false,
  head: () => headTermos("Conferência do histórico", "Conferência e substituição auditável de eventos de contratos a termo (administrador)."),
  component: () => <PortaoCotas><SoAdmin><PaginaConferenciaHistorico /></SoAdmin></PortaoCotas>,
});