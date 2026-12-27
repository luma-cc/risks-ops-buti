import { createFileRoute } from "@tanstack/react-router";
import { PortaoCotas } from "@/components/cotas/AcessoCotas";
import { FundosCotas } from "@/components/cotas/FundosCotas";
export const Route = createFileRoute("/ops/cadastro")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { busca?: string; status?: string; administrador?: string; visao?: string; ordem?: string; desc?: boolean } => ({
    ...(typeof s['busca'] === 'string' ? { busca: s['busca'] } : {}),
    ...(typeof s['status'] === 'string' ? { status: s['status'] } : {}),
    ...(typeof s['administrador'] === 'string' ? { administrador: s['administrador'] } : {}),
    ...(typeof s['visao'] === 'string' ? { visao: s['visao'] } : {}),
    ...(typeof s['ordem'] === 'string' ? { ordem: s['ordem'] } : {}),
    ...(typeof s['desc'] === 'boolean' ? { desc: s['desc'] } : {}),
  }),
  head: () => ({ meta: [{ title: "Cadastro · Butiá Ops & Risks" }, { name: "description", content: "Cadastro vigente de fundos, classificações, encerramento e validação." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Cadastro · Butiá Ops & Risks" }, { property: "og:description", content: "Cadastro vigente de fundos e validação." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <PortaoCotas><FundosCotas /></PortaoCotas>,
});
