import { createFileRoute } from "@tanstack/react-router";
import { HistoricoCotas } from "@/components/cotas/HistoricoCotas";
import { SoAdmin } from "@/components/cotas/AcessoCotas";
import { headCotas } from "@/lib/cotas-importacao";
export const Route = createFileRoute("/ops/cotas/historico")({
  head: () => headCotas("Histórico e Índices", "Histórico de cotas dos fundos, índices e conferência Excel × XML, com acesso administrativo."),
  component: () => <SoAdmin><HistoricoCotas /></SoAdmin>,
});