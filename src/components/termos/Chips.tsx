export function Chips({ legenda, opcoes, valor, onChange }: { legenda: string; opcoes: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-xs text-muted-foreground">{legenda}</legend>
      <div className="flex flex-wrap gap-1">{opcoes.map((o) => {
        const on = valor.includes(o);
        return <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? valor.filter((x) => x !== o) : [...valor, o])}
          className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{o}</button>;
      })}</div>
    </fieldset>
  );
}
export const Selo = ({ children, forte }: { children: React.ReactNode; forte?: boolean }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${forte ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}>{children}</span>
);
