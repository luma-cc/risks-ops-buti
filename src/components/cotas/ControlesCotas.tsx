import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VISOES_COTAS } from "@/lib/cotas-importacao";
export function SeletorVisao({ valor, alterar, todas = true, label = "Visão Butiá", disabled = false }: { valor: string; alterar: (v: string) => void; todas?: boolean; label?: string; disabled?: boolean }) {
  return <div className="min-w-40 space-y-1"><Label className="text-xs text-muted-foreground">{label}</Label><Select value={valor} onValueChange={alterar} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{(todas ? ["Todas", ...VISOES_COTAS] : VISOES_COTAS).map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div>;
}
export function SeloCotas({ status }: { status: string }) {
  return <span className={`inline-flex whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${status === "Com alerta" || status === "Rejeitado" ? "bg-warning/15 text-warning-foreground" : status === "Pendente" || status === "Não cadastrado" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{status}</span>;
}
export const dinheiroCotas = (n?: number) => n === undefined ? "—" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cotaFormatada = (n?: number) => n === undefined ? "—" : n.toLocaleString("pt-BR", { minimumFractionDigits: 7, maximumFractionDigits: 7 });
export const percentualCotas = (n: number | null) => n === null ? "—" : `${(Math.abs(n) < 0.005 ? 0 : n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
export const instanteCotas = (s: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(s));
