import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { corretoraExibida } from "@/lib/termos";

export function Chips({ legenda, opcoes, valor, onChange, rotulo }: { legenda: string; opcoes: string[]; valor: string[]; onChange: (v: string[]) => void; rotulo?: (o: string) => string }) {
  return (
    <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-xs text-muted-foreground">{legenda}</legend>
      <div className="flex flex-wrap gap-1">{opcoes.map((o) => {
        const on = valor.includes(o);
        return <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? valor.filter((x) => x !== o) : [...valor, o])}
          className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{rotulo ? rotulo(o) : o}</button>;
      })}</div>
    </fieldset>
  );
}
export const Selo = ({ children, forte }: { children: React.ReactNode; forte?: boolean }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${forte ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}>{children}</span>
);
/** Broker cell: name with the code in a tooltip; only the code when there is no distinct name. */
export function Corretora({ codigo, nome }: { codigo: number | string | null | undefined; nome?: string | null | undefined }) {
  const c = corretoraExibida(codigo, nome);
  if (!c.dica) return <>{c.texto}</>;
  return <Tooltip><TooltipTrigger asChild><span tabIndex={0} className="cursor-default underline decoration-dotted decoration-muted-foreground/50 underline-offset-2">{c.texto}</span></TooltipTrigger><TooltipContent>Código {c.dica}</TooltipContent></Tooltip>;
}
