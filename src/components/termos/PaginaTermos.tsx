import { useQueries } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fmtData, termosQuery, type EmAberto, type Entradas, type Eventos } from "@/lib/termos";

/** Head tags shared by the three Termos pages (all noindex). */
export const headTermos = (pagina: string, descricao: string) => {
  const titulo = `Termos · ${pagina} — Butiá Ops & Risks`;
  return {
    meta: [
      { title: titulo },
      { name: "description", content: descricao },
      { property: "og:title", content: titulo },
      { property: "og:description", content: descricao },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  };
};

const ARQUIVOS = ["em_aberto.json", "eventos.json", "entradas.json"] as const;
export interface DadosTermos { emAberto: EmAberto; eventos: Eventos; entradas: Entradas }

/** Loads the Termos files a page needs and renders the shared header "Dados em {data_ref} (D-1)". */
export function PaginaTermos({ titulo, children, precisa = [] }: { titulo: string; precisa?: ("eventos.json" | "entradas.json")[]; children: (d: EmAberto, x: DadosTermos) => React.ReactNode }) {
  const arquivos = ARQUIVOS.filter((a) => a === "em_aberto.json" || precisa.includes(a));
  const qs = useQueries({ queries: arquivos.map((a) => termosQuery(a)) });
  if (qs.some((q) => q.isPending)) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Carregando…</p>;
  const faltando = arquivos.filter((_, i) => qs[i]?.isError);
  if (faltando.length) return (
    <div role="alert" className="m-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
      Não foi possível carregar os dados de Termos. Arquivo não encontrado: {faltando.map((f) => `/data/termos/${f}`).join(", ")}.
    </div>
  );
  const por = (a: string) => qs[arquivos.indexOf(a as never)]?.data;
  const d = por("em_aberto.json") as EmAberto;
  const x = { emAberto: d, eventos: por("eventos.json") as Eventos, entradas: por("entradas.json") as Entradas };
  return (
    <TooltipProvider>
      <div className="space-y-6 px-4 py-6 sm:px-6">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">Termos</p>
          <h1 className="font-display text-xl font-semibold text-primary">{titulo}</h1>
          <p className="text-sm text-muted-foreground">Dados em {fmtData(d.data_ref)} (D-1)</p>
        </header>
        {children(d, x)}
      </div>
    </TooltipProvider>
  );
}
