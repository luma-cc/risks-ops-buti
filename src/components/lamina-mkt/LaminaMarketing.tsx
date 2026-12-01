import { Area, Bar, CartesianGrid, Cell, ComposedChart, Customized, Line, LineChart, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { avisoLegal, CONTATOS, NOMES_CURTOS } from "@/config/textosFixos";
import { COR, PALETA, blocosMarketing, corSetor, pct, pctDoCdi, benchmarkEhCdi, premiosExibidos, reais, separarTextos, valoresPerfil, valorPerfil, variantePagina1, layoutNatural, tituloPerformance, formatoEixoPerformance, amostrarIndices, tituloComposicao, pctComposicao, type LaminaMkt, type LinhaPerfil } from "@/lib/mkt";
import { ajustarPaginaMarketing } from "@/lib/mkt-layout";
import { RotulosConcentracao } from "@/components/lamina/RotulosConcentracao";
import { GraficoCascata } from "./GraficoCascata";
import GraficoIndicadores from "./GraficoIndicadores";

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const asset = (n: string) => `${import.meta.env.BASE_URL}assets/${n}`;
const W = 794;

function Pagina({ numero, children, empilhada = false, cascata = false, teto = false, faixas = false, natural = false }: { numero: 1 | 2; children: ReactNode; empilhada?: boolean; cascata?: boolean; teto?: boolean; faixas?: boolean; natural?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let ativo = true;
    const ajustar = () => { if (ativo) ajustarPaginaMarketing(el); };
    ajustar();
    void Promise.all([document.fonts.ready, ...[...el.querySelectorAll("img")].map((img) => img.decode().catch(() => {}))]).then(ajustar);
    return () => { ativo = false; };
  }, [children]);
  return <section ref={ref} className={`mkt-folha mkt-pagina${numero}${empilhada ? " mkt-empilhada" : ""}${cascata ? " mkt-com-cascata" : ""}${teto ? " mkt-perfil-teto" : ""}${faixas ? " mkt-duas-faixas" : ""}${natural ? " mkt-natural" : ""}`}>{children}</section>;
}

function Titulo({ children }: { children: ReactNode }) {
  return <h3 className="mkt-secao">{children}</h3>;
}

function NomeFundo({ l, uma }: { l: LaminaMkt; uma?: boolean }) {
  const [a, b] = NOMES_CURTOS[l.fundo.slug] ?? [l.fundo.aba, ""];
  return uma ? <p className="mkt-nome-1"><span>{a}</span> <b>{b}</b></p> : <p className="mkt-nome-2"><span>{a}</span><b>{b}</b></p>;
}

function Identificacao({ l }: { l: LaminaMkt }) {
  if (NOMES_CURTOS[l.fundo.slug]) return null;
  return <p className="mkt-identificacao">{[l.fundo.cnpj ? `CNPJ: ${l.fundo.cnpj}` : null, l.fundo.benchmark ? `Benchmark: ${l.fundo.benchmark}` : null].filter(Boolean).join(" | ")}</p>;
}

function LinhaRelatorio({ l }: { l: LaminaMkt }) {
  return <p className="mkt-relatorio">RELATÓRIO DE DESEMPENHO <span>|</span> {(l.competencia_texto ?? "").toUpperCase()}</p>;
}

function Rodape({ l, n }: { l: LaminaMkt; n: string }) {
  return (
    <div className="mkt-rodape">
      <div className="mkt-legal">
        <img src={asset("selo_anbima_gestao_recursos.jpg")} alt="Selo ANBIMA Gestão de Recursos" />
        <p>{avisoLegal(l.fundo.slug)}</p>
      </div>
      <div className="mkt-faixa">
        <img src={asset("rodape_degrade.svg")} alt="" />
        <span>{n}</span>
      </div>
    </div>
  );
}

/* ---------- Página 1 ---------- */
function TabelaAnual({ l }: { l: LaminaMkt }) {
  const r = l.rentabilidade_anual;
  if (!r?.anos?.length) return null;
  const parciais = l.rentabilidade_meta?.anos_parciais ?? {};
  const ehCdi = benchmarkEhCdi(l.fundo.benchmark);
  const fundo = ehCdi ? r.linhas[0] : undefined;
  const cdi = ehCdi ? r.linhas.find((ln) => ln.rotulo.trim().toUpperCase() === "CDI") : undefined;
  return (
    <table className="mkt-tab mkt-anual">
      <colgroup><col className="mkt-col-rotulo" />{r.anos.map((a) => <col key={a} className="mkt-col-mes" />)}</colgroup>
      <thead><tr><th />{r.anos.map((a) => <th key={a}>{a}{parciais[String(a)] ? "*" : ""}</th>)}</tr></thead>
      <tbody>
        {r.linhas.map((ln, i) => (
          <tr key={ln.rotulo} className={i === 0 ? "mkt-forte" : ""}><td>{ln.rotulo}</td>{r.anos.map((a) => <td key={a}>{pct(ln.valores?.[String(a)])}</td>)}</tr>
        ))}
        {cdi && fundo && <tr className="mkt-pct-cdi"><td>% do CDI</td>{r.anos.map((a) => <td key={a}>{pct(pctDoCdi(fundo.valores?.[String(a)], cdi.valores?.[String(a)]))}</td>)}</tr>}
      </tbody>
    </table>
  );
}

function TabelaMensal({ l }: { l: LaminaMkt }) {
  const anos = (l.rentabilidade_mensal ?? []).filter((a) => a.exibir_na_lamina);
  if (!anos.length) return null;
  return (
    <table className="mkt-tab mkt-mensal">
      <colgroup><col className="mkt-col-ano" /><col className="mkt-col-rot" />{MESES.map((m) => <col key={m} className="mkt-col-mes" />)}<col /><col /></colgroup>
      <thead><tr><th /><th />{MESES.map((m) => <th key={m}>{m}</th>)}<th className="mkt-dest">ANO</th><th className="mkt-dest">ACUM.</th></tr></thead>
      {anos.map((a) => {
        const base = Object.entries(a.linhas ?? {});
        const fundo = base[0]?.[1];
        const cdi = benchmarkEhCdi(l.fundo.benchmark) ? base.find(([rot]) => rot.trim().toUpperCase() === "CDI")?.[1] : undefined;
        const linhas = cdi && fundo
          ? [...base, ["% do CDI", { meses: MESES.map((_, m) => pctDoCdi(fundo.meses?.[m], cdi.meses?.[m])), ano: pctDoCdi(fundo.ano, cdi.ano), acumulado: pctDoCdi(fundo.acumulado, cdi.acumulado) }] as const]
          : base;
        return (
          <tbody key={a.ano} className="mkt-bloco">
            {linhas.map(([rot, v], i) => (
              <tr key={rot} className={i === 0 ? "mkt-forte" : ""}>
                {i === 0 && <td rowSpan={linhas.length} className="mkt-ano">{a.ano}</td>}
                <td className="mkt-rot">{rot}</td>
                {MESES.map((_, m) => <td key={m}>{pct(v.meses?.[m])}</td>)}
                <td className="mkt-dest">{pct(v.ano)}</td><td className="mkt-dest">{pct(v.acumulado)}</td>
              </tr>
            ))}
          </tbody>
        );
      })}
    </table>
  );
}

function Performance({ l }: { l: LaminaMkt }) {
  const g = l.grafico_performance;
  if (!g?.datas?.length) return null;
  const natural = layoutNatural(l);
  const idx = natural ? amostrarIndices(g.datas) : g.datas.map((_, i) => i);
  const pl = g.pl?.valores;
  const dados = idx.map((i) => {
    const p: Record<string, string | number | null> = { d: g.datas[i]! };
    g.series.forEach((s) => { p[s.nome] = s.valores[i] ?? null; });
    if (pl) p["__pl"] = pl[i] ?? null;
    return p;
  });
  const anos = [...new Set(g.datas.map((d) => d.slice(0, 4)))];
  const ticks = anos.flatMap((a) => { const d = dados.find((p) => String(p["d"]).startsWith(a)); return d ? [String(d["d"])] : []; }).filter((_, i, arr) => arr.length < 8 || i % 2 === 0);
  const cores = [COR.principal, COR.claro, COR.escuro, COR.medio];
  const fmtY = (v: number) => formatoEixoPerformance(g.tipo, v) ?? (g.tipo === "nivel" ? v.toFixed(2).replace(".", ",") : `${Math.round(v * 100)}%`);
  const fonte = natural ? 10 : 7;
  const eixoX = <XAxis dataKey="d" ticks={ticks} tickFormatter={(d: string) => d.slice(0, 4)} tick={{ fontSize: fonte, fill: COR.cinza }} axisLine={{ stroke: COR.grade }} tickLine={false} />;
  if (natural && pl) {
    return (
      <div className="mkt-performance-conteudo">
        <div className="mkt-legenda">
          {g.series.map((s, i) => <span key={s.nome}><i style={{ background: cores[i] }} className="mkt-traco" />{s.nome}</span>)}
          <span><i style={{ background: COR.gelo, border: `1px solid ${COR.medio}` }} className="mkt-quad" />Patrimônio (R$ milhões)</span>
        </div>
        <div className="mkt-grafico-performance mkt-grafico-cota-pl"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={dados} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={COR.grade} />
          {eixoX}
          <YAxis yAxisId="cota" tickFormatter={fmtY} domain={["auto", "auto"]} tick={{ fontSize: fonte, fill: COR.cinza }} axisLine={false} tickLine={false} width={44} />
          <YAxis yAxisId="pl" orientation="right" tickFormatter={(v: number) => (v / 1e6).toFixed(0)} domain={[0, "auto"]} tick={{ fontSize: fonte, fill: "#A6ADB8" }} axisLine={false} tickLine={false} width={34} />
          <Area yAxisId="pl" dataKey="__pl" stroke={COR.medio} fill={COR.gelo} strokeWidth={1} isAnimationActive={false} />
          {g.series.map((s, i) => <Line key={s.nome} yAxisId="cota" dataKey={s.nome} stroke={cores[i]} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false} />)}
        </ComposedChart></ResponsiveContainer></div>
        {g.nota && <p className="mkt-nota-grafico">{g.nota}</p>}
      </div>
    );
  }
  return (
    <div className="mkt-performance-conteudo">
      <div className="mkt-legenda">{g.series.map((s, i) => <span key={s.nome}><i style={{ background: cores[i] }} className="mkt-traco" />{s.nome}</span>)}</div>
      <div className="mkt-grafico-performance"><ResponsiveContainer width="100%" height="100%"><LineChart data={dados} margin={{ top: 6, right: 6, left: natural ? 0 : -8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={COR.grade} />
        {eixoX}
        <YAxis tickFormatter={fmtY} {...(natural ? { domain: ["auto", "auto"] as [string, string] } : {})} tick={{ fontSize: fonte, fill: COR.cinza }} axisLine={false} tickLine={false} width={natural ? 44 : 40} />
        {g.series.map((s, i) => <Line key={s.nome} dataKey={s.nome} stroke={cores[i]} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false} />)}
      </LineChart></ResponsiveContainer></div>
      {g.nota && <p className="mkt-nota-grafico">{g.nota}</p>}
      {l.fundo.morningstar_estrelas != null ? (
        <div className="mkt-morningstar"><img src={asset("morningstar.svg")} alt="Morningstar" /><span>{"★".repeat(l.fundo.morningstar_estrelas)}<em>{"★".repeat(5 - l.fundo.morningstar_estrelas)}</em></span><span className="mkt-morningstar-nota">²</span></div>
      ) : null}
    </div>
  );
}

const GRUPO: Record<string, number> = { meses_acima: 0, meses_abaixo: 0, maior_mensal: 1, menor_mensal: 1, vol_anual: 3 };
const grupoDe = (ln: LinhaPerfil | undefined) => (ln?.id && ln.id in GRUPO ? GRUPO[ln.id] : ln?.id?.startsWith("retorno") ? 2 : 3);
function Perfil({ l, empilhada = false, nota = true }: { l: LaminaMkt; empilhada?: boolean; nota?: boolean }) {
  const p = l.perfil_risco_retorno;
  if (!p) return null;
  const todas = [...(p.linhas ?? []).map((x) => ({ ...x, extra: false })), ...(p.extras ?? []).map((x) => ({ ...x, extra: true }))];
  const linhas = todas.filter((x) => x.id !== "patrimonio" && x.id !== "pl_medio_12m").map((x) => ({ ...valoresPerfil(x), extra: x.extra }));
  const card = todas.filter((x) => x.id === "patrimonio" || x.id === "pl_medio_12m");
  const temNota = linhas.some((x) => x.nota_ref);
  const grupo = (ln: (typeof linhas)[number] | undefined) => empilhada && ln?.extra ? 4 : grupoDe(ln);
  const tabela = <table className={`mkt-tab mkt-perfil${p.colunas.length > 2 ? " mkt-perfil-multi" : ""}`}>
        <thead><tr><th />{p.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {linhas.map((ln, i) => (
            <tr key={ln.rotulo} className={i > 0 && grupo(ln) !== grupo(linhas[i - 1]) ? "mkt-sep" : ""}>
              <td>{ln.rotulo}{ln.nota_ref ?? ""}</td>
              {p.colunas.map((c, j) => <td key={c}>{valorPerfil(ln, j === 0 ? ln.fundo : ln.por_benchmark?.[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>;
  return (
    <div className={empilhada ? "mkt-perfil-conteudo" : undefined}>
      {empilhada ? <div className="mkt-perfil-tabela">{tabela}</div> : tabela}
      {card.length > 0 && (
        <div className="mkt-card mkt-patrimonio">
          {card.map((c) => <Fragment key={c.rotulo}><span>{c.rotulo}</span><b>{reais(c.fundo)}</b></Fragment>)}
        </div>
      )}
      {nota && temNota && l.nota_metodologica && <p className="mkt-nota-metod">{l.nota_metodologica_marca ?? "*"} {l.nota_metodologica}</p>}
    </div>
  );
}

function Concentracao({ l }: { l: LaminaMkt }) {
  const c = l.concentracao_faixa_risco;
  if (!c?.faixas?.length) return null;
  const dados = c.faixas.map((f, i) => ({ f, p: c.participacao[i] ?? null, a: c.participacao_acumulada[i] ?? null }));
  return (
    <div className="mkt-concentracao-conteudo">
      <div className="mkt-legenda"><span><i className="mkt-quad" style={{ background: COR.escuro }} />Por faixa</span><span><i className="mkt-traco mkt-pont" />Acumulado</span></div>
      <div className="mkt-grafico-concentracao"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={dados} margin={{ top: 16, right: 14, left: 14, bottom: 0 }}>
        <XAxis dataKey="f" interval={0} tick={{ fontSize: 7, fill: COR.cinza }} axisLine={{ stroke: COR.grade }} tickLine={false} />
        <YAxis hide domain={[0, 1.08]} />
        <Bar dataKey="p" fill={COR.escuro} barSize={30} isAnimationActive={false}>
        </Bar>
        <Line dataKey="a" stroke={COR.medio} strokeDasharray="4 3" strokeWidth={1.3} dot={{ r: 2, fill: COR.medio }} isAnimationActive={false}>
        </Line>
        <Customized component={RotulosConcentracao} />
      </ComposedChart></ResponsiveContainer></div>
    </div>
  );
}

function Composicao({ l, empilhada = false }: { l: LaminaMkt; empilhada?: boolean }) {
  const c = l.composicao;
  if (!c?.itens?.length) return null;
  const itens = c.itens.filter((x) => x.participacao != null).map((x) => ({ ...x, v: x.participacao }));
  const natural = layoutNatural(l);
  const setores = l.fundo.slug === "fundamental-cic" || natural;
  const cores = itens.map((x, i) => (setores ? corSetor(x, i) : PALETA[i % PALETA.length]!));
  const legenda = setores ? itens : c.itens;
  return (
    <div className="mkt-composicao">
      <div className="mkt-grafico-composicao"><ResponsiveContainer width="100%" height="100%"><PieChart>
        <Pie data={itens} dataKey="v" nameKey="nome" innerRadius={empilhada ? "52%" : 34} outerRadius={empilhada ? "90%" : 60} startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={1.5} isAnimationActive={false}
          label={c.sem_legenda && !natural ? ({ value }: { value: number }) => pct(value, 1) : false} labelLine={false}>
          {itens.map((_, i) => <Cell key={i} fill={cores[i]} />)}
        </Pie>
      </PieChart></ResponsiveContainer></div>
      {(!c.sem_legenda || natural) && (
        <ul>{legenda.map((x, i) => <li key={x.nome}><i className="mkt-quad" style={{ background: setores ? cores[i] : PALETA[i % PALETA.length] }} /><span>{x.residuo ? "Outros" : x.nome}</span><b>{natural ? pctComposicao(x.participacao) : pct(x.participacao)}</b></li>)}</ul>
      )}
      {c.total_exposicao != null && <p className="mkt-nota-grafico">Exposição total: {pct(c.total_exposicao, 1)}</p>}
    </div>
  );
}

function Pagina1({ l }: { l: LaminaMkt }) {
  const notas = l.notas ?? [];
  const parciais = Object.entries(l.rentabilidade_meta?.anos_parciais ?? {});
  const blocos = blocosMarketing(l);
  const multiPerfil = (l.perfil_risco_retorno?.colunas.length ?? 0) > 2;
  const empilhada = variantePagina1(l) === "empilhada";
  const cascata = blocos.cascataMensal || blocos.cascata12m;
  const indicadores = blocos.indicadoresEstruturais ? l.indicadores_estruturais : null;
  const graficos = blocos.performance || blocos.concentracao || blocos.composicao || cascata || Boolean(indicadores);
  const natural = layoutNatural(l);
  const faixas = ["fundamental-cic", "long-biased-fia"].includes(l.fundo.slug) && Boolean(indicadores);
  const notasRodape = [...(faixas && l.nota_metodologica ? [`${l.nota_metodologica_marca ?? "*"} ${l.nota_metodologica}`] : []), ...notas.slice(1), ...(l.notas_evento ?? [])];
  const esquerdaFaixas = l.fundo.slug === "fundamental-cic" ? blocos.composicao : blocos.cascataMensal;
  return (
    <Pagina numero={1} empilhada={empilhada} cascata={cascata} teto={!faixas && (cascata || Boolean(indicadores) || natural)} faixas={faixas} natural={natural}>
      <header className="mkt-cab1" style={{ backgroundImage: `url(${asset("cabecalho_pagina1_fundo.svg")})` }}>
        <img src={asset("arcos_decorativos.svg")} alt="" className="mkt-arcos" />
        <img src={asset("butia_investimentos_negativo.svg")} alt="Butiá Investimentos" className="mkt-logo" />
        <div><NomeFundo l={l} /><Identificacao l={l} /></div>
      </header>
      <div className="mkt-corpo">
        <LinhaRelatorio l={l} />
        <div className="mkt-distribuicao">
        {blocos.rentabilidades && <div className="mkt-rentabilidades">
        <Titulo>RENTABILIDADES</Titulo>
        <TabelaAnual l={l} />
        {parciais.length > 0 && <p className="mkt-nota-tab">* {parciais.map(([a, d]) => `${a}: desde ${d}`).join("; ")}</p>}
        <TabelaMensal l={l} />
        {notas[0] && <p className="mkt-nota">{notas[0]}</p>}
        </div>}
        {!blocos.rentabilidades && notas[0] && <p className="mkt-nota">{notas[0]}</p>}
        {faixas && indicadores ? <div className="mkt-faixas">
          <div className={`mkt-faixa-superior${!esquerdaFaixas ? " mkt-faixa-sem-grafico" : ""}`}>
            {esquerdaFaixas && <div className="mkt-faixa-esquerda">
              {l.fundo.slug === "fundamental-cic" ? <><Titulo>EXPOSIÇÃO POR SETOR</Titulo><Composicao l={l} empilhada /></> : l.cascata?.mensal && <><Titulo>ATRIBUIÇÃO DE PERFORMANCE — MÊS</Titulo><div className="mkt-cascata-limitada" data-itens={l.cascata.mensal.itens.length + 1}><GraficoCascata janela={l.cascata.mensal} id={`${l.fundo.slug}-m`} /></div></>}
            </div>}
            {blocos.perfil && <div className="mkt-faixa-perfil"><Titulo>PERFIL RISCO × RETORNO</Titulo><Perfil l={l} empilhada nota={false} /></div>}
          </div>
          <div className="mkt-faixa-inferior"><Titulo>INDICADORES ESTRUTURAIS DA CARTEIRA</Titulo><GraficoIndicadores dados={indicadores} largo /></div>
        </div> : empilhada ? <div className={`mkt-grade-empilhada${!graficos ? " mkt-grade-so-perfil" : ""}`}>
          {graficos && <div className="mkt-coluna-graficos">
            {indicadores && <div className="mkt-grafico-bloco" data-grafico="indicadores"><Titulo>INDICADORES ESTRUTURAIS DA CARTEIRA</Titulo><GraficoIndicadores dados={indicadores} /></div>}
            {blocos.performance && <div className="mkt-grafico-bloco" data-grafico="performance"><Titulo>{natural ? tituloPerformance(l.grafico_performance?.tipo) : "PERFORMANCE"}</Titulo><Performance l={l} /></div>}
            {blocos.concentracao && <div className="mkt-grafico-bloco" data-grafico="concentracao"><Titulo>CONCENTRAÇÃO POR FAIXA DE RISCO¹</Titulo><Concentracao l={l} /></div>}
            {blocos.composicao && <div className="mkt-grafico-bloco" data-grafico="composicao"><Titulo>{natural ? tituloComposicao(l) : indicadores ? "EXPOSIÇÃO POR SETOR" : "COMPOSIÇÃO DO FUNDO¹"}</Titulo><Composicao l={l} empilhada /></div>}
            {blocos.cascataMensal && l.cascata?.mensal && <div className="mkt-grafico-bloco" data-grafico="cascata" data-itens={l.cascata.mensal.itens.length + 1}><Titulo>ATRIBUIÇÃO DE PERFORMANCE — MÊS</Titulo><GraficoCascata janela={l.cascata.mensal} id={`${l.fundo.slug}-m`} /></div>}
            {blocos.cascata12m && l.cascata?.["12m"] && <div className="mkt-grafico-bloco" data-grafico="cascata" data-itens={l.cascata["12m"].itens.length + 1}><Titulo>ATRIBUIÇÃO DE PERFORMANCE — 12 MESES</Titulo><GraficoCascata janela={l.cascata["12m"]} id={`${l.fundo.slug}-12`} /></div>}
          </div>}
          {blocos.perfil && <div className="mkt-coluna-perfil"><Titulo>PERFIL RISCO × RETORNO</Titulo><Perfil l={l} empilhada /></div>}
        </div> : <>
        {(blocos.performance || blocos.perfil) && <div className={`mkt-duas${!blocos.performance || !blocos.perfil ? " mkt-uma" : multiPerfil ? " mkt-performance-multi" : ""}`}>
          {blocos.performance && <div><Titulo>PERFORMANCE</Titulo><Performance l={l} /></div>}
          {blocos.perfil && <div><Titulo>PERFIL RISCO × RETORNO</Titulo><Perfil l={l} /></div>}
        </div>}
        {(blocos.concentracao || blocos.composicao) && (
          <div className={`mkt-duas${!blocos.concentracao || !blocos.composicao ? " mkt-uma" : ""}`}>
            {blocos.concentracao && <div><Titulo>CONCENTRAÇÃO POR FAIXA DE RISCO¹</Titulo><Concentracao l={l} /></div>}
            {blocos.composicao && <div><Titulo>COMPOSIÇÃO DO FUNDO¹</Titulo><Composicao l={l} /></div>}
          </div>
        )}
        </>}
        {notasRodape.length > 0 && <div className="mkt-notas">{notasRodape.map((n) => <p key={n}>{n}</p>)}</div>}
        </div>
      </div>
      <Rodape l={l} n="01" />
    </Pagina>
  );
}

/* ---------- Página 2 ---------- */
function Texto({ texto }: { texto: string }) {
  return (
    <div className="mkt-texto">
      {texto.split("\n").map((ln, i) => {
        const partes = ln.split(" | ");
        return (
          <p key={i}>
            {partes.map((p, j) => {
              const m = p.length < 90 ? p.match(/^([^:]{2,40}:)\s*(.+)$/) : null;
              return <Fragment key={j}>{j > 0 && " | "}{m ? <>{m[1]} <b>{m[2]}</b></> : p}</Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}

function EscalaRisco({ n }: { n: number }) {
  const op = [0.3, 0.48, 0.64, 0.8, 1];
  return (
    <div className="mkt-escala">
      <div className="mkt-escala-barras">
        {op.map((o, i) => (
          <div key={i} className={i + 1 === n ? "mkt-escala-sel" : ""}>
            <i style={{ background: COR.escuro, opacity: o }} />
            <span>{String(i + 1).padStart(2, "0")}</span>
          </div>
        ))}
      </div>
      <div className="mkt-escala-pontas"><span>Menor risco</span><span>Maior risco</span></div>
    </div>
  );
}

function Pagina2({ l }: { l: LaminaMkt }) {
  const { secoes, ir, alerta } = separarTextos(l.secoes_texto, l.destaque);
  const premios = premiosExibidos(l.fundo.premios);
  const [curto] = NOMES_CURTOS[l.fundo.slug] ?? [l.fundo.aba];
  const coluna = (lado: string) => secoes.filter((s) => s.lado === lado).map((s, indice) => {
    const risco = s.titulo.toUpperCase() === "RISCO";
    const temIR = ir && s.irAqui;
    if (risco && !s.texto && l.fundo.nivel_risco_1_a_5 == null) return null;
    return (
      <div key={`${s.titulo}-${indice}`} className="mkt-bloco-texto">
        {s.titulo.trim().toUpperCase() !== "I.R." && <h4>{s.titulo}</h4>}
        {s.texto && <Texto texto={s.texto} />}
        {temIR && ir && (
          <div className="mkt-ir">
            <h4>I.R.</h4>
            {ir.antes.filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}
            <table><tbody>{ir.tabela.map((r) => <tr key={r.item}><td>{r.item.split("").join("\u200C")} – {r.texto}</td><td>{r.pct}</td></tr>)}</tbody></table>
            {ir.depois.filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}
          </div>
        )}
        {risco && l.fundo.nivel_risco_1_a_5 != null ? <EscalaRisco n={l.fundo.nivel_risco_1_a_5} /> : null}
      </div>
    );
  });
  return (
    <Pagina numero={2}>
      <header className="mkt-cab2" style={{ backgroundImage: `url(${asset("cabecalho_pagina2_fundo.svg")})` }}>
        <img src={asset("butia_investimentos_negativo.svg")} alt="Butiá Investimentos" className="mkt-logo-p" />
        <div><NomeFundo l={l} uma /><Identificacao l={l} /></div>
      </header>
      <div className="mkt-corpo">
        <LinhaRelatorio l={l} />
        <div className="mkt-distribuicao">
        <div className="mkt-duas mkt-textos"><div>{coluna("esquerda")}</div><div>{coluna("direita")}</div></div>
        {alerta && <div className="mkt-alerta">{alerta}</div>}
        {premios.length > 0 && (
          <div className="mkt-premios">
            {premios.map((p, i) => (
              <div key={i} className="mkt-premio" style={{ backgroundImage: `url(${asset("card_premio_fundo.svg")})` }}>
                <b>{curto.toUpperCase()}</b>
                <span>{p.premio}</span>
                <small>{p.concedido_por}</small>
                <em>{p.data}</em>
              </div>
            ))}
          </div>
        )}
        <div className="mkt-contatos">{CONTATOS.map((c) => <div key={c.rotulo}><span>{c.rotulo}</span><b>{c.valor}</b></div>)}</div>
        </div>
      </div>
      <Rodape l={l} n="02" />
    </Pagina>
  );
}

/** Lâmina no modelo do marketing: páginas A4 com largura fixa de 794px. */
export function LaminaMarketing({ l, pagina }: { l: LaminaMkt; pagina?: 1 | 2 }) {
  return (
    <div className={`mkt${l.fundo.slug === "top-cp-cic" ? "" : " mkt-lote"}`} style={{ width: W }}>
      {pagina !== 2 && <Pagina1 l={l} />}
      {pagina !== 1 && <Pagina2 l={l} />}
    </div>
  );
}
export const LARGURA_MKT = W;
