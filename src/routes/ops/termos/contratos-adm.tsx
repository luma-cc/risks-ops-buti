import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaContratosAdm } from "@/components/termos/PaginaContratosAdm";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";

export const Route = createFileRoute("/ops/termos/contratos-adm")({
  ssr: false,
  head: () => headTermos("Contratos a termo (administrador)", "Snapshot diário do administrador (acesso restrito)."),
  component: () => <PortaoCotas><SoAdmin><PaginaContratosAdm /></SoAdmin></PortaoCotas>,
});
