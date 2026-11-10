import { createFileRoute, redirect } from "@tanstack/react-router";

// Legacy URL: forwards to the new Lâminas page (latest month).
export const Route = createFileRoute("/fundo/$slug/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/laminas/$grupo", params: { grupo: "todas" }, search: { fundo: params.slug } });
  },
});
