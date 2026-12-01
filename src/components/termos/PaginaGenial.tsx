import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampoData } from "./CampoData";
import { ROTA_TERMOS_ENTRADAS } from "@/config/rotas";
import { fmtBRL, fmtData, termosQuery } from "@/lib/termos";
import { OBSERVACOES, periodoPadrao, validar, type Divergencia, type EntradaApp, type EventoApp, type LinhaGenial, type Selic, type TipoDiv } from "@/lib/genial";
import { eventosVigentes } from "@/lib/termos-eventos";
import { useDadosAdm } from "./dadosAdm";
import { aceiteDe, chaveDivergencia, chaveSaldo, filtrarAceite, marcaLegado, type FiltroAceite } from "@/lib/termos-legado";
import { AceiteLegado, SeletorAceite, SeloLegado } from "./Legado";

interface Upload { id: string; arquivo: string; hash: string; data_devolucao: string; enviado_em: string; enviado_por: string; linhas: LinhaGenial[]; selic: Selic }

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function csv(divs: Divergencia[]) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const linhas = [["Tipo", "Data", "Papel", "Linha Genial", "Contratos", "Detalhe"], ...divs.map((d) => [d.tipo, d.data, d.papel, d.linha ? String(d.linha) : "", (d.contratos ?? []).join(" "), d.detalhe])];
  const blob = new Blob(["\ufeff" + linhas.map((l) => l.map(esc).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Genial_divergencias.csv"; a.click(); URL.revokeObjectURL(a.href);
}

function Cartao({ rotulo, valor, alerta }: { rotulo: string; valor: string | number; alerta?: boolean }) {
  return <div className={`rounded-md border p-3 ${alerta ? "border-amber-400 bg-amber-50" : "bg-card"}`}><p className="text-xs text-muted-foreground">{rotulo}</p><p className="font-display text-xl font-semibold tabular-nums">{valor}</p></div>;
}

export function PaginaGenial() {
  const qc = useQueryClient();
  const dadosAdm = useDadosAdm();
  const uploads = useQuery({
    queryKey: ["termos-genial", "uploads"],
    queryFn: async () => { const { data, error } = await supabase.from("termos_genial_uploads").select("id,arquivo,hash,data_devolucao,enviado_em,enviado_por,linhas,selic").order("data_devolucao", { ascending: false }).order("enviado_em", { ascending: false }); if (error) throw error; return data as unknown as Upload[]; },
  });
  const feriados = useQuery({ queryKey: ["termos-genial", "feriados"], queryFn: async () => { const { data, error } = await supabase.from("feriados").select("data"); if (error) throw error; return new Set(data.map((d) => d.data)); } });
  const [emAberto, entradas, eventos] = useQueries({ queries: [termosQuery("em_aberto.json"), termosQuery("entradas.json"), termosQuery("eventos.json")] });
  const [sel, setSel] = useState<string | null>(null);
  const [ini, setIni] = useState(() => periodoPadrao(new Date().toISOString().slice(0, 10)));
  const [fim, setFim] = useState<string>("");
  const [tipo, setTipo] = useState<"" | TipoDiv>("");
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [situacao, setSituacao] = useState<FiltroAceite>("pendentes");

  const lista = uploads.data ?? [];
  const atual = lista.find((u) => u.id === sel) ?? lista[0];
  const anterior = atual ? lista.find((u) => u.data_devolucao < atual.data_devolucao) : undefined;
  const fimEf = fim || atual?.data_devolucao || "";

  const v = useMemo(() => {
    if (!atual || !feriados.data || !entradas?.data || !eventos?.data || !emAberto?.data || !dadosAdm.processamento) return null;
    const ent = (entradas.data as { entradas: EntradaApp[] }).entradas;
    const p = dadosAdm.processamento;
    const ev: EventoApp[] = [...eventosVigentes(dadosAdm.eventos, p.eventos, p.primeiraData, p.trocas).map((e) => ({ ...e, qtd_anterior: null, qtd_atual: null })), ...p.eventos];
    const ab = new Set((emAberto.data as { contratos: { contrato: string }[] }).contratos.map((c) => c.contrato));
    return validar({ linhas: atual.linhas, selic: atual.selic, anterior: anterior?.linhas ?? null, entradas: ent, eventos: ev, contratosAbertos: ab, feriados: feriados.data, ini, fim: fimEf, dataDevolucao: atual.data_devolucao });
  }, [atual, anterior, feriados.data, entradas?.data, eventos?.data, emAberto?.data, ini, fimEf, dadosAdm.processamento, dadosAdm.eventos]);

  const enviar = async (f: File) => {
    setEnviando(true); setMsg(null);
    try {
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      if (lista.some((u) => u.hash === hash)) { setMsg("Este arquivo já foi enviado antes; nada foi duplicado."); return; }
      const X = await import("xlsx");
      const wb = X.read(buf, { type: "array" });
      const aba = (n: string) => { const s = wb.Sheets[n]; if (!s) throw new Error(`A planilha não tem a aba "${n}".`); return X.utils.sheet_to_json<unknown[]>(s, { header: 1, raw: true, defval: "" }); };
      const { lerCarteira, lerSelic } = await import("@/lib/genial");
      const linhas = lerCarteira(aba("carteira")), selic = lerSelic(aba("selic"));
      if (!linhas.length) throw new Error("Nenhuma linha de operação encontrada na aba carteira.");
      const salvo = (wb.Props?.ModifiedDate as Date | string | undefined) ?? null;
      const salvoISO = salvo ? new Date(salvo).toISOString() : null;
      const ext = f.name.toLowerCase().endsWith(".xlsx") ? "xlsx" : "xls";
      const caminho = `${hash}.${ext}`;
      const up = await supabase.storage.from("termos-genial").upload(caminho, f, { upsert: false });
      if (up.error && !/exists|Duplicate/i.test(up.error.message)) throw new Error("Não foi possível guardar o arquivo.");
      const { error } = await supabase.from("termos_genial_uploads").insert({ hash, arquivo: f.name, caminho, data_devolucao: (salvoISO ?? new Date().toISOString()).slice(0, 10), salvo_em: salvoISO, linhas: linhas as never, selic: selic as never });
      if (error) throw new Error(error.code === "23505" ? "Este arquivo já foi enviado antes; nada foi duplicado." : "Não foi possível registrar o envio.");
      setMsg(`Arquivo lido: ${linhas.length} linhas. Devolução de ${salvoISO ? fmtData(salvoISO.slice(0, 10)) : "hoje (sem data de salvamento no arquivo)"}.`);
      setSel(null); setFim("");
      await qc.invalidateQueries({ queryKey: ["termos-genial", "uploads"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falha ao ler o arquivo."); }
    finally { setEnviando(false); }
  };

  const noSnap = useMemo(() => new Set(dadosAdm.snapshots.flatMap((s) => s.linhas.map((l) => l.contrato))), [dadosAdm.snapshots]);
  const marca = (d: Divergencia) => marcaLegado(d.data, dadosAdm.corte, d.data <= dadosAdm.corte && (d.contratos ?? []).some((c) => noSnap.has(c)));
  const aceiteD = (d: Divergencia) => aceiteDe(dadosAdm.aceites, "genial", chaveDivergencia(d), d.data);
  const fora = (d: Divergencia) => !!aceiteD(d) || marca(d) === "pre-app";
  const pendentes = (v?.divergencias ?? []).filter((d) => !fora(d));
  const divs = filtrarAceite(v?.divergencias ?? [], situacao, fora).filter((d) => !tipo || d.tipo === tipo);
  const aceitosN = (v?.divergencias ?? []).filter(fora).length;
  const conta = (ts: TipoDiv[]) => pendentes.filter((d) => ts.includes(d.tipo)).length;
  const aceiteSaldo = atual ? aceiteDe(dadosAdm.aceites, "genial", chaveSaldo(atual.id)) : null;
  const tipos = [...new Set((v?.divergencias ?? []).map((d) => d.tipo))];
  const n = (e: string) => v?.casamentos.filter((c) => c.estado === e).length ?? 0;

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <header className="border-b pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Termos</p>
        <h1 className="font-display text-2xl font-bold text-primary">Genial — conferência da devolução</h1>
        <p className="mt-1 text-sm text-muted-foreground">Valida a planilha devolvida pela Genial contra os dados do Termos. Não calcula o que é devido.</p>
      </header>

      <section className="grid gap-4 rounded-md border p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <Label htmlFor="genial-arquivo">Enviar planilha (.xls ou .xlsx)</Label>
          <Input id="genial-arquivo" type="file" accept=".xls,.xlsx" disabled={enviando} onChange={(e) => { const f = e.target.files?.[0]; if (f) void enviar(f); e.target.value = ""; }} />
          {enviando && <p className="text-sm text-muted-foreground">Lendo e guardando…</p>}
          {msg && <p role="status" className="text-sm">{msg}</p>}
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="genial-upload">Devolução conferida</Label>
          <select id="genial-upload" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={atual?.id ?? ""} onChange={(e) => { setSel(e.target.value); setFim(""); }}>
            {lista.map((u) => <option key={u.id} value={u.id}>{fmtData(u.data_devolucao)} · {u.arquivo} · {u.enviado_por} em {new Date(u.enviado_em).toLocaleString("pt-BR")}</option>)}
          </select>
          {!lista.length && !uploads.isPending && <p className="text-sm text-muted-foreground">Nenhuma planilha enviada ainda.</p>}
          {uploads.isError && <p className="text-sm text-destructive">Não foi possível carregar o histórico de envios.</p>}
        </div>
      </section>

      {atual && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div><Label htmlFor="genial-ini" className="text-xs text-muted-foreground">De</Label><CampoData id="genial-ini" valor={ini} alterar={setIni} /></div>
            <div><Label htmlFor="genial-fim" className="text-xs text-muted-foreground">Até</Label><CampoData id="genial-fim" valor={fimEf} alterar={setFim} /></div>
            <div><Label htmlFor="genial-tipo" className="text-xs text-muted-foreground">Tipo</Label>
              <select id="genial-tipo" className="h-9 rounded-md border bg-background px-2 text-sm" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDiv | "")}>
                <option value="">Todos</option>{tipos.map((t) => <option key={t} value={t}>{t}</option>)}
              </select></div>
            <SeletorAceite valor={situacao} alterar={setSituacao} aceitos={aceitosN} />
            <Button variant="outline" disabled={!divs.length} onClick={() => csv(divs)}>Exportar CSV</Button>
          </div>

          {!v ? <p className="text-sm text-muted-foreground">Carregando dados do Termos…</p> : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <Cartao rotulo="Linhas lidas" valor={v.lidas} />
                <Cartao rotulo="Casadas (no período)" valor={n("Casado")} />
                <Cartao rotulo="Só na Genial" valor={n("Só na Genial")} alerta={n("Só na Genial") > 0} />
                <Cartao rotulo="Só no app" valor={conta(["Só no app"])} alerta={conta(["Só no app"]) > 0} />
                <Cartao rotulo="Aguardando próxima devolução" valor={conta(["Aguardando próxima devolução"])} />
                <Cartao rotulo="Cálculo não confere" valor={conta(["Cálculo da Genial não confere"])} alerta={conta(["Cálculo da Genial não confere"]) > 0} />
                <Cartao rotulo="Eventos sem marcação" valor={conta(["Evento sem marcação"])} alerta={conta(["Evento sem marcação"]) > 0} />
                <Cartao rotulo="Eventos inconsistentes" valor={conta(["Evento inconsistente (quantidade)", "Evento inconsistente (antecipado e depois reapareceu)"])} />
                <Cartao rotulo="Divergências de quantidade" valor={conta(["Divergência de quantidade"])} />
                <Cartao rotulo="Saldo (acumulado corretagem)" valor={fmtBRL(v.saldo.saldo)} />
                <Cartao rotulo="Diferença não explicada" valor={v.saldo.naoExplicada == null ? "—" : fmtBRL(v.saldo.naoExplicada)} alerta={!aceiteSaldo && v.saldo.naoExplicada != null && Math.abs(v.saldo.naoExplicada) > 0.01} />
              </div>
              {atual && v.saldo.naoExplicada != null && Math.abs(v.saldo.naoExplicada) > 0.01 && <div className="text-sm">Diferença não explicada do saldo: <AceiteLegado lista="genial" chave={chaveSaldo(atual.id)} aceite={aceiteSaldo} /></div>}
              <p className="text-sm text-muted-foreground">
                {anterior ? <>Em relação à devolução de {fmtData(anterior.data_devolucao)}: saldo anterior {fmtBRL(v.saldo.anterior)} + novos encerramentos {fmtBRL(v.saldo.novosQ)} − novos pagamentos {fmtBRL(v.saldo.novosS)} = {fmtBRL((v.saldo.anterior ?? 0) + v.saldo.novosQ - v.saldo.novosS)}.{v.saldo.alteradas.length > 0 && <> Linhas já encerradas que mudaram de valor a pagar: {v.saldo.alteradas.map((a) => `linha ${a.linha} ${a.papel} (${fmtBRL(a.antes)} → ${fmtBRL(a.agora)})`).join("; ")}.</>}</> : "Primeira devolução enviada: sem decomposição do saldo."}
              </p>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-primary text-primary-foreground"><tr>{["Tipo", "Data", "Papel", "Linha Genial", "Contratos", "Detalhe", "Situação"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
                  <tbody>
                    {divs.map((d, i) => (
                      <tr key={i} className="border-t align-top">
                        <td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-xs ${OBSERVACOES.includes(d.tipo) ? "bg-muted text-muted-foreground" : "bg-amber-100 text-amber-900"}`}>{d.tipo}</span></td>
                        <td className="whitespace-nowrap px-3 py-2">{fmtData(d.data)}</td>
                        <td className="px-3 py-2">{d.papel}</td>
                        <td className="px-3 py-2 tabular-nums">{d.linha ?? "—"}</td>
                        <td className="px-3 py-2">{d.contratos?.length ? <Link to={ROTA_TERMOS_ENTRADAS} className="text-primary underline-offset-2 hover:underline">{d.contratos.join(", ")}</Link> : "—"}</td>
                        <td className="px-3 py-2">{d.detalhe}</td>
                        <td className="px-3 py-2"><SeloLegado m={marca(d)} />{marca(d) !== "pre-app" && <AceiteLegado lista="genial" chave={chaveDivergencia(d)} aceite={aceiteD(d)} />}</td>
                      </tr>
                    ))}
                    {!divs.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Nenhuma divergência no período.</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
