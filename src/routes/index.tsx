import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { ORDEM_CLASSES, carregarIndex, fundosDoManifest, listarCompetencias, nomeFundo } from "@/lib/laminas";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ mes: z.string().optional() }),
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
  loaderDeps: ({ search }) => ({ mes: search.mes }),
  loader: async ({ deps }) => {
    const comps = listarCompetencias();
    const comp = deps.mes && comps.includes(deps.mes) ? deps.mes : comps[0];
    const idx = await carregarIndex(comp);
    const man = fundosDoManifest(comp);
    const slugs = man.length ? man.map((m) => m.slug) : idx.map((i) => i.slug);
    const fundos = slugs.map((slug) => {
      const m = man.find((x) => x.slug === slug);
      const i = idx.find((x) => x.slug === slug);
      return {
        slug,
        nome: nomeFundo({ nome_oficial: m?.nome_oficial ?? null, aba: i?.aba ?? slug }),
        cnpj: i?.cnpj || null,
        benchmark: m ? m.benchmark : i?.benchmark || null,
        classe: m?.classe ?? "Outros",
        mfo: m?.mfo_exclusivo ?? false,
        erros: m?.erros ?? i?.erros.length ?? 0,
        pendentes: (i?.campos_manuais_pendentes ?? []).filter((c) => !(c === "nome_oficial" && m?.nome_oficial)),
      };
    });
    return { comp, comps, fundos };
  },
  component: Index,
});

const fmtMes = (c: string) => c.split("-").reverse().join("/");

function Index() {
  const { comp, comps, fundos } = Route.useLoaderData();
  const classes = [...ORDEM_CLASSES, ...new Set(fundos.map((f) => f.classe).filter((c) => !ORDEM_CLASSES.includes(c)))];
  return (
    <main className="min-h-screen bg-background">
      <header className="lamina-cabecalho">
        <span className="lamina-logo">butiá</span>
        <span className="text-xs uppercase tracking-[0.2em] text-primary-foreground/70">Competência {fmtMes(comp)}</span>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="font-display text-4xl font-semibold text-primary">Lâminas de desempenho</h1>
        <p className="mt-2 text-muted-foreground">{fundos.length} fundos · dados de {fmtMes(comp)}</p>
        {comps.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {comps.map((c) => (
              <Link key={c} to="/" search={{ mes: c }} className={`rounded-full border px-3 py-1 text-xs ${c === comp ? "border-accent bg-accent text-accent-foreground" : "text-muted-foreground hover:border-accent"}`}>{fmtMes(c)}</Link>
            ))}
          </div>
        )}
        {classes.map((g) => {
          const lista = fundos.filter((f) => f.classe === g);
          if (!lista.length) return null;
          return (
            <section key={g} className="mt-10">
              <h2 className="lamina-titulo-bloco">{g}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {lista.map((f) => (
                  <Link key={f.slug} to="/fundo/$slug/$competencia" params={{ slug: f.slug, competencia: comp }} className="group rounded-lg border bg-card p-4 transition hover:border-accent hover:shadow-md">
                    <div className="flex flex-wrap gap-1.5">
                      {f.erros > 0 && <span className="rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-destructive-foreground">Conferir dados</span>}
                      {f.mfo && <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary">Exclusivo MFO</span>}
                    </div>
                    <p className="mt-1 font-display font-semibold text-primary group-hover:text-accent">{f.nome}</p>
                    {(f.cnpj || f.benchmark) && (
                      <p className="mt-1 text-xs text-muted-foreground">{[f.cnpj && `CNPJ ${f.cnpj}`, f.benchmark].filter(Boolean).join(" · ")}</p>
                    )}
                    {f.pendentes.length > 0 && <p className="mt-2 text-[10px] text-warning-foreground">Pendente: {f.pendentes.join(", ")}</p>}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
