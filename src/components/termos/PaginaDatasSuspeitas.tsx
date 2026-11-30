import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fmtData } from "@/lib/termos";
import { auditarDatas, type DataSuspeita } from "@/lib/termos-adm";
import { CHAVE_ADM, useDadosAdm } from "./dadosAdm";
import { CabecalhoTermos, Selo, Th } from "./Cabecalho";

const ORIGEM = { entrada: "Entrada", contrato: "Contrato", evento: "Evento", snapshot: "Snapshot do administrador" } as const;

export function PaginaDatasSuspeitas() {
  const qc = useQueryClient();
  const d = useDadosAdm();
  const [msg, setMsg] = useState<string | null>(null);
  const lista = useMemo(() => !d.pronto || !d.emAberto ? [] : auditarDatas({ entradas: d.entradas, contratos: d.emAberto.contratos, eventos: d.eventos, dataRef: d.emAberto.data_ref, feriados: d.feriados, correcoes: d.correcoes, snapshots: d.snapshots }), [d.pronto, d.entradas, d.emAberto, d.eventos, d.feriados, d.correcoes, d.snapshots]);

  const corrigir = async (s: DataSuspeita) => {
    if (!s.sugestao || !window.confirm(`Trocar dia e mês do vencimento de ${fmtData(s.vencimento)} para ${fmtData(s.sugestao)}? O valor original fica guardado.`)) return;
    const { error } = await supabase.from("termos_correcoes_data").insert({ origem: s.origem, chave: s.chave, campo: s.campo, valor_original: s.vencimento, valor_corrigido: s.sugestao });
    setMsg(error ? "Não foi possível gravar a correção." : `Correção registrada: ${fmtData(s.vencimento)} → ${fmtData(s.sugestao)}.`);
    await qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "correcoes"] });
  };

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <CabecalhoTermos titulo="Datas suspeitas" sub="Entradas, contratos e eventos com vencimento anterior à operação ou ao evento, ou com prazo incoerente, e linhas do snapshot com vencimento anterior à data do snapshot. Nada é corrigido sem confirmação." />
      {msg && <p role="status" className="text-sm">{msg}</p>}
      {!d.pronto ? <p className="text-sm text-muted-foreground">{d.erro ? "Não foi possível carregar os dados." : "Carregando…"}</p> : (
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Origem", "Item", "Data de referência", "Vencimento", "Motivo", "Ação"]} />
          <tbody>{lista.map((s) => (
            <tr key={`${s.origem}|${s.chave}`} className="border-t align-top">
              <td className="px-3 py-2">{ORIGEM[s.origem]}</td><td className="px-3 py-2">{s.descricao}<div className="text-xs text-muted-foreground">{s.chave}</div></td>
              <td className="px-3 py-2">{fmtData(s.referencia)}</td><td className="px-3 py-2">{fmtData(s.vencimento)}</td><td className="px-3 py-2">{s.motivo}</td>
              <td className="px-3 py-2">{s.corrigida ? <Selo t={`Corrigido para ${fmtData(s.corrigida.valor_corrigido)} (original ${fmtData(s.corrigida.valor_original)}) por ${s.corrigida.corrigido_por}`} />
                : s.sugestao ? <Button size="sm" variant="outline" onClick={() => void corrigir(s)}>Corrigir trocando dia e mês ({fmtData(s.sugestao)})</Button> : <span className="text-xs text-muted-foreground">Troca impossível (dia &gt; 12)</span>}</td>
            </tr>))}
            {!lista.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Nenhuma data suspeita.</td></tr>}</tbody></table></div>
      )}
    </div>
  );
}
