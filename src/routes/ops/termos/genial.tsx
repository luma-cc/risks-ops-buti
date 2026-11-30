import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaGenial } from "@/components/termos/PaginaGenial";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";

export const Route = createFileRoute("/ops/termos/genial")({
  ssr: false,
  head: () => headTermos("Genial", "Conferência da devolução da Genial (acesso restrito)."),
  component: () => <PortaoCotas><SoAdmin><PaginaGenial /></SoAdmin></PortaoCotas>,
});
