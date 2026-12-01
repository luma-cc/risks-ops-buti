import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaEstoque } from "@/components/termos/PaginaEstoque";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
export const Route = createFileRoute("/ops/termos/estoque-entradas")({
  ssr: false,
  head: () => headTermos("Estoque x Entradas", "Reconciliação do último snapshot com a base de entradas e a Genial (administrador)."),
  component: () => <PortaoCotas><SoAdmin><PaginaEstoque /></SoAdmin></PortaoCotas>,
});
