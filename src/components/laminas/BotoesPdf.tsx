import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileArchive } from "lucide-react";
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

export function BotaoZip({ fundos, grupo, comp, nomes }: { fundos: ManifestFundo[]; grupo: string; comp: string; nomes: Record<string, string> }) {
  const qc = useQueryClient();
  const [prog, setProg] = useState<{ f: number; t: number } | null>(null);
  const [msg, setMsg] = useState("");
  const baixar = async () => {
    setMsg(""); setProg({ f: 0, t: fundos.length });
    try {
      const { gerarZipGrupo } = await import("@/lib/pdf/exportar");
      const { blob, arquivo, resultado } = await gerarZipGrupo(qc, fundos, grupo, comp, (f) => nomes[f.slug] ?? f.slug, (f, t) => setProg({ f, t }));
      if (resultado.ok.length) downloadBlob(blob, arquivo);
      if (resultado.falhas.length) setMsg(`${resultado.ok.length} de ${fundos.length} geradas — falhou: ${resultado.falhas.map((x) => x.nome).join(", ")}`);
    } catch (e) { console.error(e); setMsg("Não foi possível gerar o ZIP."); }
    setProg(null);
  };
  return (
    <div className="flex min-w-[200px] flex-col gap-1">
      <Button variant="outline" size="sm" className="h-9" onClick={baixar} disabled={!!prog || !fundos.length}>
        <FileArchive /> {prog ? "Gerando…" : "Baixar todas (ZIP)"}
      </Button>
      {prog && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Progress value={(prog.f / prog.t) * 100} className="h-1.5 flex-1" /> <span className="tabular-nums">{prog.f} de {prog.t}</span>
        </div>
      )}
      {msg && <p className="max-w-xs text-xs text-destructive">{msg}</p>}
    </div>
  );
}
