import { createFileRoute } from "@tanstack/react-router";
import { PaginaTermos, headTermos } from "@/components/termos/PaginaTermos";
import { EntradasComLegado } from "@/components/termos/EntradasComLegado";

export const Route = createFileRoute("/ops/termos/entradas")({
  head: () => headTermos("Base de entradas", "Base de entradas de contratos a termo dos fundos Butiá."),
  component: () => (
    <PaginaTermos titulo="Base de entradas" precisa={["entradas.json"]}>
      {(d, x) => <EntradasComLegado en={x.entradas} dataRef={d.data_ref} fundos={d.fundos} />}
    </PaginaTermos>
  ),
});
