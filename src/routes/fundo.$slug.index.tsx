import { createFileRoute, redirect } from "@tanstack/react-router";
import { listarCompetencias } from "@/lib/laminas";

export const Route = createFileRoute("/fundo/$slug/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/fundo/$slug/$competencia", params: { slug: params.slug, competencia: listarCompetencias()[0] } });
  },
});
