import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LaminaFundo } from "@/components/laminas/LaminaFundo";
import { fundosDoManifest, manifestQuery } from "@/lib/laminas";
import { rotuloMes } from "@/lib/grupos";

export const Route = createFileRoute("/laminas/$competencia/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `Lâmina ${params.slug} · ${params.competencia} — Butiá Ops` },
      { name: "description", content: "Lâmina mensal de desempenho do fundo Butiá, pronta para baixar em PDF." },
      { property: "og:title", content: `Lâmina ${params.slug} — Butiá Ops` },
      { property: "og:description", content: "Lâmina mensal de desempenho do fundo Butiá." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

function Pagina() {
  const { competencia, slug } = Route.useParams();
  const mq = useQuery(manifestQuery());
  if (mq.isPending) return <p className="p-10 text-center text-sm text-muted-foreground">Carregando…</p>;
  const fundo = mq.data ? fundosDoManifest(mq.data, competencia).find((f) => f.slug === slug) : undefined;
  return (
    <div className="mx-auto max-w-[900px] space-y-3 p-4">
      <Link to="/laminas/$grupo" params={{ grupo: "todas" }} search={{ fundo: slug, mes: competencia }} className="text-sm text-muted-foreground hover:underline">← Voltar às lâminas</Link>
      {fundo ? <LaminaFundo fundo={fundo} comp={competencia} /> : <p className="text-sm text-muted-foreground">Fundo não encontrado em {rotuloMes(competencia)}.</p>}
    </div>
  );
}
