import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { LaminaView } from "@/components/lamina/Lamina";
import { carregarLamina, fundoDoManifest, nomeFundo } from "@/lib/laminas";

export const Route = createFileRoute("/fundo/$slug/$competencia")({
  loader: async ({ params }) => {
    const l = await carregarLamina(params.slug, params.competencia);
    if (!l) throw notFound();
    const m = fundoDoManifest(params.slug, params.competencia);
    return {
      ...l,
      fundo: { ...l.fundo, nome_oficial: l.fundo.nome_oficial || m?.nome_oficial || null, benchmark: m ? (m.benchmark ?? "") : l.fundo.benchmark },
      erros: m?.erros ?? 0,
      mfo: m?.mfo_exclusivo ?? false,
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Lâmina não encontrada" }, { name: "robots", content: "noindex" }] };
    const t = `${nomeFundo(loaderData.fundo)} — ${loaderData.competencia_texto}`;
    const d = `Lâmina de desempenho de ${nomeFundo(loaderData.fundo)}, competência ${loaderData.competencia_texto}.`;
    return {
      meta: [
        { title: t }, { name: "description", content: d },
        { property: "og:title", content: t }, { property: "og:description", content: d },
        { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3">
      <p className="text-muted-foreground">Lâmina não encontrada para esta competência.</p>
      <Link to="/" className="text-accent underline">Ver todos os fundos</Link>
    </div>
  ),
  component: Pagina,
});

function Pagina() {
  const l = Route.useLoaderData();
  return (
    <main className="min-h-screen bg-muted py-6 sm:py-10">
      <div className="mx-auto max-w-[900px] px-3">
        <Link to="/" className="mb-4 inline-block text-sm text-muted-foreground hover:text-accent">← Todos os fundos</Link>
        <LaminaView l={l} />
      </div>
    </main>
  );
}
