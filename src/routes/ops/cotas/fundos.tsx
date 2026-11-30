import { createFileRoute } from "@tanstack/react-router";
import { SoAdmin } from "@/components/cotas/AcessoCotas";
import { FundosCotas } from "@/components/cotas/FundosCotas";
import { headCotas } from "@/lib/cotas-importacao";
export const Route = createFileRoute("/ops/cotas/fundos")({ head: () => headCotas("Fundos", "Cadastro e configuração de recebimento diário dos fundos Butiá."), component: () => <SoAdmin><FundosCotas /></SoAdmin> });
