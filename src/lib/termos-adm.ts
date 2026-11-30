// Pure helpers for Termos phase 3B: admin contract snapshots, events by contract number,
// suspicious-date audit and the weekly Genial batch. No I/O here.
import { proximoDiaUtil, somarDias, diasEntre, tickerBase } from "./genial";

// ---------- dates ----------
/** Strict "dd/mm/aaaa" → "AAAA-MM-DD"; null when the text is not exactly that format or the day does not exist. */
export function brParaISO(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const [d, mo, y] = [+m[1]!, +m[2]!, +m[3]!];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
export type FormatoData = "dd/mm/aaaa" | "aaaa-mm-dd";
/** Admin CSV due date: "dd/mm/aaaa" or ISO "aaaa-mm-dd" (4 digits first); anything else is null. */
export function lerVencimento(s: string): { iso: string; formato: FormatoData } | null {
  const t = s.trim(), br = brParaISO(t);
  if (br) return { iso: br, formato: "dd/mm/aaaa" };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const iso = m ? brParaISO(`${m[3]}/${m[2]}/${m[1]}`) : null;
  return iso ? { iso, formato: "aaaa-mm-dd" } : null;
}
export const isoParaBR = (s: string | null | undefined) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
/** Swaps day and month; null when the result is not a valid date (day > 12). */
export function trocarDiaMes(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? brParaISO(`${m[2]}/${m[3]}/${m[1]}`) : null;
}
export const ehDiaUtil = (iso: string, feriados: Set<string>) => { const w = new Date(`${iso}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !feriados.has(iso); };
export function diasUteis(ini: string, fim: string, feriados: Set<string>): string[] {
  const out: string[] = [];
  for (let d = ini; d <= fim; d = somarDias(d, 1)) if (ehDiaUtil(d, feriados)) out.push(d);
  return out;
}
export function diaUtilAnterior(iso: string, feriados: Set<string>) { let d = somarDias(iso, -1); while (!ehDiaUtil(d, feriados)) d = somarDias(d, -1); return d; }
export const INICIO_SNAPSHOTS = "2026-10-08";
export const datasFaltantes = (carregadas: Set<string>, hoje: string, feriados: Set<string>, ini = INICIO_SNAPSHOTS) => diasUteis(ini, hoje, feriados).filter((d) => !carregadas.has(d));

// ---------- admin CSV ----------
export interface LinhaSnapshot { contrato: string; conta: string; ativo: string; lado: string; vencimento: string; preco: number; valor: number; qtd: number; corretora: string }
export const COLUNAS_SNAPSHOT = ["Número do Contrato", "Conta", "Ativo", "Lado", "Dt Vencimento", "Preço", "Valor", "Qtd Atual", "Corretora Executora"] as const;
export const dataDoNome = (nome: string) => /Contratos_a_Termo_(\d{4}-\d{2}-\d{2})/i.exec(nome)?.[1] ?? null;
const numero = (s: string) => { const t = s.trim().replace(/\s/g, ""); if (!t) return NaN; return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); };
function separar(linha: string, sep: string): string[] {
  const out: string[] = []; let cur = "", q = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]!;
    if (q) { if (c === '"' && linha[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur); return out.map((x) => x.trim());
}
/** Reads the administrator CSV (UTF-8, optional BOM). Dt Vencimento is dd/mm/aaaa or aaaa-mm-dd. */
export function lerCsvSnapshot(texto: string): { linhas: LinhaSnapshot[]; erros: string[]; formatos: FormatoData[] } {
  const ls = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!ls.length) return { linhas: [], erros: ["Arquivo vazio."], formatos: [] };
  const sep = (ls[0]!.match(/;/g)?.length ?? 0) >= (ls[0]!.match(/,/g)?.length ?? 0) ? ";" : ",";
  const cab = separar(ls[0]!, sep);
  const idx = COLUNAS_SNAPSHOT.map((c) => cab.findIndex((h) => h.toLowerCase() === c.toLowerCase()));
  const falta = COLUNAS_SNAPSHOT.filter((_, i) => idx[i]! < 0);
  if (falta.length) return { linhas: [], erros: [`Colunas ausentes: ${falta.join(", ")}.`], formatos: [] };
  const linhas: LinhaSnapshot[] = [], erros: string[] = [], formatos = new Set<FormatoData>();
  ls.slice(1).forEach((l, i) => {
    const r = separar(l, sep), v = (k: number) => r[idx[k]!] ?? "";
    const lv = lerVencimento(v(4)), venc = lv?.iso, qtd = numero(v(7));
    if (!v(0)) { erros.push(`Linha ${i + 2}: sem número do contrato.`); return; }
    if (!venc) { erros.push(`Linha ${i + 2}: Dt Vencimento "${v(4)}" não está em dd/mm/aaaa nem aaaa-mm-dd.`); return; }
    if (!Number.isFinite(qtd)) { erros.push(`Linha ${i + 2}: Qtd Atual inválida.`); return; }
    formatos.add(lv!.formato);
    linhas.push({ contrato: v(0), conta: v(1), ativo: v(2).toUpperCase(), lado: v(3), vencimento: venc, preco: numero(v(5)) || 0, valor: numero(v(6)) || 0, qtd, corretora: v(8) });
  });
  return { linhas, erros, formatos: [...formatos] };
}
export const MOTIVO_VENC_SNAPSHOT = "Vencimento anterior ao snapshot";
/** Lines imported despite a due date before the snapshot date (flagged in Datas suspeitas, never refused). */
export const vencimentosAnteriores = (linhas: LinhaSnapshot[], data: string) => (data ? linhas.filter((l) => l.vencimento < data) : []);
export const chaveLinhaSnapshot = (data: string, contrato: string) => `${data}|${contrato}`;

// ---------- snapshots & events ----------
export interface Snapshot { id: string; data: string; hash: string; arquivo: string; enviado_em: string; enviado_por: string; linhas: LinhaSnapshot[] }
/** Latest version per date (the most recent upload wins), sorted by date. */
export function vigentes(ss: Snapshot[]): Snapshot[] {
  const m = new Map<string, Snapshot>();
  for (const s of ss) { const a = m.get(s.data); if (!a || s.enviado_em > a.enviado_em) m.set(s.data, s); }
  return [...m.values()].sort((a, b) => a.data.localeCompare(b.data));
}
export const resumoSnapshot = (ls: LinhaSnapshot[]) => ({ linhas: ls.length, contratos: new Set(ls.map((l) => l.contrato)).size });

export type TipoEventoSnap = "Vencimento" | "Antecipação total" | "Antecipação parcial";
export interface EventoSnap {
  data: string; data_anterior: string; tipo: TipoEventoSnap; contrato: string; conta: string; ativo: string; vencimento: string; corretora: string;
  qtd: number; qtd_anterior: number; qtd_atual: number; preco: number; valor: number; lacuna: boolean; inconsistente: boolean;
}
export interface TrocaTicker { data: string; contrato: string; de: string; para: string }
/** Event on maturity, or on the business day right after it, counts as maturity. */
export const ehVencimento = (data: string, venc: string, feriados: Set<string>) => data === venc || (data > venc && data <= proximoDiaUtil(venc, feriados));

export function derivarEventos(ss: Snapshot[], feriados: Set<string>): { eventos: EventoSnap[]; trocas: TrocaTicker[] } {
  const v = vigentes(ss), eventos: EventoSnap[] = [], trocas: TrocaTicker[] = [];
  for (let i = 1; i < v.length; i++) {
    const ant = v[i - 1]!, cur = v[i]!;
    const lacuna = diaUtilAnterior(cur.data, feriados) !== ant.data;
    const agora = new Map<string, LinhaSnapshot>(); for (const l of cur.linhas) agora.set(l.contrato, l);
    for (const p of ant.linhas) {
      const c = agora.get(p.contrato);
      if (c && tickerBase(c.ativo) !== tickerBase(p.ativo)) trocas.push({ data: cur.data, contrato: p.contrato, de: p.ativo, para: c.ativo });
      const qa = c?.qtd ?? 0;
      if (qa >= p.qtd) continue;
      const qtd = p.qtd - qa, venc = (c ?? p).vencimento;
      const tipo: TipoEventoSnap = ehVencimento(cur.data, venc, feriados) || cur.data > venc ? "Vencimento" : c ? "Antecipação parcial" : "Antecipação total";
      eventos.push({ data: cur.data, data_anterior: ant.data, tipo, contrato: p.contrato, conta: p.conta, ativo: (c ?? p).ativo, vencimento: venc, corretora: p.corretora,
        qtd, qtd_anterior: p.qtd, qtd_atual: qa, preco: p.preco, valor: Math.round(qtd * p.preco * 100) / 100, lacuna, inconsistente: false });
    }
  }
  // A contract given as fully anticipated that shows up again later is inconsistent.
  for (const e of eventos) if (e.tipo === "Antecipação total" && v.some((s) => s.data > e.data && s.linhas.some((l) => l.contrato === e.contrato))) e.inconsistente = true;
  return { eventos, trocas };
}

/** Termos event shape (eventos.json detalhe). */
export interface EventoTermos { data: string; tipo: string; contrato: string; conta?: string; fundo?: string; corretora: number | string; corretora_nome?: string | null; ativo: string; vencimento: string; qtd: number; preco?: number | null; valor?: number | null; fonte?: string | undefined }
export const chaveEvento = (e: { contrato: string; data: string; qtd: number; ativo: string; fonte?: string | undefined }) => e.contrato ? `${e.contrato}|${e.data}|${e.qtd}` : `${e.fonte ?? "sem-contrato"}|${e.data}|${tickerBase(e.ativo)}|${e.qtd}`;
export interface Comparacao { situacao: "Já no Termos" | "Novo" | "Diferente do Termos"; novo: EventoSnap; antigo?: EventoTermos; detalhe: string }
/** Compares derived events with what Termos already generated; never overwrites either side. */
export function compararComTermos(novos: EventoSnap[], antigos: EventoTermos[]): Comparacao[] {
  const porChave = new Map(antigos.filter((a) => a.contrato).map((a) => [chaveEvento(a), a]));
  return novos.map((n) => {
    const a = porChave.get(chaveEvento(n));
    if (a) return a.tipo === n.tipo ? { situacao: "Já no Termos", novo: n, antigo: a, detalhe: "" } : { situacao: "Diferente do Termos", novo: n, antigo: a, detalhe: `Tipo: Termos "${a.tipo}" × snapshot "${n.tipo}"` };
    const mesmo = antigos.find((x) => x.contrato === n.contrato && x.data === n.data);
    return mesmo ? { situacao: "Diferente do Termos", novo: n, antigo: mesmo, detalhe: `Qtd: Termos ${mesmo.qtd} × snapshot ${n.qtd}` } : { situacao: "Novo", novo: n, detalhe: "" };
  });
}

// ---------- suspicious dates ----------
export interface CorrecaoData { origem: "entrada" | "contrato" | "evento" | "snapshot"; chave: string; campo: string; valor_original: string; valor_corrigido: string; corrigido_em: string; corrigido_por: string }
export interface DataSuspeita { origem: CorrecaoData["origem"]; chave: string; campo: "vencimento"; descricao: string; referencia: string; vencimento: string; motivo: string; sugestao: string | null; corrigida?: CorrecaoData | undefined }
export const PRAZO_MAX_DIAS = 731;
export function auditarDatas(p: {
  entradas: { id: string; data_operacao: string; vencimento: string; prazo?: number | null; ativo: string; fundo?: string }[];
  contratos: { contrato: string; vencimento: string; ativo: string; fundo?: string; entrada?: { data_operacao: string } | null }[];
  eventos: EventoTermos[]; dataRef: string; feriados: Set<string>; correcoes: CorrecaoData[]; snapshots?: Snapshot[];
}): DataSuspeita[] {
  const corr = ultimaCorrecao(p.correcoes), out: DataSuspeita[] = [];
  const add = (s: Omit<DataSuspeita, "sugestao" | "corrigida">) => { const t = trocarDiaMes(s.vencimento); out.push({ ...s, sugestao: t && t !== s.vencimento ? t : null, corrigida: corr.get(`${s.origem}|${s.chave}|vencimento`) }); };
  for (const e of p.entradas) {
    const dias = diasEntre(e.data_operacao, e.vencimento);
    const motivo = dias < 0 ? "Vencimento anterior à data da operação" : dias > PRAZO_MAX_DIAS ? `Prazo de ${dias} dias` : e.prazo != null && e.prazo !== dias ? `Prazo informado ${e.prazo}d × ${dias}d entre as datas` : "";
    if (motivo) add({ origem: "entrada", chave: e.id, campo: "vencimento", descricao: `${e.ativo}${e.fundo ? ` · ${e.fundo}` : ""}`, referencia: e.data_operacao, vencimento: e.vencimento, motivo });
  }
  for (const c of p.contratos) {
    const op = c.entrada?.data_operacao;
    const motivo = op && c.vencimento < op ? "Vencimento anterior à data da operação" : c.vencimento < p.dataRef ? "Em aberto com vencimento já passado" : "";
    if (motivo) add({ origem: "contrato", chave: c.contrato, campo: "vencimento", descricao: `${c.ativo}${c.fundo ? ` · ${c.fundo}` : ""}`, referencia: op ?? p.dataRef, vencimento: c.vencimento, motivo });
  }
  for (const e of p.eventos) if (e.data > e.vencimento && !ehVencimento(e.data, e.vencimento, p.feriados))
    add({ origem: "evento", chave: chaveEvento(e), campo: "vencimento", descricao: `${e.tipo} · ${e.ativo}`, referencia: e.data, vencimento: e.vencimento, motivo: "Vencimento anterior à data do evento" });
  for (const s of vigentes(p.snapshots ?? [])) for (const l of vencimentosAnteriores(s.linhas, s.data))
    add({ origem: "snapshot", chave: chaveLinhaSnapshot(s.data, l.contrato), campo: "vencimento", descricao: `${l.ativo} · contrato ${l.contrato}`, referencia: s.data, vencimento: l.vencimento, motivo: MOTIVO_VENC_SNAPSHOT });
  return out;
}
export function ultimaCorrecao(cs: CorrecaoData[]) {
  const m = new Map<string, CorrecaoData>();
  for (const c of [...cs].sort((a, b) => a.corrigido_em.localeCompare(b.corrigido_em))) m.set(`${c.origem}|${c.chave}|${c.campo}`, c);
  return m;
}

// ---------- weekly batch to Genial ----------
export type RotuloEnvio = "Vencimento" | "Antecipação" | "Antecipação Parcial";
export interface EventoEnvio { chave: string; contrato: string; corretora: string; corretora_cod: string; ativo: string; vencimento: string; qtd: number; valor: number | null; evento: RotuloEnvio; data: string; data_operacao: string | null; preco: number | null }
export interface Bloqueio { evento: EventoEnvio; motivo: string }
export const rotuloEnvio = (tipo: string, data: string, venc: string, feriados: Set<string>): RotuloEnvio =>
  tipo === "Vencimento" || ehVencimento(data, venc, feriados) ? "Vencimento" : /parcial/i.test(tipo) ? "Antecipação Parcial" : "Antecipação";

/** Unifies Termos events with snapshot events not already in Termos (same contract, date and quantity). */
export function unificarEventos(p: { termos: EventoTermos[]; snap: EventoSnap[]; correcoes: CorrecaoData[]; feriados: Set<string>; operacao: (contrato: string) => { data: string; preco: number | null } | null }): { eventos: EventoEnvio[]; inconsistentes: Set<string> } {
  const corr = ultimaCorrecao(p.correcoes), inconsistentes = new Set<string>();
  const vistos = new Set<string>(), out: EventoEnvio[] = [];
  const venc = (k: string, v: string) => corr.get(`evento|${k}|vencimento`)?.valor_corrigido ?? v;
  for (const e of p.termos) {
    const k = chaveEvento(e); vistos.add(k);
    const op = e.contrato ? p.operacao(e.contrato) : null, vc = venc(k, e.vencimento);
    out.push({ chave: k, contrato: e.contrato, corretora_cod: String(e.corretora), corretora: e.corretora_nome && String(e.corretora_nome) !== String(e.corretora) ? String(e.corretora_nome) : String(e.corretora), ativo: e.ativo, vencimento: vc, qtd: e.qtd, valor: e.valor ?? null, evento: rotuloEnvio(e.tipo, e.data, vc, p.feriados), data: e.data, data_operacao: op?.data ?? null, preco: e.preco ?? op?.preco ?? null });
  }
  for (const e of p.snap) {
    const k = chaveEvento(e);
    if (e.inconsistente) inconsistentes.add(k);
    if (vistos.has(k)) continue;
    const op = p.operacao(e.contrato), vc = venc(k, e.vencimento);
    out.push({ chave: k, contrato: e.contrato, corretora_cod: String(e.corretora), corretora: e.corretora, ativo: e.ativo, vencimento: vc, qtd: e.qtd, valor: e.valor, evento: rotuloEnvio(e.tipo, e.data, vc, p.feriados), data: e.data, data_operacao: op?.data ?? null, preco: e.preco || op?.preco || null });
  }
  return { eventos: out.sort((a, b) => a.data.localeCompare(b.data) || a.ativo.localeCompare(b.ativo)), inconsistentes };
}
/** Genial executing broker code (default send) and the carrying broker never sent. */
export const CORRETORA_GENIAL = "120";
export const CORRETORAS_FORA_ENVIO = new Set(["186"]);
export const corretorasDisponiveis = (es: EventoEnvio[]) => [...new Map(es.filter((e) => !CORRETORAS_FORA_ENVIO.has(e.corretora_cod)).map((e) => [e.corretora_cod, e.corretora])).entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR", { numeric: true }));
export function montarEnvio(eventos: EventoEnvio[], p: { ini: string; fim: string; corretoras?: Set<string>; enviados: Set<string>; excluidos: Set<string>; inconsistentes: Set<string>; suspeitas: Set<string>; feriados: Set<string> }): { linhas: EventoEnvio[]; bloqueados: Bloqueio[] } {
  const linhas: EventoEnvio[] = [], bloqueados: Bloqueio[] = [];
  for (const e of eventos) {
    if (CORRETORAS_FORA_ENVIO.has(e.corretora_cod) || !(p.corretoras ?? new Set([CORRETORA_GENIAL])).has(e.corretora_cod)) continue;
    if (e.data < p.ini || e.data > p.fim || p.enviados.has(e.chave) || p.excluidos.has(e.chave)) continue;
    const suspeita = p.suspeitas.has(e.chave) || (e.data > e.vencimento && !ehVencimento(e.data, e.vencimento, p.feriados)) || (e.data_operacao != null && e.vencimento < e.data_operacao);
    if (p.inconsistentes.has(e.chave)) bloqueados.push({ evento: e, motivo: "Evento inconsistente (antecipado e depois reapareceu)" });
    else if (suspeita) bloqueados.push({ evento: e, motivo: "Data suspeita" });
    else linhas.push(e);
  }
  return { linhas, bloqueados };
}
export interface Lote { id: string; tipo: "Normal" | "Correção"; corrige_lote_id?: string | null; inicio: string; fim: string; chaves: string[]; eventos: EventoEnvio[]; marcado_em: string; marcado_por: string }
/** Default period: day after the end of the last batch (or the manually informed last send) until today. */
export function periodoEnvio(lotes: Pick<Lote, "fim">[], hoje: string, ultimoFimManual: string | null): { ini: string; fim: string } | null {
  const ult = [...lotes.map((l) => l.fim), ultimoFimManual ?? ""].filter(Boolean).sort().at(-1);
  return ult ? { ini: somarDias(ult, 1), fim: hoje } : null;
}
export const enviadosDe = (lotes: Pick<Lote, "chaves">[]) => new Set(lotes.flatMap((l) => l.chaves));
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
export const dataCurta = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d} ${MESES[Number(m) - 1]} ${y!.slice(2)}`; };
export const assuntoEnvio = (ini: string, fim: string) => `Termos Vencidos/Antecipados | ${dataCurta(ini)} à ${dataCurta(fim)} | Butiá Investimentos`;
export const corpoEnvio = (_ini?: string, _fim?: string) => "Prezados, bom dia.\n\nSeguem em anexo termos vencidos/antecipados na última semana.\n\nAtenciosamente,\nEquipe Operações Butiá";
export const linkEmail = (dest: string[], ini: string, fim: string) => `mailto:${dest.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(assuntoEnvio(ini, fim))}&body=${encodeURIComponent(corpoEnvio(ini, fim))}`;
export const COLUNAS_ENVIO = ["Corretora Executora", "Ativo", "Dt Vencimento", "Qtd Atual", "Valor", "evento", "dt evento", "dt operação", "preço"];
const brl2 = (v: number | null) => (v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const linhaEnvioTexto = (e: EventoEnvio) => [e.corretora, e.ativo, isoParaBR(e.vencimento), e.qtd.toLocaleString("pt-BR"), brl2(e.valor), e.evento, isoParaBR(e.data), isoParaBR(e.data_operacao), brl2(e.preco)];
export function htmlEnvio(ls: EventoEnvio[]) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const td = "border:1px solid #999;padding:2px 6px";
  return `<table style="border-collapse:collapse;font-family:Calibri,Arial;font-size:11pt"><thead><tr>${COLUNAS_ENVIO.map((c) => `<th style="${td};background:#0b2a4a;color:#fff">${c}</th>`).join("")}</tr></thead><tbody>${ls.map((e) => `<tr>${linhaEnvioTexto(e).map((c) => `<td style="${td}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
