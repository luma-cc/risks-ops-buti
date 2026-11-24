import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LaminaView } from "@/components/lamina/Lamina";
import { laminaQuery, type ManifestFundo } from "@/lib/laminas";
import { rotuloMes } from "@/lib/visoes";
import { BotaoPdf } from "./BotoesPdf";
import { LaminaMarketing, LARGURA_MKT } from "@/components/lamina-mkt/LaminaMarketing";
import { FUNDOS_MODELO_MKT } from "@/config/textosFixos";
import { CASCATA_OMITIR_SE_AVISO } from "@/config/cascata";
import { estadoCascata, precisaRevisar, type LaminaMkt } from "@/lib/mkt";

/** Shows the fixed-width A4 sheet zoomed to fit the available width. */
function LaminaMktAjustada({ l }: { l: LaminaMkt }) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => e && setZoom(Math.min(1, e.contentRect.width / LARGURA_MKT)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="w-full">
      {precisaRevisar(l) && <p className="mkt-revisar mx-auto mb-2 max-w-[794px] rounded p-2 text-sm">Revisar dados antes de distribuir</p>}
      <div className="mx-auto" style={{ width: LARGURA_MKT, zoom }}><LaminaMarketing l={l} /></div>
    </div>
  );
}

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
      {FUNDOS_MODELO_MKT.includes(fundo.slug) && (["mensal", "12m"] as const)
        .filter((j) => estadoCascata((l as unknown as LaminaMkt).cascata?.[j], CASCATA_OMITIR_SE_AVISO) === "omitida")
        .map((j) => <p key={j} className="rounded border border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground">Atribuição {j === "mensal" ? "mensal" : "12 meses"} não fecha com o total — bloco omitido no PDF. Revisar no cockpit.</p>)}
      {FUNDOS_MODELO_MKT.includes(fundo.slug) ? <LaminaMktAjustada l={l as unknown as LaminaMkt} /> : <LaminaView
      l={{ ...l, fundo: { ...l.fundo, nome_oficial: l.fundo.nome_oficial || fundo.nome_oficial || null, benchmark: fundo.benchmark ?? "" }, erros: fundo.erros, mfo: fundo.mfo_exclusivo }}
    />}
    </div>
  );
}
