import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { fmtPct, laminaQuery } from "@/lib/laminas";
import { nomeCurto, retorno12, rotuloMesCurto, type FundoVisao } from "@/lib/visoes";
import { rotaLamina } from "@/config/rotas";

/** One fund card; its JSON loads only when the card nears the viewport. */
export function CartaoFundo({ f, visao, mes }: { f: FundoVisao; visao: string; mes: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    if (perto || !ref.current) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setPerto(true), { rootMargin: "300px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [perto]);
  const q = useQuery({ ...laminaQuery(f.slug, mes), enabled: perto && f.disponivel });
  const json = q.data as (typeof q.data & { fundo: { nome_curto?: string | null } }) | null | undefined;
  const nome = nomeCurto(f, json?.fundo?.nome_curto);
  const temBench = !!f.benchmark;
  const r = retorno12(q.data, temBench);

  const corpo = (
    <div ref={ref} className={`flex h-full flex-col gap-2 rounded-lg border bg-card p-4 transition ${f.disponivel ? "hover:border-accent hover:shadow-md" : "opacity-50"}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-display text-base font-semibold leading-tight text-primary">{nome}</p>
        {f.mfo_exclusivo && <Badge variant="secondary" className="shrink-0 text-[10px]">Exclusivo</Badge>}
      </div>
      {visao === "anbima" && f.classificacao_anbima && <p className="text-xs text-muted-foreground">{f.classificacao_anbima}</p>}
      {temBench && <p className="text-xs text-muted-foreground">Benchmark: {f.benchmark}</p>}
      <div className="mt-auto pt-2 text-sm">
        {!f.disponivel ? (
          <span className="text-xs text-muted-foreground">Sem lâmina em {rotuloMesCurto(mes)}</span>
        ) : q.isError ? (
          <span className="text-xs text-muted-foreground">Não foi possível carregar.</span>
        ) : !r ? (
          <span className="text-xs text-muted-foreground">{q.isPending ? "Carregando…" : ""}</span>
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Retorno 12 m</span>
            <span className="tabular-nums font-semibold text-primary">Fundo {fmtPct(r.fundo)}</span>
            {temBench && <span className="tabular-nums text-muted-foreground">{f.benchmark} {fmtPct(r.benchmark ?? null)}</span>}
          </div>
        )}
      </div>
    </div>
  );
  if (!f.disponivel) return corpo;
  return <Link {...rotaLamina(visao, f.slug, mes)} className="block h-full">{corpo}</Link>;
}
