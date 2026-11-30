import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtBRL, fmtData, fmtQtd, type TabelaExcel, type TipoCol } from "@/lib/termos";
import { auditarDatas, corretorasDisponiveis, derivarEventos, CORRETORA_GENIAL, enviadosDe, htmlEnvio, linkEmail, linhaEnvioTexto, montarEnvio, periodoEnvio, unificarEventos, COLUNAS_ENVIO, type EventoEnvio } from "@/lib/termos-adm";
import { CHAVE_ADM, hojeISO, useDadosAdm } from "./dadosAdm";
import { CabecalhoTermos, Selo, Th } from "./Cabecalho";
import { CampoData } from "./CampoData";

const tabela = (ls: EventoEnvio[]): TabelaExcel => ({
  nome: "Envio Genial",
  colunas: COLUNAS_ENVIO.map((titulo, i) => ({ titulo, tipo: (["texto", "texto", "data", "qtd", "brl", "texto", "data", "data", "preco"] as TipoCol[])[i]! })),
  linhas: ls.map((e) => [e.corretora, e.ativo, e.vencimento, e.qtd, e.valor, e.evento, e.data, e.data_operacao, e.preco]),
});

export function PaginaEnvioGenial() {
  const qc = useQueryClient();
  const d = useDadosAdm();
  const [ini, setIni] = useState(""); const [fim, setFim] = useState("");
  const [tipo, setTipo] = useState<"Normal" | "Correção">("Normal");
  const [corretoras, setCorretoras] = useState<Set<string>>(() => new Set([CORRETORA_GENIAL]));
  const [corrige, setCorrige] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [destTxt, setDestTxt] = useState<string | null>(null);
  const [ultimoManual, setUltimoManual] = useState("");
  const inv = (n: string) => qc.invalidateQueries({ queryKey: [...CHAVE_ADM, n] });

  const padrao = periodoEnvio(d.lotes, hojeISO(), d.config?.ultimo_fim_manual ?? null);
  const iniEf = ini || padrao?.ini || "", fimEf = fim || padrao?.fim || "";
  const operacao = useMemo(() => {
    const m = new Map<string, { data: string; preco: number | null }>();
    for (const c of d.emAberto?.contratos ?? []) if (c.entrada) m.set(c.contrato, { data: c.entrada.data_operacao, preco: c.preco });
    for (const e of d.entradas) for (const c of e.contratos ?? []) m.set(c, { data: e.data_operacao, preco: e.preco_termo });
    return (c: string) => m.get(c) ?? null;
  }, [d.emAberto, d.entradas]);
  const r = useMemo(() => {
    if (!d.pronto || !d.emAberto || !iniEf || !fimEf) return null;
    const snap = derivarEventos(d.snapshots, d.feriados).eventos;
    const u = unificarEventos({ termos: d.eventos, snap, correcoes: d.correcoes, feriados: d.feriados, operacao });
    const susp = new Set(auditarDatas({ entradas: [], contratos: [], eventos: d.eventos, dataRef: d.emAberto.data_ref, feriados: d.feriados, correcoes: d.correcoes }).filter((s) => !s.corrigida).map((s) => s.chave));
    return { ...montarEnvio(u.eventos, { corretoras, ini: iniEf, fim: fimEf, enviados: tipo === "Normal" ? enviadosDe(d.lotes.filter((l) => l.tipo === "Normal")) : new Set(), excluidos: new Set(d.exclusoes.map((x) => x.chave)), inconsistentes: u.inconsistentes, suspeitas: susp, feriados: d.feriados }), disponiveis: corretorasDisponiveis(u.eventos) };
  }, [d, iniEf, fimEf, tipo, operacao, corretoras]);
  const linhas = r?.linhas ?? [];
  const dest = d.config?.destinatarios ?? [];

  const copiar = async () => {
    const html = htmlEnvio(linhas), txt = [COLUNAS_ENVIO, ...linhas.map(linhaEnvioTexto)].map((l) => l.join("\t")).join("\n");
    try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([txt], { type: "text/plain" }) })]); setMsg("Tabela copiada. Cole no corpo do e-mail."); }
    catch { setMsg("O navegador bloqueou a cópia; use o .xlsx."); }
  };
  const excel = async () => { const { baixarExcelTermos } = await import("@/lib/termos-excel-download"); await baixarExcelTermos(tabela(linhas), `Termos_Envio_Genial_${iniEf}_a_${fimEf}.xlsx`); };
  const marcar = async () => {
    if (tipo === "Correção" && !corrige) { setMsg("Escolha qual lote anterior está sendo corrigido."); return; }
    if (!linhas.length || !window.confirm(`Marcar ${linhas.length} evento(s) como enviados (${fmtData(iniEf)} a ${fmtData(fimEf)}, lote ${tipo})? O lote fica congelado.`)) return;
    const { error } = await supabase.from("termos_genial_lotes").insert({ tipo, corrige_lote_id: tipo === "Correção" ? corrige : null, inicio: iniEf, fim: fimEf, chaves: linhas.map((l) => l.chave), eventos: linhas as never });
    setMsg(error ? (error.code === "23505" ? "Há eventos já enviados em outro lote; nada foi gravado." : "Não foi possível registrar o lote.") : "Lote registrado.");
    setIni(""); setFim(""); setCorrige(""); await inv("lotes");
  };
  const excluir = async (e: EventoEnvio) => {
    const motivo = window.prompt(`Motivo para excluir ${e.ativo} (${fmtData(e.data)}) do envio:`)?.trim();
    if (!motivo) return;
    const { error } = await supabase.from("termos_envio_exclusoes").insert({ chave: e.chave, motivo });
    setMsg(error ? "Não foi possível excluir." : "Evento excluído do envio."); await inv("exclusoes");
  };
  const salvarConfig = async (patch: { destinatarios?: string[]; ultimo_fim_manual?: string }) => {
    const { error } = await supabase.from("termos_envio_config").upsert({ id: true, destinatarios: patch.destinatarios ?? dest, ultimo_fim_manual: patch.ultimo_fim_manual ?? d.config?.ultimo_fim_manual ?? null, atualizado_em: new Date().toISOString() });
    setMsg(error ? "Não foi possível salvar." : "Salvo."); await inv("config");
  };

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <CabecalhoTermos titulo="Envio Genial" sub="Relação semanal de termos vencidos e antecipados. O app não envia e-mail: copie, baixe ou abra o rascunho." />
      {msg && <p role="status" className="text-sm">{msg}</p>}
      {!d.pronto ? <p className="text-sm text-muted-foreground">{d.erro ? "Não foi possível carregar os dados." : "Carregando…"}</p> : !padrao && !ini ? (
        <section className="max-w-md space-y-2 rounded-md border p-4">
          <Label htmlFor="envio-ultimo">Primeiro uso: qual foi a data final do último envio à Genial?</Label>
          <CampoData id="envio-ultimo" valor={ultimoManual} alterar={setUltimoManual} />
          <Button disabled={!ultimoManual} onClick={() => void salvarConfig({ ultimo_fim_manual: ultimoManual })}>Confirmar</Button>
        </section>
      ) : (<>
        <div className="flex flex-wrap items-end gap-3">
          <div><Label htmlFor="envio-ini" className="text-xs text-muted-foreground">De</Label><CampoData id="envio-ini" valor={iniEf} alterar={setIni} /></div>
          <div><Label htmlFor="envio-fim" className="text-xs text-muted-foreground">Até</Label><CampoData id="envio-fim" valor={fimEf} alterar={setFim} /></div>
          <div><Label htmlFor="envio-tipo" className="text-xs text-muted-foreground">Tipo de lote</Label>
            <select id="envio-tipo" className="h-9 rounded-md border bg-background px-2 text-sm" value={tipo} onChange={(e) => setTipo(e.target.value as "Normal")}><option>Normal</option><option>Correção</option></select></div>
          {tipo === "Correção" && <div><Label htmlFor="envio-corrige" className="text-xs text-muted-foreground">Lote corrigido</Label>
            <select id="envio-corrige" className="h-9 rounded-md border bg-background px-2 text-sm" value={corrige} onChange={(e) => setCorrige(e.target.value)}>
              <option value="">Escolha o lote…</option>{d.lotes.map((l) => <option key={l.id} value={l.id}>{fmtData(l.inicio)} a {fmtData(l.fim)} · {l.tipo} · {l.chaves.length} eventos</option>)}</select></div>}
          <fieldset className="flex flex-wrap items-center gap-2 text-sm"><legend className="text-xs text-muted-foreground">Corretora Executora</legend>
            {(r?.disponiveis.length ? r.disponiveis : [[CORRETORA_GENIAL, "Genial"] as [string, string]]).map(([cod, nome]) => <label key={cod} className="flex items-center gap-1" title={`Código ${cod}`}>
              <input type="checkbox" checked={corretoras.has(cod)} onChange={(e) => setCorretoras((s) => { const n = new Set(s); if (e.target.checked) n.add(cod); else n.delete(cod); return n; })} />{nome === cod ? cod : `${nome} (${cod})`}</label>)}</fieldset>
          <Button variant="outline" disabled={!linhas.length} onClick={() => void copiar()}>Copiar tabela</Button>
          <Button variant="outline" disabled={!linhas.length} onClick={() => void excel()}>Baixar .xlsx</Button>
          <Button variant="outline" asChild><a href={linkEmail(dest, iniEf, fimEf)}>Abrir rascunho de e-mail</a></Button>
          <Button disabled={!linhas.length || (tipo === "Correção" && !corrige)} onClick={() => void marcar()}>Marcar como enviado</Button>
        </div>
        <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><Th c={[...COLUNAS_ENVIO, ""]} />
          <tbody>{linhas.map((e) => (<tr key={e.chave} className="border-t">
            <td className="px-3 py-2">{e.corretora}</td><td className="px-3 py-2">{e.ativo}</td><td className="px-3 py-2">{fmtData(e.vencimento)}</td><td className="px-3 py-2 tabular-nums">{fmtQtd(e.qtd)}</td>
            <td className="px-3 py-2 tabular-nums">{fmtBRL(e.valor)}</td><td className="px-3 py-2">{e.evento}</td><td className="px-3 py-2">{fmtData(e.data)}</td><td className="px-3 py-2">{fmtData(e.data_operacao)}</td>
            <td className="px-3 py-2 tabular-nums">{e.preco == null ? "—" : e.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
            <td className="px-3 py-2"><Button size="sm" variant="ghost" onClick={() => void excluir(e)}>Excluir</Button></td></tr>))}
            {!linhas.length && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">Nenhum evento a enviar no período.</td></tr>}</tbody></table></div>
        <section className="space-y-2"><h2 className="font-semibold">Fora do envio ({r?.bloqueados.length ?? 0})</h2>
          <ul className="space-y-1 text-sm">{(r?.bloqueados ?? []).map((b) => <li key={b.evento.chave} className="flex flex-wrap items-center gap-2"><Selo alerta t={b.motivo} />{fmtData(b.evento.data)} · {b.evento.ativo} · {fmtQtd(b.evento.qtd)} · venc. {fmtData(b.evento.vencimento)}<Button size="sm" variant="ghost" onClick={() => void excluir(b.evento)}>Excluir com motivo</Button></li>)}</ul></section>
        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-md border p-4"><Label htmlFor="envio-dest">Destinatários (separados por vírgula)</Label>
            <Input id="envio-dest" value={destTxt ?? dest.join(", ")} onChange={(e) => setDestTxt(e.target.value)} />
            <Button size="sm" variant="outline" onClick={() => { void salvarConfig({ destinatarios: (destTxt ?? "").split(/[,;\s]+/).filter((x) => x.includes("@")) }); setDestTxt(null); }}>Salvar destinatários</Button></div>
          <div className="rounded-md border p-4"><h2 className="mb-2 font-semibold">Lotes enviados ({d.lotes.length})</h2>
            <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">{d.lotes.map((l) => <li key={l.id}>{fmtData(l.inicio)} a {fmtData(l.fim)} · {l.tipo}{l.corrige_lote_id ? ` (corrige ${(() => { const o = d.lotes.find((x) => x.id === l.corrige_lote_id); return o ? `${fmtData(o.inicio)} a ${fmtData(o.fim)}` : "lote anterior"; })()})` : ""} · {l.chaves.length} eventos · {l.marcado_por} em {new Date(l.marcado_em).toLocaleString("pt-BR")}</li>)}{!d.lotes.length && <li className="text-muted-foreground">Nenhum lote ainda.</li>}</ul></div>
        </section>
        {d.exclusoes.length > 0 && <p className="text-xs text-muted-foreground">Excluídos do envio: {d.exclusoes.map((x) => `${x.chave} (${x.motivo})`).join("; ")}</p>}
      </>)}
    </div>
  );
}
