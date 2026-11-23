import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileArchive, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { ManifestFundo } from "@/lib/laminas";
import { downloadBlob } from "@/lib/download";

export function BotaoPdf({ fundo, comp }: { fundo: ManifestFundo; comp: string }) {
  const qc = useQueryClient();
  const [estado, setEstado] = useState<"" | "gerando" | "erro">("");
  const baixar = async () => {
    setEstado("gerando");
    try {
      const { pdfDoFundo } = await import("@/lib/pdf/exportar");
      const { arquivo, blob } = await pdfDoFundo(qc, fundo, comp);
      downloadBlob(blob, arquivo);
      setEstado("");
    } catch (e) { console.error(e); setEstado("erro"); }
  };
  return (
    <div className="flex items-center justify-end gap-2">
      {estado === "erro" && <span className="text-xs text-destructive">Não foi possível gerar o PDF.</span>}
      <Button variant="outline" size="sm" onClick={baixar} disabled={estado === "gerando"}>
        <Download /> {estado === "gerando" ? "Gerando…" : "Baixar PDF"}
      </Button>
    </div>
  );
}

export function BotaoZip({ fundos, pulados, visao, comp, nomes }: { fundos: ManifestFundo[]; pulados: string[]; visao: string; comp: string; nomes: Record<string, string> }) {
  const qc = useQueryClient();
  const [prog, setProg] = useState<{ f: number; t: number } | null>(null);
  const [msg, setMsg] = useState<string[]>([]);
  const cancelar = useRef(false);
  const baixar = async () => {
    cancelar.current = false;
    setMsg([]); setProg({ f: 0, t: fundos.length });
    const linhas: string[] = [];
    try {
      const { gerarZipGrupo } = await import("@/lib/pdf/exportar");
      const { blob, arquivo, resultado } = await gerarZipGrupo(qc, fundos, visao, comp, (f) => nomes[f.slug] ?? f.slug, (f, t) => setProg({ f, t }), () => cancelar.current);
      if (cancelar.current) linhas.push("Geração cancelada.");
      else if (resultado.ok.length) downloadBlob(blob, arquivo);
      if (resultado.falhas.length) linhas.push(`Falharam: ${resultado.falhas.map((x) => x.nome).join(", ")}`);
    } catch (e) { console.error(e); linhas.push("Não foi possível gerar o ZIP."); }
    if (pulados.length) linhas.push(`Sem lâmina neste mês (pulados): ${pulados.join(", ")}`);
    setMsg(linhas);
    setProg(null);
  };
  return (
    <div className="flex min-w-[200px] flex-col items-end gap-1">
      {prog ? (
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">Gerando {Math.min(prog.f + 1, prog.t)} de {prog.t}…</span>
          <Button variant="outline" size="sm" className="h-9" onClick={() => { cancelar.current = true; }}><X /> Cancelar</Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="h-9" onClick={baixar} disabled={!fundos.length}>
          <FileArchive /> Baixar todas (ZIP)
        </Button>
      )}
      {prog && <Progress value={(prog.f / prog.t) * 100} className="h-1.5 w-full" />}
      {msg.map((m) => <p key={m} className="max-w-xs text-right text-xs text-muted-foreground">{m}</p>)}
    </div>
  );
}
