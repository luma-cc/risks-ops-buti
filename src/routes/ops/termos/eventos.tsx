import { createFileRoute } from "@tanstack/react-router";
import { PaginaTermos, headTermos } from "@/components/termos/PaginaTermos";
import { SecaoEventos } from "@/components/termos/SecaoEventos";

export const Route = createFileRoute("/ops/termos/eventos")({
  head: () => headTermos("Eventos", "Vencimentos e antecipações de contratos a termo dos fundos Butiá."),
  component: () => (
    <PaginaTermos titulo="Eventos" precisa={["eventos.json"]}>
      {(d, x) => <SecaoEventos ev={x.eventos} dataRef={d.data_ref} fundos={d.fundos} />}
    </PaginaTermos>
  ),
});
