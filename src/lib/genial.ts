// Pure validator for the Genial brokerage return sheet ("carteira" + "selic").
// The app only checks the file against Termos data; it never decides what is owed.

export interface LinhaGenial {
  linha: number; encerrado: boolean; data: string; d2: string; papel: string; qtde: number; fin: number; ida: number;
  prazo: number; taxa: number; liquidacao: string; K: number; L: number; M: number; N: number; O: number; P: number;
  Q: number; R: number; S: number; pagoEm: string | null;
}
export type Selic = [string, number][];
export interface EntradaApp { id: string; data_operacao: string; vencimento: string; prazo: number; corretora: number | string; ativo: string; qtd: number; qtd_aberta: number; preco_spot: number | null; contratos: string[]; status: string }
export interface EventoApp { data: string; tipo: string; contrato: string; corretora: number | string; ativo: string; vencimento: string; qtd: number; qtd_anterior: number | null; qtd_atual: number | null }

export type TipoDiv =
  | "Só na Genial" | "Só no app" | "Aguardando próxima devolução" | "Cálculo da Genial não confere" | "Financeiro fora da tolerância" | "Ticker diferente (app × Genial)"
  | "Evento sem marcação" | "Liquidação diferente do esperado" | "Divergência de quantidade"
  | "Evento inconsistente (quantidade)" | "Evento inconsistente (antecipado e depois reapareceu)" | "Troca de ticker" | "Saldo não explicado";
export const OBSERVACOES: TipoDiv[] = ["Ticker diferente (app × Genial)", "Troca de ticker", "Aguardando próxima devolução"];
export interface Divergencia { tipo: TipoDiv; data: string; papel: string; linha?: number; contratos?: string[]; detalhe: string }

export const TOL_CALC = 0.01;
export const CORRETORA_GENIAL = 120;

const DIA = 86_400_000;
export const serialParaISO = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * DIA).toISOString().slice(0, 10);
export const somarDias = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * DIA).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA);
export const tickerBase = (t: string) => t.trim().toUpperCase().replace(/T$/, "");
const raiz = (t: string) => tickerBase(t).slice(0, 4);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Reads "carteira" rows (array of arrays, row 0 = header). Data from row index 2 while column B is a date serial. */
export function lerCarteira(rows: unknown[][]): LinhaGenial[] {
  const out: LinhaGenial[] = [];
  for (let i = 2; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (typeof r[1] !== "number") break;
    const t = r[19];
    out.push({
      linha: i + 1, encerrado: String(r[0] ?? "").trim() === "*", data: serialParaISO(r[1]), d2: typeof r[2] === "number" ? serialParaISO(r[2]) : "",
      papel: String(r[3] ?? "").trim(), qtde: num(r[4]), fin: num(r[5]), ida: num(r[6]), prazo: num(r[7]), taxa: num(r[8]),
      liquidacao: typeof r[9] === "number" ? serialParaISO(r[9]) : "", K: num(r[10]), L: num(r[11]), M: num(r[12]), N: num(r[13]),
      O: num(r[14]), P: num(r[15]), Q: num(r[16]), R: num(r[17]), S: num(r[18]),
      pagoEm: typeof t === "number" ? serialParaISO(t) : t ? String(t) : null,
    });
  }
  return out;
}
/** Reads "selic": column A date, column D accumulated factor. */
export function lerSelic(rows: unknown[][]): Selic {
  const out: Selic = [];
  for (let i = 1; i < rows.length; i++) { const r = rows[i] ?? []; if (typeof r[0] === "number" && typeof r[3] === "number") out.push([serialParaISO(r[0]), r[3]]); }
  return out;
}

export interface Recalculo { linha: number; N: number; O: number; Q: number; R: number; L: number | null; difs: string[] }
/** Reproduces K..R with Genial's formulas; R uses the file's previous R so one error does not cascade. */
export function recalcular(linhas: LinhaGenial[], selic: Selic): Recalculo[] {
  const f = new Map(selic);
  let prevR = 0;
  return linhas.map((l, i) => {
    const fj = f.get(l.liquidacao), fc = f.get(l.d2);
    const L = fj && fc ? fj / fc : null;
    const K = l.fin * (1 + l.taxa / 100);
    const M = l.ida * (L ?? l.L);
    const N = K - M, O = l.encerrado ? N : 0, Q = O * 0.5;
    const R = i === 0 ? Q - l.S : prevR + Q - l.S;
    prevR = l.R;
    const difs: string[] = [];
    if (L === null) difs.push("fator Selic ausente");
    for (const [k, v, a] of [["N", N, l.N], ["O", O, l.O], ["Q", Q, l.Q], ["R", R, l.R]] as const)
      if (Math.abs(v - a) > TOL_CALC) difs.push(`${k}: arquivo ${a.toFixed(2)} × recálculo ${v.toFixed(2)}`);
    return { linha: l.linha, N, O, Q, R, L, difs };
  });
}

export const dentro = (d: string, ini: string, fim: string) => d >= ini && d <= fim;
const finApp = (es: EntradaApp[]) => es.reduce((s, e) => s + e.qtd * (e.preco_spot ?? 0), 0);
export const financeiroConfere = (fin: number, app: number) => Math.abs(fin - app) <= Math.max(1, Math.abs(fin) * 0.001);

/** Subset of candidates whose qtd sums to alvo (small search, up to 8 items). */
function subconjunto(c: EntradaApp[], alvo: number): EntradaApp[] | null {
  const xs = [...c].sort((a, b) => b.qtd - a.qtd);
  const pick: EntradaApp[] = [];
  let passos = 0;
  const dfs = (i: number, resto: number): boolean => {
    if (resto === 0) return true;
    if (i >= xs.length || pick.length >= 8 || ++passos > 20000) return false;
    const x = xs[i]!;
    if (x.qtd <= resto) { pick.push(x); if (dfs(i + 1, resto - x.qtd)) return true; pick.pop(); }
    return dfs(i + 1, resto);
  };
  return dfs(0, alvo) ? [...pick] : null;
}

export interface Casamento { estado: "Casado" | "Só na Genial" | "Só no app"; linha?: LinhaGenial; entradas: EntradaApp[] }
/** Matches by operation date + term (days) + quantity; ticker is never the key. Genial lines may aggregate several app entries. */
export function casar(linhas: LinhaGenial[], entradas: EntradaApp[], ini: string, fim: string): Casamento[] {
  const L = linhas.filter((l) => dentro(l.data, ini, fim));
  const E = entradas.filter((e) => Number(e.corretora) === CORRETORA_GENIAL && dentro(e.data_operacao, ini, fim));
  const livres = new Set(E);
  const out: Casamento[] = [];
  const prazoApp = (e: EntradaApp) => diasEntre(e.data_operacao, e.vencimento);
  for (const l of [...L].sort((a, b) => b.qtde - a.qtde)) {
    const grupo = [...livres].filter((e) => e.data_operacao === l.data && prazoApp(e) === l.prazo);
    const fechado = (e: EntradaApp) => e.qtd_aberta === 0;
    const tentativas = [
      grupo.filter((e) => raiz(e.ativo) === raiz(l.papel) && fechado(e) === l.encerrado),
      grupo.filter((e) => raiz(e.ativo) === raiz(l.papel)),
      grupo.filter((e) => fechado(e) === l.encerrado), grupo,
    ];
    let achou: EntradaApp[] | null = null;
    for (const t of tentativas) { if (t.length && (achou = subconjunto(t, l.qtde))) break; }
    if (achou) { achou.forEach((e) => livres.delete(e)); out.push({ estado: "Casado", linha: l, entradas: achou }); }
    else out.push({ estado: "Só na Genial", linha: l, entradas: [] });
  }
  for (const e of livres) out.push({ estado: "Só no app", entradas: [e] });
  return out;
}
const contratosDe = (es: EntradaApp[]) => [...new Set(es.flatMap((e) => (e.contratos.length ? e.contratos : [e.id])))];

/** Next business day (Mon–Fri, not a holiday). */
export function proximoDiaUtil(iso: string, feriados: Set<string>) {
  let d = somarDias(iso, 1);
  for (;;) { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6 && !feriados.has(d)) return d; d = somarDias(d, 1); }
}

/** Genial-side checks for each Termos event (Genial broker) in the period. */
export function conferirEventos(linhas: LinhaGenial[], eventos: EventoApp[], feriados: Set<string>, ini: string, fim: string): Divergencia[] {
  const out: Divergencia[] = [];
  const grupos = new Map<string, EventoApp[]>();
  for (const e of eventos) {
    if (Number(e.corretora) !== CORRETORA_GENIAL || !dentro(e.data, ini, fim)) continue;
    const k = [e.data, e.tipo, tickerBase(e.ativo), e.vencimento].join("|");
    grupos.set(k, [...(grupos.get(k) ?? []), e]);
  }
  for (const evs of grupos.values()) {
    const e = evs[0]!;
    const qtdNossa = evs.reduce((s, x) => s + x.qtd, 0);
    const ehVenc = e.tipo === "Vencimento" || e.data === e.vencimento || e.data === proximoDiaUtil(e.vencimento, feriados);
    const cands = linhas.filter((l) => somarDias(l.data, l.prazo) === e.vencimento && l.data <= e.data && raiz(l.papel) === raiz(e.ativo));
    const contratos = [...new Set(evs.map((x) => x.contrato).filter(Boolean))];
    const base = { data: e.data, papel: tickerBase(e.ativo), contratos };
    if (!cands.length) { out.push({ ...base, tipo: "Evento sem marcação", detalhe: `${e.tipo} de ${qtdNossa} sem linha correspondente na Genial (vencimento ${e.vencimento})` }); continue; }
    const doEvento = ehVenc ? cands : cands.filter((l) => l.liquidacao === e.data);
    if (!doEvento.some((l) => l.encerrado)) out.push({ ...base, linha: (doEvento[0] ?? cands[0])!.linha, tipo: "Evento sem marcação", detalhe: `${ehVenc ? "Vencimento" : e.tipo} sem "*" na Genial` });
    if (ehVenc) {
      for (const l of cands) if (l.liquidacao !== somarDias(l.data, l.prazo))
        out.push({ ...base, linha: l.linha, tipo: "Liquidação diferente do esperado", detalhe: `Vencimento: esperado ${somarDias(l.data, l.prazo)} (data + prazo), Genial ${l.liquidacao}` });
    } else {
      if (!doEvento.length) out.push({ ...base, linha: cands[0]!.linha, tipo: "Liquidação diferente do esperado", detalhe: `Antecipação em ${e.data}: nenhuma linha da Genial com liquidação nessa data (Genial: ${[...new Set(cands.map((l) => l.liquidacao))].join(", ")})` });
      const qtdGenial = doEvento.filter((l) => l.encerrado).reduce((s, l) => s + l.qtde, 0);
      if (doEvento.length && qtdGenial !== qtdNossa)
        out.push({ ...base, linha: doEvento[0]!.linha, tipo: "Divergência de quantidade", detalhe: `Quantidade nossa ${qtdNossa} × linhas da Genial ${doEvento.map((l) => l.qtde).join(" + ")} = ${qtdGenial} (diferença ${qtdNossa - qtdGenial})` });
    }
  }
  return out;
}

/** Termos' own event consistency, keyed by contract number (never ticker). */
export function consistenciaEventos(eventos: EventoApp[], contratosAbertos: Set<string>, ini: string, fim: string): Divergencia[] {
  const out: Divergencia[] = [];
  const porContrato = new Map<string, EventoApp[]>();
  for (const e of eventos) if (e.contrato) porContrato.set(e.contrato, [...(porContrato.get(e.contrato) ?? []), e]);
  for (const [c, evs] of porContrato) {
    const ord = [...evs].sort((a, b) => a.data.localeCompare(b.data));
    for (const e of ord) {
      if (!dentro(e.data, ini, fim)) continue;
      if (e.qtd_anterior != null && e.qtd_atual != null && e.qtd !== e.qtd_anterior - e.qtd_atual)
        out.push({ tipo: "Evento inconsistente (quantidade)", data: e.data, papel: tickerBase(e.ativo), contratos: [c], detalhe: `Evento ${e.qtd} ≠ Qtd anterior ${e.qtd_anterior} − Qtd atual ${e.qtd_atual}` });
      if (e.tipo === "Antecipação total") {
        const depois = ord.filter((x) => x.data > e.data);
        if (depois.length || contratosAbertos.has(c))
          out.push({ tipo: "Evento inconsistente (antecipado e depois reapareceu)", data: e.data, papel: tickerBase(e.ativo), contratos: [c],
            detalhe: `Antecipação total em ${e.data}; depois: ${[...depois.map((x) => `${x.tipo} ${x.data}`), ...(contratosAbertos.has(c) ? ["em aberto na posição atual"] : [])].join(", ")}` });
      }
    }
    for (let i = 1; i < ord.length; i++) if (tickerBase(ord[i]!.ativo) !== tickerBase(ord[i - 1]!.ativo) && dentro(ord[i]!.data, ini, fim))
      out.push({ tipo: "Troca de ticker", data: ord[i]!.data, papel: tickerBase(ord[i]!.ativo), contratos: [c], detalhe: `${tickerBase(ord[i - 1]!.ativo)} → ${tickerBase(ord[i]!.ativo)}` });
  }
  return out;
}

export interface Saldo { saldo: number; anterior: number | null; novosQ: number; novosS: number; naoExplicada: number | null; alteradas: { linha: number; papel: string; data: string; antes: number; agora: number }[] }
const chaves = (ls: LinhaGenial[]) => { const n = new Map<string, number>(); return ls.map((l) => { const b = `${l.data}|${l.papel}|${l.qtde}|${l.fin}`; const k = (n.get(b) ?? 0) + 1; n.set(b, k); return `${b}#${k}`; }); };
/** Last accumulated brokerage (R) and its decomposition versus the previous upload. */
export function decomporSaldo(atual: LinhaGenial[], anterior: LinhaGenial[] | null): Saldo {
  const saldo = atual.at(-1)?.R ?? 0;
  if (!anterior) return { saldo, anterior: null, novosQ: 0, novosS: 0, naoExplicada: null, alteradas: [] };
  const ka = chaves(anterior), prev = new Map(anterior.map((l, i) => [ka[i]!, l]));
  let novosQ = 0; const alteradas: Saldo["alteradas"] = [];
  chaves(atual).forEach((k, i) => {
    const l = atual[i]!, p = prev.get(k);
    if (l.encerrado && !p?.encerrado) novosQ += l.Q;
    else if (l.encerrado && p && Math.abs(l.Q - p.Q) > TOL_CALC) alteradas.push({ linha: l.linha, papel: l.papel, data: l.data, antes: p.Q, agora: l.Q });
  });
  const soma = (ls: LinhaGenial[]) => ls.reduce((s, l) => s + l.S, 0);
  const novosS = soma(atual) - soma(anterior);
  const ant = anterior.at(-1)?.R ?? 0;
  return { saldo, anterior: ant, novosQ, novosS, naoExplicada: saldo - (ant + novosQ - novosS), alteradas };
}

export interface Validacao { casamentos: Casamento[]; divergencias: Divergencia[]; lidas: number; saldo: Saldo }
export function validar(p: { linhas: LinhaGenial[]; selic: Selic; anterior: LinhaGenial[] | null; entradas: EntradaApp[]; eventos: EventoApp[]; contratosAbertos: Set<string>; feriados: Set<string>; ini: string; fim: string; dataDevolucao?: string }): Validacao {
  const div: Divergencia[] = [];
  const porLinha = new Map(p.linhas.map((l) => [l.linha, l]));
  for (const r of recalcular(p.linhas, p.selic)) {
    const l = porLinha.get(r.linha)!;
    if (r.difs.length && dentro(l.data, p.ini, p.fim)) div.push({ tipo: "Cálculo da Genial não confere", data: l.data, papel: l.papel, linha: l.linha, detalhe: r.difs.join("; ") });
  }
  const casamentos = casar(p.linhas, p.entradas, p.ini, p.fim);
  // Fallback: a line whose financial fails may still close at group level (operation date + ticker root).
  const grupos = new Map<string, { fin: number; app: number }>();
  for (const c of casamentos) if (c.estado === "Casado") {
    const k = `${c.linha!.data}|${raiz(c.linha!.papel)}`, g = grupos.get(k) ?? { fin: 0, app: 0 };
    g.fin += c.linha!.fin; g.app += finApp(c.entradas); grupos.set(k, g);
  }
  for (const c of casamentos) {
    if (c.estado === "Só na Genial") div.push({ tipo: "Só na Genial", data: c.linha!.data, papel: c.linha!.papel, linha: c.linha!.linha, detalhe: `${c.linha!.qtde} em ${c.linha!.data}, prazo ${c.linha!.prazo}d, financeiro ${c.linha!.fin.toFixed(2)}` });
    else if (c.estado === "Só no app") { const e = c.entradas[0]!; div.push({ tipo: p.dataDevolucao && e.data_operacao >= p.dataDevolucao ? "Aguardando próxima devolução" : "Só no app", data: e.data_operacao, papel: tickerBase(e.ativo), contratos: contratosDe(c.entradas), detalhe: `${e.qtd} em ${e.data_operacao}, vencimento ${e.vencimento} (${e.status})` }); }
    else {
      const l = c.linha!, ct = contratosDe(c.entradas), fa = finApp(c.entradas);
      const g = grupos.get(`${l.data}|${raiz(l.papel)}`)!;
      if (!financeiroConfere(l.fin, fa) && !financeiroConfere(g.fin, g.app)) div.push({ tipo: "Financeiro fora da tolerância", data: l.data, papel: l.papel, linha: l.linha, contratos: ct, detalhe: `Genial ${l.fin.toFixed(2)} × app ${fa.toFixed(2)} (qtd × preço à vista)` });
      const tApp = [...new Set(c.entradas.map((e) => tickerBase(e.ativo)))];
      if (tApp.some((t) => t !== tickerBase(l.papel))) div.push({ tipo: "Ticker diferente (app × Genial)", data: l.data, papel: l.papel, linha: l.linha, contratos: ct, detalhe: `${tApp.join("/")} × ${tickerBase(l.papel)}` });
    }
  }
  div.push(...conferirEventos(p.linhas, p.eventos, p.feriados, p.ini, p.fim), ...consistenciaEventos(p.eventos, p.contratosAbertos, p.ini, p.fim));
  const saldo = decomporSaldo(p.linhas, p.anterior);
  if (saldo.naoExplicada != null && Math.abs(saldo.naoExplicada) > TOL_CALC) {
    const u = p.linhas.at(-1)!;
    div.push({ tipo: "Saldo não explicado", data: u.data, papel: "—", detalhe: `Diferença de ${saldo.naoExplicada.toFixed(2)} no acumulado corretagem${saldo.alteradas.length ? `; ${saldo.alteradas.length} linha(s) já encerradas mudaram de valor a pagar` : ""}` });
  }
  return { casamentos, divergencias: div.sort((a, b) => b.data.localeCompare(a.data)), lidas: p.linhas.length, saldo };
}

export const periodoPadrao = (hojeISO: string) => { const [y, m] = hojeISO.split("-").map(Number) as [number, number]; const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 10); };
