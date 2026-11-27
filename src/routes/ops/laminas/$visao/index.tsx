import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { CartaoFundo } from "@/components/laminas/CartaoFundo";
import { SeletorMes } from "@/components/laminas/SeletorMes";
import { BotaoZip } from "@/components/laminas/BotoesPdf";
import { useVisao } from "@/lib/useVisao";
import { nomeCurto } from "@/lib/visoes";

export const Route = createFileRoute("/ops/laminas/$visao/")({
  validateSearch: zodValidator(z.object({ mes: fallback(z.string(), "").optional() })),
  head: () => ({
    meta: [
      { title: "Lâminas por visão — Butiá Ops & Risks" },
      { name: "description", content: "Fundos Butiá agrupados pela Visão Butiá ou pela Visão ANBIMA, com retorno de 12 meses e lâminas para baixar." },
      { property: "og:title", content: "Lâminas por visão — Butiá Ops & Risks" },
      { property: "og:description", content: "Fundos Butiá por visão, com lâminas mensais em PDF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

const Discreto = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;

function Pagina() {
  const { visao } = Route.useParams();
  const { mes } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { mq, cq, comps, comp, grupos, nomeVisao } = useVisao(visao, mes);

  if (mq.isPending || cq.isPending) return <Discreto>Carregando…</Discreto>;
  if (cq.isError) return <Discreto>Erro de configuração: não foi possível ler categorias.json.</Discreto>;
  if (mq.isError) return <Discreto>Não foi possível carregar a lista de fundos.</Discreto>;
  if (!grupos) return <Discreto>Visão não encontrada.</Discreto>;

  const todos = grupos.flatMap((g) => g.fundos);
  const nomes = Object.fromEntries(todos.map((f) => [f.slug, nomeCurto(f)]));

  return (
    <div>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <h1 className="mr-auto font-display text-xl font-semibold text-primary">{nomeVisao}</h1>
        <SeletorMes comp={comp} comps={comps} onMes={(c) => navigate({ search: (p) => ({ ...p, mes: c }) })} />
        <BotaoZip fundos={todos.filter((f) => f.disponivel)} pulados={todos.filter((f) => !f.disponivel).map((f) => nomes[f.slug] ?? f.slug)} visao={visao} comp={comp} nomes={nomes} />
      </div>
      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
        {grupos.map((g) => (
          <section key={g.id}>
            <h2 className="border-b-2 border-accent pb-1 font-display text-lg font-semibold text-primary">{g.nome}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.fundos.map((f) => <CartaoFundo key={`${comp}-${f.slug}`} f={f} visao={visao} mes={comp} />)}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
