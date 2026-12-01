import { proximoDiaUtil, tickerBase, somarDias } from "./genial";
import type { EventoSnap, EventoTermos, Snapshot, LinhaSnapshot, TrocaTicker, Lote, EventoEnvio, CorrecaoData } from "./termos-adm";

export const TOLERANCIA_RENUMERACAO = 1;
export interface OrigemContrato { contrato: string; qtd: number }
const raiz = (s: string) => tickerBase(s).slice(0, 4);
const total = (ls: LinhaSnapshot[], campo: "qtd" | "valor") => ls.reduce((s, l) => s + l[campo], 0);
const fecha = (a: LinhaSnapshot[], b: LinhaSnapshot[]) => total(a, "qtd") === total(b, "qtd") && Math.abs(total(a, "valor") - total(b, "valor")) <= TOLERANCIA_RENUMERACAO + 1e-8;
const grupo = (l: LinhaSnapshot) => [raiz(l.ativo), l.vencimento, l.conta, l.corretora, l.lado].join("|");

/** Bounded subset search: both quantity and source-file value must close. */
function subconjunto(ls: LinhaSnapshot[], alvo: LinhaSnapshot[]): LinhaSnapshot[] | null {
  let passos = 0;
  const escolhidos: LinhaSnapshot[] = [];
  const busca = (i: number, qtd: number): boolean => {
    if (++passos > 20000) return false;
    if (qtd === total(alvo, "qtd")) return fecha(escolhidos, alvo);
    const l = ls[i];
    if (!l || qtd > total(alvo, "qtd")) return false;
    escolhidos.push(l);
    if (busca(i + 1, qtd + l.qtd)) return true;
    escolhidos.pop();
    return busca(i + 1, qtd);
  };
  return busca(0, 0) ? [...escolhidos] : null;
}
const juntarOrigens = (os: OrigemContrato[]) => {
  const m = new Map<string, number>();
  for (const o of os) m.set(o.contrato, (m.get(o.contrato) ?? 0) + o.qtd);
  return [...m].map(([contrato, qtd]) => ({ contrato, qtd }));
};

/** Replays every current snapshot; renumberings are transfers, never settlements. */
export function gerarEventosSnapshots(ss: Snapshot[], feriados: Set<string>) {
  const porData = new Map<string, Snapshot>();
  for (const s of ss) { const a = porData.get(s.data); if (!a || s.enviado_em > a.enviado_em) porData.set(s.data, s); }
  const v = [...porData.values()].sort((a, b) => a.data.localeCompare(b.data));
  const eventos: EventoSnap[] = [], trocas: TrocaTicker[] = [];
  const origens = new Map<string, OrigemContrato[]>();
  for (const l of v[0]?.linhas ?? []) origens.set(l.contrato, [{ contrato: l.contrato, qtd: l.qtd }]);
  for (let i = 1; i < v.length; i++) {
    const ant = v[i - 1], cur = v[i]; if (!ant || !cur) continue;
    const antes = new Map(ant.linhas.map((l) => [l.contrato, l]));
    const agora = new Map(cur.linhas.map((l) => [l.contrato, l]));
    const sairam = new Set(ant.linhas.filter((l) => !agora.has(l.contrato)));
    const entraram = new Set(cur.linhas.filter((l) => !antes.has(l.contrato)));
    const transferidos = new Set<string>();
    const vincular = (a: LinhaSnapshot[], b: LinhaSnapshot[]) => {
      if (!a.length || !b.length || !fecha(a, b) || !a.some((p) => b.some((n) => tickerBase(n.ativo) !== tickerBase(p.ativo)))) return false;
      const os = juntarOrigens(a.flatMap((l) => {
        const origem = origens.get(l.contrato) ?? [{ contrato: l.contrato, qtd: l.qtd }];
        const q = origem.reduce((s, o) => s + o.qtd, 0);
        return origem.map((o) => ({ contrato: o.contrato, qtd: q ? o.qtd * l.qtd / q : 0 }));
      }));
      for (const n of b) origens.set(n.contrato, os.map((o) => ({ contrato: o.contrato, qtd: o.qtd * n.qtd / total(b, "qtd") })));
      const primeiro = a[0], novo = b[0]; if (!primeiro || !novo) return false;
      trocas.push({ data: cur.data, contrato: primeiro.contrato, de: a.map((l) => l.ativo).join(" / "), para: b.map((l) => l.ativo).join(" / "), antigos: a, novos: b,
        vinculos: b.map((l) => ({ contrato: l.contrato, origens: origens.get(l.contrato) ?? [] })) });
      a.forEach((l) => { sairam.delete(l); transferidos.add(l.contrato); }); b.forEach((l) => entraram.delete(l));
      return true;
    };
    // Match unambiguous 1:1 pairs before split/grouped transfers.
    for (const a of [...sairam]) {
      const b = [...entraram].find((n) => grupo(n) === grupo(a) && tickerBase(n.ativo) !== tickerBase(a.ativo) && fecha([a], [n]));
      if (b) vincular([a], [b]);
    }
    for (const a of [...sairam]) {
      const bs = subconjunto([...entraram].filter((n) => grupo(n) === grupo(a) && tickerBase(n.ativo) !== tickerBase(a.ativo)), [a]);
      if (bs) vincular([a], bs);
    }
    for (const b of [...entraram]) {
      const as = subconjunto([...sairam].filter((a) => grupo(a) === grupo(b) && tickerBase(a.ativo) !== tickerBase(b.ativo)), [b]);
      if (as) vincular(as, [b]);
    }
    for (const g of new Set([...sairam].map(grupo))) {
      vincular([...sairam].filter((l) => grupo(l) === g), [...entraram].filter((l) => grupo(l) === g));
    }
    for (const n of cur.linhas) if (!origens.has(n.contrato)) origens.set(n.contrato, [{ contrato: n.contrato, qtd: n.qtd }]);
    let anteriorUtil = somarDias(cur.data, -1);
    while ([0, 6].includes(new Date(`${anteriorUtil}T00:00:00Z`).getUTCDay()) || feriados.has(anteriorUtil)) anteriorUtil = somarDias(anteriorUtil, -1);
    const lacuna = anteriorUtil !== ant.data;
    for (const p of ant.linhas) {
      if (transferidos.has(p.contrato)) continue;
      const c = agora.get(p.contrato);
      if (c && tickerBase(c.ativo) !== tickerBase(p.ativo)) trocas.push({ data: cur.data, contrato: p.contrato, de: p.ativo, para: c.ativo });
      const qa = c?.qtd ?? 0; if (qa >= p.qtd) continue;
      const qtd = p.qtd - qa, vencimento = (c ?? p).vencimento;
      const tipo = cur.data >= vencimento ? "Vencimento" : c ? "Antecipação parcial" : "Antecipação total";
      const os = origens.get(p.contrato) ?? [{ contrato: p.contrato, qtd: p.qtd }];
      const soma = os.reduce((s, o) => s + o.qtd, 0);
      eventos.push({ data: tipo === "Vencimento" ? vencimento : cur.data, data_snapshot: cur.data, data_anterior: ant.data, tipo,
        contrato: p.contrato, conta: p.conta, ativo: (c ?? p).ativo, vencimento, corretora: p.corretora,
        qtd, qtd_anterior: p.qtd, qtd_atual: qa, preco: p.preco,
        valor: Math.round(p.preco * qtd * 100) / 100,
        origens: os.map((o) => ({ contrato: o.contrato, qtd: soma ? o.qtd * qtd / soma : 0 })), lacuna, inconsistente: false });
      if (qa && soma) origens.set(p.contrato, os.map((o) => ({ contrato: o.contrato, qtd: o.qtd * qa / soma })));
    }
  }
  for (const e of eventos) if (e.tipo === "Antecipação total" && v.some((s) => s.data > (e.data_snapshot ?? e.data) && s.linhas.some((l) => l.contrato === e.contrato))) e.inconsistente = true;
  return { eventos, trocas, primeiraData: v[0]?.data ?? null };
}

export const RESULTADOS_HISTORICO = ["Confere", "Tipo diferente", "Data diferente", "Só no histórico", "Só nos snapshots", "Histórico sem snapshot"] as const;
export type ResultadoHistorico = typeof RESULTADOS_HISTORICO[number];
export interface ConferenciaHistorico { id: string; resultado: ResultadoHistorico; historico: EventoTermos | null; snapshot: EventoSnap | null; estado: "Vigente" | "Substituído" | "Histórico sem snapshot"; troca: TrocaTicker | null; quantidade_diferente: boolean }
const chave = (e: EventoTermos | EventoSnap) => e.contrato ? `${e.contrato}|${e.data}|${e.qtd}` : `${"fonte" in e ? e.fonte ?? "sem-contrato" : "snapshot_adm"}|${e.data}|${tickerBase(e.ativo)}|${e.qtd}`;

/** One-to-one history comparison; dates are deliberately absent from the match key. */
export function conferirHistorico(historicos: EventoTermos[], snapshots: EventoSnap[], primeiraData: string | null, trocas: TrocaTicker[] = []): ConferenciaHistorico[] {
  const livres = new Set(snapshots), out: ConferenciaHistorico[] = [];
  for (const h of historicos.filter((e) => e.fonte !== "snapshot_adm")) {
    const sem = !primeiraData || h.data < primeiraData;
    const troca = sem ? null : trocas.find((t) => t.data === h.data && (t.antigos ?? []).some((a) => h.contrato ? a.contrato === h.contrato : a.ativo === h.ativo && a.vencimento === h.vencimento && a.qtd === h.qtd && (!h.conta || h.conta === a.conta))) ?? null;
    const candidatos = sem || troca ? [] : [...livres].filter((s) => h.contrato
      ? s.contrato === h.contrato || (s.origens ?? []).some((o) => o.contrato === h.contrato)
      : s.ativo === h.ativo && s.vencimento === h.vencimento && s.qtd === h.qtd && (!h.conta || h.conta === s.conta) && String(h.corretora) === s.corretora);
    candidatos.sort((a, b) => Number(b.qtd === h.qtd) - Number(a.qtd === h.qtd) || Math.abs(Date.parse(a.data) - Date.parse(h.data)) - Math.abs(Date.parse(b.data) - Date.parse(h.data)));
    const s = candidatos[0] ?? null; if (s) livres.delete(s);
    const quantidade_diferente = !!s && s.qtd !== h.qtd;
    const resultado: ResultadoHistorico = sem ? "Histórico sem snapshot" : troca ? "Tipo diferente" : !s ? "Só no histórico" : s.tipo !== h.tipo || quantidade_diferente ? "Tipo diferente" : s.data !== h.data ? "Data diferente" : "Confere";
    out.push({ id: `hist|${chave(h)}|${out.length}`, resultado, historico: h, snapshot: s, estado: sem ? "Histórico sem snapshot" : resultado === "Confere" ? "Vigente" : "Substituído", troca, quantidade_diferente });
  }
  for (const s of livres) out.push({ id: `snap|${chave(s)}`, resultado: "Só nos snapshots", historico: null, snapshot: s, estado: "Vigente", troca: null, quantidade_diferente: false });
  return out.sort((a, b) => (b.snapshot?.data ?? b.historico?.data ?? "").localeCompare(a.snapshot?.data ?? a.historico?.data ?? ""));
}
export const contarConferencia = (cs: ConferenciaHistorico[]) => Object.fromEntries(RESULTADOS_HISTORICO.map((r) => [r, cs.filter((c) => c.resultado === r).length]));
export function snapshotsSubstituidos(anteriores: EventoTermos[], atuais: EventoSnap[], trocas: TrocaTicker[]) {
  return anteriores.filter((e) => e.fonte === "snapshot_adm" && (trocas.some((t) => t.data === e.data && (t.antigos ?? []).some((l) => l.contrato === e.contrato))
    || !atuais.some((a) => a.contrato === e.contrato && a.data === e.data && a.tipo === e.tipo && a.qtd === e.qtd)));
}
/** Shared replay inputs, overlays and fingerprint material for server processing and audits. */
export function prepararProcessamento(ss: Snapshot[], historicos: EventoTermos[], feriados: { data: string }[], correcoes: CorrecaoData[]) {
  const m = new Map([...correcoes].sort((a,b) => a.corrigido_em.localeCompare(b.corrigido_em)).map((c) => [`${c.origem}|${c.chave}`, c.valor_corrigido]));
  const snapshots = ss.map((s) => ({ ...s, linhas: s.linhas.map((l) => ({ ...l, vencimento: m.get(`snapshot|${s.data}|${l.contrato}`) ?? m.get(`contrato|${l.contrato}`) ?? l.vencimento })) }));
  const hist = historicos.map((e) => ({ ...e, vencimento: m.get(`evento|${chave(e)}`) ?? e.vencimento }));
  const der = gerarEventosSnapshots(snapshots, new Set(feriados.map((f) => f.data)));
  const conferencia = conferirHistorico(hist, der.eventos, der.primeiraData, der.trocas);
  const substituidosSnapshots = snapshotsSubstituidos(hist, der.eventos, der.trocas);
  return { ...der, conferencia, substituidosSnapshots, fonte: JSON.stringify({ algoritmo: 3, snapshots: ss.map((s) => [s.id, s.hash]), correcoes, calendario: feriados, hist }) };
}
export function eventosVigentes(termos: EventoTermos[], snap: EventoSnap[], primeiraData: string | null, trocas: TrocaTicker[] = []) {
  const cs = conferirHistorico(termos, snap, primeiraData, trocas);
  const removidos = new Set(cs.filter((c) => c.estado === "Substituído" || c.snapshot).map((c) => c.historico));
  return termos.filter((e) => (!primeiraData || e.data < primeiraData || e.fonte !== "snapshot_adm") && !removidos.has(e));
}

export interface AlteracaoLote { lote_id: string; anterior: EventoEnvio; atual: EventoEnvio | null; motivo: string }
export function alteracoesLotes(lotes: Lote[], atuais: EventoEnvio[], trocas: TrocaTicker[]): AlteracaoLote[] {
  const out: AlteracaoLote[] = [];
  const corrigidos = new Set(lotes.filter((l) => l.tipo === "Correção").flatMap((l) => (l.alteracoes ?? []).map((a) => `${l.corrige_lote_id}|${a.anterior.chave}`)));
  for (const l of lotes.filter((x) => x.tipo === "Normal")) for (const a of l.eventos) {
    if (a.corretora_cod !== "120" || corrigidos.has(`${l.id}|${a.chave}`)) continue;
    const t = trocas.find((x) => x.data === a.data && (x.antigos ?? []).some((c) => c.contrato === a.contrato));
    const c = atuais.find((e) => e.contrato === a.contrato && e.data === a.data && e.qtd === a.qtd)
      ?? atuais.find((e) => e.contrato === a.contrato && (e.qtd === a.qtd || e.vencimento === a.vencimento)) ?? null;
    if (t || !c || c.data !== a.data || c.evento !== a.evento || c.qtd !== a.qtd || c.valor !== a.valor || c.vencimento !== a.vencimento)
      out.push({ lote_id: l.id, anterior: a, atual: t ? null : c, motivo: t ? "Troca de ticker (renumeração): cancelar evento enviado" : !c ? "Substituído: cancelar evento enviado" : "Evento corrigido pelos snapshots" });
  }
  return out;
}

export const csvConferencia = (cs: ConferenciaHistorico[]) => {
  const cab = ["Data histórico", "Tipo histórico", "Qtd histórico", "Data snapshot", "Tipo snapshot", "Qtd snapshot", "Ativo", "Vencimento", "Corretora", "Contrato", "Resultado", "Estado", "Snapshot anterior", "Snapshot do evento", "Observação"];
  const rows = cs.map((c) => { const e = c.snapshot ?? c.historico; return [c.historico?.data, c.historico?.tipo, c.historico?.qtd, c.snapshot?.data, c.troca ? "Troca de ticker (renumeração)" : c.snapshot?.tipo, c.snapshot?.qtd, e?.ativo, e?.vencimento, e?.corretora, e?.contrato, c.resultado, c.estado, c.snapshot?.data_anterior, c.snapshot?.data_snapshot, c.quantidade_diferente ? "Quantidade diferente" : ""]; });
  const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  return "\uFEFF" + [cab, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
};