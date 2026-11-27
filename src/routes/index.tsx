import { createFileRoute, Link } from "@tanstack/react-router";
import { MENU_OPS } from "@/config/menuOps";
import { MENU_RISK } from "@/config/menuRisk";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Butiá Ops & Risks" },
      { name: "description", content: "Butiá Ops & Risks — ferramentas internas da Butiá Investimentos." },
      { property: "og:title", content: "Butiá Ops & Risks" },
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
      <h1 className="font-display text-3xl font-semibold text-primary">Bem-vindo ao Butiá Ops &amp; Risks</h1>
      <p className="mt-2 text-muted-foreground">Escolha um módulo para começar.</p>
      <div className="mt-8 space-y-10">
        {[{ titulo: "OPS", itens: MENU_OPS }, { titulo: "RISKS", itens: MENU_RISK }].map((secao) => <section key={secao.titulo} aria-label={secao.titulo}>
          <h2 className="border-b border-accent pb-2 font-display text-sm font-semibold uppercase text-primary">{secao.titulo}</h2>
          {secao.itens.length === 0 ? <div className="mt-4 rounded-lg border border-dashed px-5 py-6 text-sm text-muted-foreground">Módulos de risco em breve</div> : <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {secao.itens.map((m) => {
          const Icone = m.icone;
          return (
            <Link key={m.id} to={m.to as never} params={m.params as never} className="group rounded-lg border bg-card p-5 transition hover:border-accent hover:shadow-md">
              <Icone className="h-6 w-6 text-accent" />
              <p className="mt-3 font-display text-lg font-semibold text-primary group-hover:text-accent">{m.titulo}</p>
              <p className="mt-1 text-sm text-muted-foreground">{m.descricao}</p>
            </Link>
          );
        })}
          </div>}
        </section>)}
      </div>
    </main>
  );
}
