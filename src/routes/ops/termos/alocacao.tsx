import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaAlocacao } from "@/components/termos/PaginaAlocacao";

export const Route = createFileRoute("/ops/termos/alocacao")({
  head: () => headTermos("Alocação", "Alocação das operações a termo entre os fundos Butiá."),
  component: PaginaAlocacao,
});
