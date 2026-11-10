import type { Grupo } from "@/lib/grupos";
import { rotuloMes } from "@/lib/grupos";
import { BotaoZip } from "./BotoesPdf";

interface Props {
  grupo: Grupo;
  todas: boolean;
  nomes: Record<string, string>;
  fundo?: string | undefined;
  comp: string;
  comps: string[];
  onFundo: (slug: string | undefined) => void;
  onMes: (comp: string) => void;
}

const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export function BarraFiltros({ grupo, todas, nomes, fundo, comp, comps, onFundo, onMes }: Props) {
  const classes: string[] = [];
  for (const f of grupo.fundos) if (!classes.includes(f.classe ?? "Outros")) classes.push(f.classe ?? "Outros");
  const opcao = (slug: string) => <option key={slug} value={slug}>{nomes[slug] ?? slug}</option>;
  return (
    <div className="flex flex-wrap items-end gap-3 border-b bg-background/95 px-4 py-3">
      <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[11px] uppercase tracking-wider text-muted-foreground sm:flex-none">
        Fundo
        <select className={sel} value={fundo ?? ""} onChange={(e) => onFundo(e.target.value || undefined)}>
          <option value="">Todos os fundos deste grupo</option>
          {todas
            ? classes.map((c) => (
                <optgroup key={c} label={c}>{grupo.fundos.filter((f) => (f.classe ?? "Outros") === c).map((f) => opcao(f.slug))}</optgroup>
              ))
            : grupo.fundos.map((f) => opcao(f.slug))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
        Competência
        <select className={sel} value={comp} onChange={(e) => onMes(e.target.value)}>
          {comps.map((c) => <option key={c} value={c}>{rotuloMes(c)}</option>)}
        </select>
      </label>
      {!fundo && <div className="ml-auto"><BotaoZip fundos={grupo.fundos} grupo={grupo.slug} comp={comp} nomes={nomes} /></div>}
    </div>
  );
}
