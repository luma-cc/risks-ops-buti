import { AlertTriangle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function AvisosProcessamento({ avisos, erros }: { avisos: string[]; erros: string[] }) {
  if (!avisos.length && !erros.length) return null;
  return (
    <Popover>
      <PopoverTrigger className="rounded p-1 text-muted-foreground hover:text-primary" aria-label="Avisos do processamento">
        <AlertTriangle className={`h-4 w-4 ${erros.length ? "text-destructive" : ""}`} />
      </PopoverTrigger>
      <PopoverContent className="w-96 text-xs">
        {erros.length > 0 && (<><p className="mb-1 font-semibold text-destructive">Erros</p><ul className="mb-2 list-disc space-y-1 pl-4">{erros.map((e) => <li key={e}>{e}</li>)}</ul></>)}
        {avisos.length > 0 && (<><p className="mb-1 font-semibold">Avisos</p><ul className="list-disc space-y-1 pl-4">{avisos.map((a) => <li key={a}>{a}</li>)}</ul></>)}
      </PopoverContent>
    </Popover>
  );
}
