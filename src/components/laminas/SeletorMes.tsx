import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rotuloMes } from "@/lib/visoes";

export function SeletorMes({ comp, comps, onMes }: { comp: string; comps: string[]; onMes: (c: string) => void }) {
  return (
    <Select value={comp} onValueChange={onMes}>
      <SelectTrigger className="h-9 w-[190px]" aria-label="Competência"><SelectValue /></SelectTrigger>
      <SelectContent>{comps.map((c) => <SelectItem key={c} value={c}>{rotuloMes(c)}</SelectItem>)}</SelectContent>
    </Select>
  );
}
