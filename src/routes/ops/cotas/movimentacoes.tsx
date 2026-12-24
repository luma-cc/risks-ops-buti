import { createFileRoute } from "@tanstack/react-router";
import { MovimentacoesCotas } from "@/components/cotas/MovimentacoesCotas";
import { SoAdmin } from "@/components/cotas/AcessoCotas";
import { headCotas } from "@/lib/cotas-importacao";
export const Route = createFileRoute("/ops/cotas/movimentacoes")({
  head: () => headCotas("Movimentações", "Captação, resgates, come-cotas e AuM da Asset por fundo e distribuidor, com acesso administrativo."),
  component: () => <SoAdmin><MovimentacoesCotas /></SoAdmin>,
});
