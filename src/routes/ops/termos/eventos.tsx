import { createFileRoute } from "@tanstack/react-router";
import { PaginaTermos, headTermos } from "@/components/termos/PaginaTermos";
import { EventosComSnapshots } from "@/components/termos/EventosComSnapshots";

export const Route = createFileRoute("/ops/termos/eventos")({
  head: () => headTermos("Eventos", "Vencimentos e antecipações de contratos a termo dos fundos Butiá."),
  component: () => (
    <PaginaTermos titulo="Eventos" precisa={["eventos.json"]}>
      {(d, x) => <EventosComSnapshots ev={x.eventos} d={d} />}
    </PaginaTermos>
  ),
});
