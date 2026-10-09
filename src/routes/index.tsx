import { createFileRoute, Link } from "@tanstack/react-router";
import { carregarIndex, familias, listarCompetencias, nomeFundo } from "@/lib/laminas";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Lâminas de Desempenho — Butiá Investimentos" },
      { name: "description", content: "Relatórios mensais de desempenho dos fundos Butiá Investimentos." },
      { property: "og:title", content: "Lâminas de Desempenho — Butiá Investimentos" },
      { property: "og:description", content: "Relatórios mensais de desempenho dos fundos Butiá Investimentos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async () => {
    const comp = listarCompetencias()[0];
    return { comp, fundos: await carregarIndex(comp) };
  },
  component: Index,
});

function Index() {
  const { comp, fundos } = Route.useLoaderData();
  const grupos = ["Renda Fixa", "Multimercado", "Ações"];
  return (
    <main className="min-h-screen bg-background">
      <header className="lamina-cabecalho">
        <span className="lamina-logo">butiá</span>
        <span className="text-xs uppercase tracking-[0.2em] text-primary-foreground/70">Competência {comp.split("-").reverse().join("/")}</span>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="font-display text-4xl font-semibold text-primary">Lâminas de desempenho</h1>
        <p className="mt-2 text-muted-foreground">{fundos.length} fundos · dados de {comp.split("-").reverse().join("/")}</p>
        {grupos.map((g) => (
          <section key={g} className="mt-10">
            <h2 className="lamina-titulo-bloco">{g}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fundos.filter((f) => (familias[f.slug] ?? "Ações") === g).map((f) => (
                <Link key={f.slug} to="/fundo/$slug/$competencia" params={{ slug: f.slug, competencia: comp }} className="group rounded-lg border bg-card p-4 transition hover:border-accent hover:shadow-md">
                  <p className="font-display font-semibold text-primary group-hover:text-accent">{nomeFundo(f)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">CNPJ {f.cnpj} · {f.benchmark ?? "-"}</p>
                  {f.campos_manuais_pendentes.length > 0 && (
                    <p className="mt-2 text-[10px] text-warning-foreground">Pendente: {f.campos_manuais_pendentes.join(", ")}</p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
