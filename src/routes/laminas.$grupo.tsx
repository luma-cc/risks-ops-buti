import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { BarraFiltros } from "@/components/laminas/BarraFiltros";
import { LaminaFundo } from "@/components/laminas/LaminaFundo";
import { GRUPO_TODAS, grupoPorSlug, rotuloMes } from "@/lib/grupos";
import { fundosDoManifest, indexQuery, listarCompetencias, manifestQuery, nomeFundo } from "@/lib/laminas";

const busca = z.object({
  fundo: fallback(z.string(), "").optional(),
  mes: fallback(z.string(), "").optional(),
});

export const Route = createFileRoute("/laminas/$grupo")({
  validateSearch: zodValidator(busca),
  head: () => ({
    meta: [
      { title: "Lâminas — Butiá Ops" },
      { name: "description", content: "Lâminas mensais de desempenho dos fundos Butiá, filtradas por grupo, fundo e competência." },
      { property: "og:title", content: "Lâminas — Butiá Ops" },
      { property: "og:description", content: "Lâminas mensais de desempenho dos fundos Butiá." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

const Discreto = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>
);

function Pagina() {
  const { grupo: grupoSlug } = Route.useParams();
  const { fundo, mes } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const mq = useQuery(manifestQuery());

  const comps = mq.data ? listarCompetencias(mq.data) : [];
  const comp = mes && comps.includes(mes) ? mes : mq.data?.competencia_mais_recente ?? "";
  const iq = useQuery({ ...indexQuery(comp), enabled: !!comp });

  if (mq.isPending) return <Discreto>Carregando…</Discreto>;
  if (mq.isError) return <Discreto>Não foi possível carregar a lista de fundos.</Discreto>;

  const m = mq.data;
  const grupo = grupoPorSlug(m, comp, grupoSlug);
  const fundosMes = fundosDoManifest(m, comp);
  const nomes: Record<string, string> = {};
  for (const f of fundosMes) {
    const i = iq.data?.find((x) => x.slug === f.slug);
    nomes[f.slug] = nomeFundo({ nome_oficial: f.nome_oficial, aba: i?.aba ?? f.slug });
  }

  if (!grupo)
    return (
      <Discreto>
        Grupo não encontrado em {rotuloMes(comp)}.{" "}
        <Link to="/laminas/$grupo" params={{ grupo: GRUPO_TODAS }} search={{ mes }} className="text-accent underline">Ver todas</Link>
      </Discreto>
    );

  const selecionado = fundo ? fundosMes.find((f) => f.slug === fundo) : undefined;

  return (
    <div>
      <BarraFiltros
        grupo={grupo}
        todas={grupo.slug === GRUPO_TODAS}
        nomes={nomes}
        fundo={fundo || undefined}
        comp={comp}
        comps={comps}
        onFundo={(f) => navigate({ search: (p) => ({ ...p, fundo: f }) })}
        onMes={(c) => navigate({ search: (p) => ({ ...p, mes: c }) })}
      />
      <main className="bg-muted py-6 sm:py-10">
        <div className="mx-auto max-w-[900px] space-y-10 px-3">
          {fundo ? (
            selecionado ? (
              <LaminaFundo key={`${comp}-${fundo}`} fundo={selecionado} comp={comp} />
            ) : (
              <p className="rounded border bg-card p-4 text-sm text-muted-foreground">Sem lâmina deste fundo em {rotuloMes(comp)}</p>
            )
          ) : (
            grupo.fundos.map((f) => <LaminaFundo key={`${comp}-${f.slug}`} fundo={f} comp={comp} lazy />)
          )}
        </div>
      </main>
    </div>
  );
}
