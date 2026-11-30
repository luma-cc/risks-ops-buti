import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { brParaISO, isoParaBR } from "@/lib/termos-adm";

/** Date field typed as dd/mm/aaaa; emits "AAAA-MM-DD" (or "" when cleared). Never infers another format. */
export function CampoData({ valor, alterar, id, className, rotulo }: { valor: string; alterar: (iso: string) => void; id?: string; className?: string; rotulo?: string }) {
  const [txt, setTxt] = useState(isoParaBR(valor));
  useEffect(() => { setTxt(isoParaBR(valor)); }, [valor]);
  const mudar = (raw: string) => {
    const d = raw.replace(/\D/g, "").slice(0, 8);
    const t = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
    setTxt(t);
    if (!t) alterar("");
    else { const iso = brParaISO(t); if (iso) alterar(iso); }
  };
  const invalido = txt.length > 0 && !brParaISO(txt);
  return <Input id={id} aria-label={rotulo} inputMode="numeric" placeholder="dd/mm/aaaa" className={`${className ?? ""} ${invalido ? "border-destructive" : ""}`} value={txt} onChange={(e) => mudar(e.target.value)} onBlur={() => { if (invalido) setTxt(isoParaBR(valor)); }} />;
}
