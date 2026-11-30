import { createFileRoute } from "@tanstack/react-router";
import { headTermos } from "@/components/termos/PaginaTermos";
import { PaginaDatasSuspeitas } from "@/components/termos/PaginaDatasSuspeitas";
import { PortaoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";

export const Route = createFileRoute("/ops/termos/datas-suspeitas")({
  ssr: false,
  head: () => headTermos("Datas suspeitas", "Auditoria de datas do Termos (acesso restrito)."),
  component: () => <PortaoCotas><SoAdmin><PaginaDatasSuspeitas /></SoAdmin></PortaoCotas>,
});
