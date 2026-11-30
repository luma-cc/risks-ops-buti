import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PortaoCotas } from "@/components/cotas/AcessoCotas";

export const Route = createFileRoute("/ops/cotas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Cotas · Butiá Ops & Risks" }, { name: "robots", content: "noindex" }] }),
  component: () => <PortaoCotas><Outlet /></PortaoCotas>,
});
