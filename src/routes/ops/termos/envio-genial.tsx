import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaEnvioGenial } from "@/components/termos/PaginaEnvioGenial";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";

export const Route = createFileRoute("/ops/termos/envio-genial")({
  ssr: false,
  head: () => headTermos("Envio Genial", "Envio semanal à Genial (acesso restrito)."),
  component: () => <PortaoCotas><SoAdmin><PaginaEnvioGenial /></SoAdmin></PortaoCotas>,
});
