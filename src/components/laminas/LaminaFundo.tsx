import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LaminaView } from "@/components/lamina/Lamina";
import { laminaQuery, type ManifestFundo } from "@/lib/laminas";
import { rotuloMes } from "@/lib/grupos";
import { BotaoPdf } from "./BotoesPdf";

/** Loads one fund's sheet and renders the existing LaminaView unchanged. `lazy` defers fetch until near viewport. */
export function LaminaFundo({ fundo, comp, lazy = false }: { fundo: ManifestFundo; comp: string; lazy?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(!lazy);
  useEffect(() => {
    if (visivel || !ref.current) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setVisivel(true), { rootMargin: "800px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visivel]);
  const q = useQuery({ ...laminaQuery(fundo.slug, comp), enabled: visivel });

  if (!visivel || q.isPending)
    return <div ref={ref} className="flex min-h-[600px] items-center justify-center text-xs text-muted-foreground">Carregando lâmina…</div>;
  if (q.isError) return <p className="rounded border border-destructive/40 p-3 text-sm text-destructive">Não foi possível carregar a lâmina.</p>;
  if (!q.data) return <p className="rounded border bg-card p-4 text-sm text-muted-foreground">Sem lâmina deste fundo em {rotuloMes(comp)}</p>;
  const l = q.data;
  return (
    <div className="space-y-2">
      <BotaoPdf fundo={fundo} comp={comp} />
      <LaminaView
      l={{ ...l, fundo: { ...l.fundo, nome_oficial: l.fundo.nome_oficial || fundo.nome_oficial || null, benchmark: fundo.benchmark ?? "" }, erros: fundo.erros, mfo: fundo.mfo_exclusivo }}
    />
    </div>
  );
}
