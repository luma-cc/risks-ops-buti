import { createFileRoute, Link } from "@tanstack/react-router";
import { MENU_OPS as MODULOS } from "@/config/menuOps";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Butiá Ops" },
      { name: "description", content: "Butiá Ops — ferramentas internas da Butiá Investimentos." },
      { property: "og:title", content: "Butiá Ops" },
      { property: "og:description", content: "Ferramentas internas da Butiá Investimentos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Inicio,
});

function Inicio() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-12">
      <h1 className="font-display text-3xl font-semibold text-primary">Bem-vindo ao Butiá Ops</h1>
      <p className="mt-2 text-muted-foreground">Escolha um módulo para começar.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {MODULOS.map((m) => {
          const Icone = m.icone;
          return (
            <Link key={m.id} to={m.to as never} params={m.params as never} className="group rounded-lg border bg-card p-5 transition hover:border-accent hover:shadow-md">
              <Icone className="h-6 w-6 text-accent" />
              <p className="mt-3 font-display text-lg font-semibold text-primary group-hover:text-accent">{m.titulo}</p>
              <p className="mt-1 text-sm text-muted-foreground">{m.descricao}</p>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
