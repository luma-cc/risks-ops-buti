import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, RefreshCw, Upload, CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { consultarCotas, importarManualCotas, importarSharePointCotas, prepararSincronizacao } from "@/lib/cotas-serie.functions";
import { csvSerie, diasPeriodo, processarArquivosIsolados, type ResultadoArquivo } from "@/lib/cotas-importacao";
import { downloadBlob } from "@/lib/download";
import { isoParaBr, TAMANHO_MAX_XML } from "@/lib/cotas";
import { SeloCotas } from "./ControlesCotas";
import { importarExtratoCotas, registrarSincronizacaoCotas } from "@/lib/cotas-extrato.functions";
import { arquivoExtrato } from "@/lib/cotas-extrato";
import { importarMrdCotas } from "@/lib/cotas-mrd.functions";
import { arquivoMrd, escolherMrd } from "@/lib/cotas-mrd";

export function AcoesCotas({ data, visao }: { data: string; visao: string }) {
  const qc = useQueryClient(), input = useRef<HTMLInputElement>(null);
  const preparar = useServerFn(prepararSincronizacao), importarSP = useServerFn(importarSharePointCotas), importarManual = useServerFn(importarManualCotas), consultar = useServerFn(consultarCotas);
  const importarExtrato = useServerFn(importarExtratoCotas), registrar = useServerFn(registrarSincronizacaoCotas), importarMrd = useServerFn(importarMrdCotas);
  const [inicio, setInicio] = useState(data), [fim, setFim] = useState(data);
  const [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const [progresso, setProgresso] = useState(0), [etapa, setEtapa] = useState("");
  const [resultados, setResultados] = useState<(ResultadoArquivo & { dia: string })[]>([]);
  const [dias, setDias] = useState<{ data: string; estado: string }[]>([]);
  const finalizar = async () => { setOcupado(false); await qc.invalidateQueries({ queryKey: ["cotas"] }); };
  async function sincronizar(de: string, ate: string) {
    let datas: string[];
    try { datas = diasPeriodo(de, ate, 31); } catch (e) { setMsg(e instanceof Error ? e.message : "Período inválido."); return; }
    setOcupado(true); setMsg(null); setResultados([]); setDias([]); setProgresso(0);
    try {
      for (const [i, dia] of datas.entries()) {
        setEtapa(`Sincronizando ${isoParaBr(dia)} (${i + 1}/${datas.length})`);
        const feitos: ResultadoArquivo[] = [];
        try {
          const r = await preparar({ data: { data: dia } });
          setDias((v) => [...v, { data: dia, estado: r.estado }]);
          if (r.estado === "ok") {
            const mrd = escolherMrd(r.itens);
            if (!mrd) setDias((v) => [...v, { data: `${dia}/mrd`, estado: "mrd.xlsx ausente nesta pasta" }]);
            await processarArquivosIsolados(r.itens, async (item) => {
              const nome = item.nome;
              setEtapa(`${isoParaBr(dia)} · ${nome}`);
              if (item.arquivo && arquivoMrd(nome)) {
                if (item.nome !== mrd?.nome) { setDias((v) => [...v, { data: `${dia}/${nome}`, estado: "mrd ignorado: existe um mais recente na pasta" }]); return { arquivo: nome, resultado: "Importado" as const }; }
                try {
                  const m = await importarMrd({ data: { data: dia, arquivo: nome } });
                  const g = m.gravado;
                  setDias((v) => [...v, { data: `${dia}/${nome}`, estado: `mrd: ${g["indices"] ?? 0} índices · ${g["revisoes"] ?? 0} revisões · ${g["cotas"] ?? 0} cotas ref. · ${g["selic"] ?? 0} selic · ${m.naoMapeados} não mapeados${m.avisos.length ? ` · ${m.avisos.join(" ")}` : ""}${m.erros.length ? ` · ${m.erros.join(" ")}` : ""}` }]);
                  if (m.erros.length) setMsg(`mrd.xlsx: ${m.erros.join(" ")}`);
                } catch (e) { setMsg(`mrd.xlsx: ${e instanceof Error ? e.message : "Falha ao ler. Tente novamente."}`); feitos.push({ arquivo: nome, resultado: "Rejeitado", motivo: "Falha na leitura do mrd; tente novamente." }); }
                return { arquivo: nome, resultado: "Importado" as const };
              }
              if (item.arquivo && arquivoExtrato(nome)) {
                try { const ex = await importarExtrato({ data: { data: dia, arquivo: nome } }); setDias((v) => [...v, { data: `${dia}/${nome}`, estado: `${ex.linhas} linhas de extrato · ${ex.novos} blocos novos` }]); }
                catch (e) { setMsg(`Extrato ${nome}: ${e instanceof Error ? e.message : "Falha ao importar. Tente novamente."}`); feitos.push({ arquivo: nome, resultado: "Rejeitado", motivo: "Falha na leitura do extrato; tente novamente." }); }
                return { arquivo: nome, resultado: "Importado" as const };
              }
              let resultado: ResultadoArquivo;
              if (!item.arquivo || !/^[A-Za-z0-9_-]+\.xml$/i.test(nome)) resultado = { arquivo: nome, resultado: "Rejeitado", motivo: item.arquivo ? "Formato de arquivo não utilizado pelo módulo Cotas." : "Pasta; não é um arquivo de carteira." };
              else try { resultado = { ...await importarSP({ data: { data: dia, codigo: nome.slice(0,-4) } }), arquivo: nome }; }
              catch { resultado = { arquivo: nome, resultado: "Rejeitado", motivo: "Falha de rede. Tente novamente este arquivo." }; }
              if (resultado.resultado === "Igual") resultado.motivo = "Conteúdo idêntico já importado.";
              feitos.push(resultado);
              setResultados((v) => [...v, { ...resultado, dia }]); return resultado;
            }, (a) => a.nome);
          }
          await registrar({ data: { data: dia, estado: r.estado, resultados: feitos } });
        } catch (e) {
          const estado = e instanceof Error ? e.message : "Falha ao consultar o SharePoint. Confira o Diagnóstico e tente novamente.";
          setDias((v) => [...v, { data: dia, estado }]);
          try { await registrar({ data: { data: dia, estado, resultados: feitos } }); } catch { setMsg("Não foi possível guardar o horário desta sincronização. Tente novamente."); }
        }
        setProgresso(((i + 1) / datas.length) * 100);
        await qc.invalidateQueries({ queryKey: ["cotas", "serie"] });
      }
      setEtapa("Sincronização concluída.");
    } finally { await finalizar(); }
  }
  async function enviar(files: FileList | null) {
    if (!files?.length) return;
    setOcupado(true); setMsg(null); setResultados([]); setDias([]); setProgresso(0);
    const arquivos = Array.from(files);
    try {
      for (const [i, file] of arquivos.entries()) {
        setEtapa(`Enviando ${file.name} (${i + 1}/${arquivos.length})`);
        let r: ResultadoArquivo;
        try {
          if (file.size > TAMANHO_MAX_XML) throw new Error("grande");
          const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => { const s = reader.result; if (typeof s !== "string") reject(new Error("Arquivo inválido.")); else resolve(s.slice(s.indexOf(",") + 1)); }; reader.onerror = () => reject(new Error("Falha ao ler o arquivo.")); reader.readAsDataURL(file); });
          r = await importarManual({ data: { data, arquivo: file.name, base64 } });
        } catch (e) { r = { arquivo: file.name, resultado: "Rejeitado", motivo: e instanceof Error && e.message === "grande" ? "Arquivo acima do tamanho máximo de 5 MB." : "Falha ao enviar o arquivo. Tente novamente." }; }
        setResultados((v) => [...v, { ...r, dia: data }]); setProgresso(((i + 1) / arquivos.length) * 100);
      }
      setEtapa("Envio concluído.");
    } finally { if (input.current) input.current.value = ""; await finalizar(); }
  }
  async function exportar() {
    try {
      diasPeriodo(inicio, fim); setOcupado(true); setMsg(null); setEtapa("Gerando CSV...");
      const r = await consultar({ data: { inicio, fim, exportar: true } });
      downloadBlob(new Blob([csvSerie(r.fundos, r.versoes, inicio, fim, visao, r.feriados)], { type: "text/csv;charset=utf-8" }), `Cotas_${visao.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "_")}_${inicio}_${fim}.csv`);
      setEtapa("CSV exportado.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Não foi possível exportar. Tente novamente."); }
    finally { setOcupado(false); }
  }
  return <section className="mb-6 space-y-4 border-y py-4">
    <div className="flex flex-wrap gap-2"><Button disabled={ocupado} onClick={() => void sincronizar(data, data)}><RefreshCw className="mr-2 h-4 w-4" />Sincronizar com o SharePoint</Button><Button variant="outline" disabled={ocupado} onClick={() => input.current?.click()}><Upload className="mr-2 h-4 w-4" />Enviar XMLs</Button><input ref={input} type="file" accept=".xml" multiple className="hidden" aria-label="Enviar XMLs" onChange={(e) => void enviar(e.target.files)} /></div>
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1"><Label htmlFor="cotas-inicio" className="text-xs text-muted-foreground">Data inicial</Label><Input id="cotas-inicio" type="date" value={inicio} disabled={ocupado} onChange={(e) => setInicio(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor="cotas-fim" className="text-xs text-muted-foreground">Data final</Label><Input id="cotas-fim" type="date" value={fim} disabled={ocupado} onChange={(e) => setFim(e.target.value)} /></div>
      <Button variant="outline" disabled={ocupado} onClick={() => void sincronizar(inicio, fim)}><CalendarRange className="mr-2 h-4 w-4" />Sincronizar período</Button>
      <Button variant="outline" disabled={ocupado} onClick={() => void exportar()}><Download className="mr-2 h-4 w-4" />Exportar série (CSV)</Button>
    </div>
    {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
    {etapa && <div role="status" className="space-y-2 text-sm text-muted-foreground"><p>{etapa}</p>{ocupado && <Progress aria-label="Progresso da importação" value={progresso} className="h-2" />}</div>}
    {dias.length > 0 && <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">{dias.map((d) => <span key={d.data}>{isoParaBr(d.data.slice(0,10))} · {d.estado}</span>)}</div>}
    {resultados.length > 0 && <div className="max-h-80 overflow-auto rounded-md border"><table className="w-full text-sm"><thead className="sticky top-0 bg-muted text-left"><tr>{["Data", "Arquivo", "Resultado", "Detalhe"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead><tbody>{resultados.map((r, i) => <tr key={`${r.dia}/${r.arquivo}/${i}`} className="border-t"><td className="whitespace-nowrap px-3 py-2">{isoParaBr(r.dia)}</td><td className="px-3 py-2">{r.arquivo}</td><td className="px-3 py-2"><SeloCotas status={r.resultado} /></td><td className="px-3 py-2 text-muted-foreground">{r.motivo ?? (r.versao ? `Versão ${r.versao}` : "—")}</td></tr>)}</tbody></table></div>}
  </section>;
}
