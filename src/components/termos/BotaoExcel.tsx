import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TabelaExcel } from "@/lib/termos";

export function BotaoExcel({ montar, arquivo }: { montar: () => TabelaExcel; arquivo: string }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const clicar = async () => {
    setGerando(true); setErro("");
    try {
      const { baixarExcelTermos } = await import("@/lib/termos-excel-download");
      await baixarExcelTermos(montar(), arquivo);
    } catch { setErro("Não foi possível gerar o Excel. Tente novamente."); }
    finally { setGerando(false); }
  };
  return (
    <div className="flex items-center gap-2">
      {erro && <span role="alert" className="text-xs text-destructive">{erro}</span>}
      <Button size="sm" variant="outline" onClick={clicar} disabled={gerando}>
        {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{gerando ? "Gerando..." : "Exportar Excel"}
      </Button>
    </div>
  );
}
