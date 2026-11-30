export function CabecalhoTermos({ titulo, sub }: { titulo: string; sub: string }) {
  return (
    <header className="border-b pb-4">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Termos</p>
      <h1 className="font-display text-2xl font-bold text-primary">{titulo}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
    </header>
  );
}
export const Th = ({ c }: { c: string[] }) => <thead className="bg-primary text-primary-foreground"><tr>{c.map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>;
export const Selo = ({ t, alerta }: { t: string; alerta?: boolean }) => <span className={`rounded px-1.5 py-0.5 text-xs ${alerta ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground"}`}>{t}</span>;
