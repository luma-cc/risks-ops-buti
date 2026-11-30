import { createFileRoute } from "@tanstack/react-router";
import { ExtratoCotas } from "@/components/cotas/ExtratoCotas";
import { SoAdmin } from "@/components/cotas/AcessoCotas";
import { headCotas } from "@/lib/cotas-importacao";
export const Route = createFileRoute("/ops/cotas/extrato")({
  head: () => headCotas("Extrato", "Movimentações de caixa dos fundos, com aplicações, resgates, saldo e origem do arquivo."),
  component: () => <SoAdmin><ExtratoCotas /></SoAdmin>,
});