import { useEffect } from "react";
import { tituloPdf } from "@/lib/pdf/nomes";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { LaminaFundo } from "@/components/laminas/LaminaFundo";
import { SeletorMes } from "@/components/laminas/SeletorMes";
import { useVisao } from "@/lib/useVisao";
import { nomeCurto, rotuloMes } from "@/lib/visoes";
import { rotaLamina, rotaVisao } from "@/config/rotas";

export const Route = createFileRoute("/ops/laminas/$visao/$slug")({
  validateSearch: zodValidator(z.object({ mes: fallback(z.string(), "").optional() })),
  head: ({ params }) => ({
    meta: [
      { title: `Lâmina ${params.slug} — Butiá Ops & Risks` },
      { name: "description", content: "Lâmina mensal de desempenho do fundo Butiá, pronta para baixar em PDF." },
      { property: "og:title", content: `Lâmina ${params.slug} — Butiá Ops & Risks` },
      { property: "og:description", content: "Lâmina mensal de desempenho do fundo Butiá." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

function Pagina() {
  const { visao, slug } = Route.useParams();
  const { mes } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { mq, cq, comps, comp, grupos } = useVisao(visao, mes);
  const fundoAtual = grupos?.flatMap((g) => g.fundos).find((f) => f.slug === slug);
  const titulo = fundoAtual && comp ? tituloPdf(fundoAtual, comp) : "";
  useEffect(() => {
    if (!titulo) return;
    const anterior = document.title;
    document.title = titulo; // "Salvar como PDF" suggests the same name as the export
    return () => { document.title = anterior; };
  }, [titulo]);
  if (mq.isPending || cq.isPending) return <p className="p-10 text-center text-sm text-muted-foreground">Carregando…</p>;

  const grupo = grupos?.find((g) => g.fundos.some((f) => f.slug === slug));
  const lista = grupo?.fundos ?? [];
  const i = lista.findIndex((f) => f.slug === slug);
  const fundo = lista[i];
  const ant = i > 0 ? lista[i - 1] : undefined;
  const prox = i >= 0 && i < lista.length - 1 ? lista[i + 1] : undefined;
  const seta = "inline-flex h-8 w-8 items-center justify-center rounded border text-muted-foreground hover:text-primary";

  return (
    <div>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <Link {...rotaVisao(visao, mes)} className="text-sm text-muted-foreground hover:text-primary">← Voltar</Link>
        <h1 className="mr-auto font-display text-lg font-semibold text-primary">{fundo ? nomeCurto(fundo) : slug}</h1>
        {ant && <Link {...rotaLamina(visao, ant.slug, mes)} className={seta} aria-label="Fundo anterior"><ChevronLeft className="h-4 w-4" /></Link>}
        {prox && <Link {...rotaLamina(visao, prox.slug, mes)} className={seta} aria-label="Próximo fundo"><ChevronRight className="h-4 w-4" /></Link>}
        <SeletorMes comp={comp} comps={comps} onMes={(c) => navigate({ search: (p) => ({ ...p, mes: c }) })} />
      </div>
      <main className="bg-muted py-6 sm:py-10">
        <div className="mx-auto max-w-[900px] px-3">
          {fundo && fundo.disponivel ? (
            <LaminaFundo key={`${comp}-${slug}`} fundo={fundo} comp={comp} />
          ) : (
            <p className="rounded border bg-card p-4 text-sm text-muted-foreground">Sem lâmina deste fundo em {rotuloMes(comp)}.</p>
          )}
        </div>
      </main>
    </div>
  );
}
