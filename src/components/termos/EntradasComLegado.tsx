import { useMemo } from "react";
import type { Entradas } from "@/lib/termos";
import { marcaLegado } from "@/lib/termos-legado";
import { useEhAdmin } from "./EventosComSnapshots";
import { useDadosAdm } from "./dadosAdm";
import { SecaoEntradas } from "./SecaoEntradas";

function ComMarcas(p: { en: Entradas; dataRef: string; fundos: string[] }) {
  const d = useDadosAdm();
  const marcas = useMemo(() => {
    if (!d.pronto) return undefined;
    const noSnap = new Set(d.snapshots.flatMap((s) => s.linhas.map((l) => l.contrato)));
    const contratos = new Map(d.entradas.map((e) => [e.id, e.contratos]));
    return new Map((p.en.entradas ?? []).map((e) => [e.id, marcaLegado(e.data_operacao, d.corte, (contratos.get(e.id) ?? []).some((c) => noSnap.has(c)))]));
  }, [d.pronto, d.snapshots, d.entradas, d.corte, p.en]);
  return <SecaoEntradas {...p} marcas={marcas} />;
}
/** Legacy tags need private snapshots, so they appear only for a verified admin session. */
export function EntradasComLegado(p: { en: Entradas; dataRef: string; fundos: string[] }) {
  return useEhAdmin() ? <ComMarcas {...p} /> : <SecaoEntradas {...p} />;
}
