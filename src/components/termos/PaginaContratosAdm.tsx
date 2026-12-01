import { useMemo, useState } from "react";
import { aceiteDe } from "@/lib/termos-legado";
import { AceiteLegado, EditorCorte } from "./Legado";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtBRL, fmtData, fmtQtd } from "@/lib/termos";
import { compararComTermos, dataDoNome, datasFaltantes, derivarEventos, lerCsvSnapshot, resumoSnapshot, vencimentosAnteriores, type FormatoData, vigentes, INICIO_SNAPSHOTS, type LinhaSnapshot } from "@/lib/termos-adm";
import { CHAVE_ADM, hojeISO, sha256, useDadosAdm } from "./dadosAdm";
import { CabecalhoTermos, Selo, Th } from "./Cabecalho";
import { CampoData } from "./CampoData";

interface Previa { arquivo: string; hash: string; data: string; linhas: LinhaSnapshot[]; erros: string[]; formatos: FormatoData[]; duplicado: boolean; versaoNova: boolean }

export function PaginaContratosAdm() {
  const qc = useQueryClient();
  const d = useDadosAdm();
  const [previas, setPrevias] = useState<Previa[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const ler = async (fs: FileList) => {
    setMsg(null);
    const out: Previa[] = [];
    for (const f of [...fs]) {
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      const { linhas, erros, formatos } = lerCsvSnapshot(new TextDecoder("utf-8").decode(buf));
      const data = dataDoNome(f.name) ?? "";
      out.push({ arquivo: f.name, hash, data, linhas, erros, formatos, duplicado: d.snapshots.some((s) => s.hash === hash), versaoNova: false });
    }
    setPrevias(out.map((p) => ({ ...p, versaoNova: !p.duplicado && d.snapshots.some((s) => s.data === p.data) })));
  };
  const gravar = async () => {
    const validas = previas.filter((p) => !p.duplicado && p.data && p.linhas.length);
    const novas = validas.filter((p) => p.versaoNova);
    if (novas.length && !window.confirm(`Já existe snapshot para ${novas.map((p) => fmtData(p.data)).join(", ")}. Gravar como nova versão? A anterior fica guardada.`)) return;
    setGravando(true);
    try {
      for (const p of validas) {
        const { error } = await supabase.from("termos_snapshots").insert({ data: p.data, hash: p.hash, arquivo: p.arquivo, linhas: p.linhas as never });
        if (error && error.code !== "23505") throw error;
      }
      const dup = previas.filter((p) => p.duplicado).length;
      setMsg(`${validas.length} arquivo(s) gravado(s).${dup ? ` ${dup} idêntico(s) a envios anteriores foram ignorados.` : ""}`);
      setPrevias([]);
      await qc.invalidateQueries({ queryKey: [...CHAVE_ADM, "snapshots"] });
    } catch { setMsg("Não foi possível gravar. Nada foi apagado; tente novamente."); }
    finally { setGravando(false); }
  };

  const vig = useMemo(() => vigentes(d.snapshots), [d.snapshots]);
  const versoes = (data: string) => d.snapshots.filter((s) => s.data === data).length;
  const faltam = useMemo(() => datasFaltantes(new Set(vig.map((s) => s.data)), hojeISO(), d.feriados), [vig, d.feriados]);
  const der = useMemo(() => d.processamento ?? derivarEventos(d.snapshots, d.feriados), [d.processamento, d.snapshots, d.feriados]);
  const comp = useMemo(() => compararComTermos(der.eventos, d.eventos), [der.eventos, d.eventos]);

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <CabecalhoTermos titulo="Contratos a termo (administrador)" sub="Snapshot diário, eventos e renumerações por número de contrato. Originais e versões substituídas preservados." />
      {d.pronto && <EditorCorte corte={d.corte} por={d.corteInfo?.atualizado_por} em={d.corteInfo?.atualizado_em} />}
      <section className="space-y-3 rounded-md border p-4">
        <Label htmlFor="snap-arquivos">Enviar snapshot(s) (.csv, Contratos_a_Termo_AAAA-MM-DD.csv)</Label>
        <Input id="snap-arquivos" type="file" accept=".csv" multiple onChange={(e) => { if (e.target.files?.length) void ler(e.target.files); e.target.value = ""; }} />
        {previas.length > 0 && (
          <div className="space-y-2">
            <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Arquivo", "Data do snapshot", "Linhas", "Contratos", "Formato do vencimento", "Venc. anterior ao snapshot", "Situação"]} />
              <tbody>{previas.map((p, i) => { const r = resumoSnapshot(p.linhas); return (
                <tr key={p.hash} className="border-t align-top">
                  <td className="px-3 py-2">{p.arquivo}</td>
                  <td className="px-3 py-2">{dataDoNome(p.arquivo) ? fmtData(p.data) : <CampoData rotulo={`Data do snapshot ${p.arquivo}`} className="h-8 w-32" valor={p.data} alterar={(v) => setPrevias((ps) => ps.map((x, j) => j === i ? { ...x, data: v, versaoNova: !x.duplicado && d.snapshots.some((s) => s.data === v) } : x))} />}</td>
                  <td className="px-3 py-2 tabular-nums">{r.linhas}</td><td className="px-3 py-2 tabular-nums">{r.contratos}</td>
                  <td className="px-3 py-2">{p.formatos.join(" e ") || "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{(() => { const n = vencimentosAnteriores(p.linhas, p.data).length; return n ? <Selo alerta t={`${n} (vão para Datas suspeitas)`} /> : 0; })()}</td>
                  <td className="px-3 py-2">{p.duplicado ? <Selo t="Idêntico a envio anterior (ignorado)" /> : !p.data ? <Selo alerta t="Informe a data" /> : p.erros.length ? <span className="text-destructive">{p.erros.slice(0, 3).join(" ")}{p.erros.length > 3 ? ` (+${p.erros.length - 3})` : ""}</span> : p.versaoNova ? <Selo alerta t="Nova versão para a data" /> : <Selo t="Novo" />}</td>
                </tr>); })}</tbody></table></div>
            <div className="flex gap-2"><Button disabled={gravando || !previas.some((p) => !p.duplicado && p.data && p.linhas.length)} onClick={() => void gravar()}>{gravando ? "Gravando…" : "Gravar"}</Button><Button variant="outline" onClick={() => setPrevias([])}>Cancelar</Button></div>
          </div>
        )}
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </section>

      {!d.pronto ? <p className="text-sm text-muted-foreground">{d.erro ? "Não foi possível carregar os dados." : "Carregando…"}</p> : (<>
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-md border p-4"><h2 className="mb-2 font-semibold">Datas carregadas ({vig.length})</h2>
            <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">{[...vig].reverse().map((s) => <li key={s.data}>{fmtData(s.data)} · {resumoSnapshot(s.linhas).contratos} contratos{versoes(s.data) > 1 ? ` · versão ${versoes(s.data)} (vale a mais recente)` : ""}</li>)}{!vig.length && <li className="text-muted-foreground">Nenhum snapshot ainda.</li>}</ul></div>
          <div className="rounded-md border p-4"><h2 className="mb-2 font-semibold">Dias úteis faltantes desde {fmtData(INICIO_SNAPSHOTS)} ({faltam.length})</h2>
            <p className="max-h-60 overflow-y-auto text-sm">{faltam.map(fmtData).join(", ") || "Nenhum."}</p></div>
        </section>
        <section className="space-y-2"><h2 className="font-semibold">Eventos por número de contrato ({der.eventos.length})</h2>
          <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Data do evento", "Snapshot anterior", "Snapshot do evento", "Tipo", "Contrato", "Ativo", "Dt Vencimento", "Qtd antecipada / vencida", "Antes → depois", "Valor", "Termos"]} />
            <tbody>{comp.map((c) => (<tr key={`${c.novo.contrato}|${c.novo.data}`} className="border-t align-top">
              <td className="px-3 py-2">{fmtData(c.novo.data)}{c.novo.lacuna && <span title={`Comparado com ${fmtData(c.novo.data_anterior)} (faltam dias úteis no meio)`}> *</span>}</td>
              <td className="px-3 py-2">{fmtData(c.novo.data_anterior)}</td><td className="px-3 py-2">{fmtData(c.novo.data_snapshot)}</td>
              <td className="px-3 py-2">{c.novo.tipo} {c.novo.inconsistente && <Selo alerta t="Evento inconsistente" />}</td>
              <td className="px-3 py-2" title={`Contrato original: ${c.novo.origens?.map((o) => o.contrato).join(", ") ?? c.novo.contrato}`}>{c.novo.contrato}</td><td className="px-3 py-2">{c.novo.ativo}</td><td className="px-3 py-2">{fmtData(c.novo.vencimento)}</td>
              <td className="px-3 py-2 tabular-nums">{fmtQtd(c.novo.qtd)}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(c.novo.qtd_anterior)} → {fmtQtd(c.novo.qtd_atual)}</td><td className="px-3 py-2 tabular-nums">{fmtBRL(c.novo.valor)}</td>
              <td className="px-3 py-2"><Selo alerta={c.situacao === "Diferente do Termos"} t={c.situacao} />{c.detalhe && <span className="ml-1 text-xs text-muted-foreground">{c.detalhe}</span>}</td>
            </tr>))}{!comp.length && <tr><td colSpan={11} className="px-3 py-6 text-center text-muted-foreground">São necessários ao menos dois snapshots.</td></tr>}</tbody></table></div>
          <p className="text-xs text-muted-foreground">* comparado com o último snapshot carregado antes, porque falta o dia útil anterior.</p>
        </section>
        <section className="space-y-2"><h2 className="font-semibold">Trocas de ticker ({der.trocas.filter((t) => !aceiteDe(d.aceites, "trocas", `${t.data}|${t.contrato}`)).length} pendentes de {der.trocas.length})</h2>
          <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={["Data", "Contratos antigos", "Contratos novos", "Vencimento", "Tipo", "Legado"]} /><tbody>{der.trocas.map((t, i) => <tr key={`${t.data}|${t.contrato}|${i}`} className="border-t align-top"><td className="px-3 py-2">{fmtData(t.data)}</td><td className="px-3 py-2">{t.antigos?.map((l) => `${l.contrato} · ${l.ativo} · ${fmtQtd(l.qtd)} · ${fmtBRL(l.valor)}`).join("; ") ?? `${t.contrato} · ${t.de}`}</td><td className="px-3 py-2">{t.novos?.map((l) => `${l.contrato} · ${l.ativo} · ${fmtQtd(l.qtd)} · ${fmtBRL(l.valor)}`).join("; ") ?? `${t.contrato} · ${t.para}`}</td><td className="px-3 py-2">{fmtData(t.antigos?.[0]?.vencimento)}</td><td className="px-3 py-2">Troca de ticker (renumeração)</td><td className="px-3 py-2"><AceiteLegado lista="trocas" chave={`${t.data}|${t.contrato}`} aceite={aceiteDe(d.aceites, "trocas", `${t.data}|${t.contrato}`)} /></td></tr>)}{!der.trocas.length && <tr><td colSpan={6} className="p-4 text-muted-foreground">Nenhuma.</td></tr>}</tbody></table></div></section>
      </>)}
    </div>
  );
}
