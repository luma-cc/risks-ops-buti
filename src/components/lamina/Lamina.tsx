import type { ReactNode } from "react";
import type { Lamina } from "@/lib/laminas";
import { MESES, fmtBRL, fmtPct, fmtPerfil, nomeFundo } from "@/lib/laminas";
import { GraficoPorPapel, TITULO_PADRAO } from "./Graficos";

function Bloco({ titulo, children, className = "" }: { titulo: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h3 className="lamina-titulo-bloco">{titulo.replace(/[\u200b¹]/g, "").trim()}</h3>
      {children}
    </section>
  );
}

function Folha({ numero, lamina, children }: { numero: string; lamina: Lamina; children: ReactNode }) {
  return (
    <article className="lamina-folha">
      <header className="lamina-cabecalho">
        <div className="flex items-center gap-3">
          <span className="lamina-logo">butiá</span>
          <span className="hidden text-xs uppercase tracking-[0.2em] text-primary-foreground/70 sm:inline">investimentos</span>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-[0.2em] text-primary-foreground/70">Relatório de desempenho</p>
          <p className="text-sm font-medium text-primary-foreground">{lamina.competencia_texto}</p>
        </div>
      </header>
      <div className="flex-1 space-y-6 px-5 py-6 sm:px-8">{children}</div>
      <footer className="lamina-rodape">
        <div className="space-y-2 px-5 pt-4 text-[9px] leading-snug text-muted-foreground sm:px-8">
          {lamina.avisos.map((a, i) => <p key={i} className="whitespace-pre-line">{a}</p>)}
        </div>
        <div className="lamina-faixa">
          <span>butiainvestimentos.com.br</span>
          <span className="font-display text-lg font-semibold">{numero}/02</span>
        </div>
      </footer>
    </article>
  );
}

function TabelaAnual({ l }: { l: Lamina }) {
  const anos = l.rentabilidade_anual?.anos ?? [];
  const linhas = l.rentabilidade_anual?.linhas ?? [];
  if (!anos.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="lamina-tabela">
        <thead><tr><th />{anos.map((a) => <th key={a}>{a}</th>)}</tr></thead>
        <tbody>
          {linhas.map((r) => (
            <tr key={r.rotulo}><td className="rotulo">{r.rotulo}</td>{anos.map((a) => <td key={a}>{fmtPct(r.valores?.[String(a)])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaMensal({ l }: { l: Lamina }) {
  const anos = (l.rentabilidade_mensal ?? []).filter((a) => a.exibir_na_lamina).sort((a, b) => b.ano - a.ano);
  if (!anos.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="lamina-tabela">
        <thead>
          <tr><th /><th />{MESES.map((m) => <th key={m}>{m}</th>)}<th>ANO</th><th>ACUM.</th></tr>
        </thead>
        <tbody>
          {anos.map((a) =>
            Object.entries(a.linhas).map(([rot, v], i, arr) => (
              <tr key={a.ano + rot} className={i === arr.length - 1 ? "fim-grupo" : ""}>
                {i === 0 && <td rowSpan={arr.length} className="ano">{a.ano}</td>}
                <td className="rotulo">{rot}</td>
                {v.meses.map((m, k) => <td key={k}>{fmtPct(m)}</td>)}
                <td className="destaque">{fmtPct(v.ano)}</td>
                <td className="destaque">{fmtPct(v.acumulado)}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

function Perfil({ l }: { l: Lamina }) {
  const p = l.perfil_risco_retorno;
  return (
    <div className="space-y-3">
      {p && p.linhas.length > 0 && (
        <table className="lamina-tabela">
          <thead><tr><th />{p.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {p.linhas.map((r) => (
              <tr key={r.rotulo}><td className="rotulo">{r.rotulo}</td>{p.colunas.map((c) => <td key={c}>{fmtPerfil(r.rotulo, r.valores?.[c])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      {l.patrimonio.map((pt) => (
        <div key={pt.rotulo} className="flex items-baseline justify-between rounded-md bg-secondary px-3 py-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">{pt.rotulo}</span>
          <span className="font-display text-sm font-semibold tabular-nums text-primary">{fmtBRL(pt.valor)}</span>
        </div>
      ))}
      {l.fundo.morningstar_estrelas != null && (
        <p className="text-xs text-muted-foreground">Morningstar: <span className="text-accent">{"★".repeat(l.fundo.morningstar_estrelas)}</span></p>
      )}
    </div>
  );
}

function EscalaRisco({ nivel }: { nivel: number | null }) {
  return (
    <div>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className={`flex h-9 flex-1 items-center justify-center rounded text-sm font-semibold ${n === nivel ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}>{n}</div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground"><span>Menor risco</span><span>Maior risco</span></div>
      {nivel == null && <p className="mt-2 text-[10px] text-warning-foreground">Nível de risco pendente de preenchimento.</p>}
    </div>
  );
}

export function LaminaView({ l, pagina }: { l: Lamina & { erros?: number; mfo?: boolean }; pagina?: 1 | 2 }) {
  const graficos = l.graficos;
  const esquerda = l.secoes_texto.filter((s) => s.lado !== "direita");
  const direita = l.secoes_texto.filter((s) => s.lado === "direita");
  return (
    <div className="space-y-10">
      {pagina !== 2 && <Folha numero="01" lamina={l}>
        <div>
          {(l.erros ?? 0) > 0 && (
            <p className="mb-3 rounded-md border border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">Esta lâmina tem {l.erros} erro(s) apontado(s) na extração. Conferir os dados antes de publicar.</p>
          )}
          {l.mfo && <span className="mb-2 inline-block rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-primary">Exclusivo MFO</span>}
          <p className="text-xs uppercase tracking-[0.2em] text-accent">{[l.fundo.cnpj && `CNPJ ${l.fundo.cnpj}`, l.fundo.benchmark && `Benchmark ${l.fundo.benchmark}`].filter(Boolean).join(" · ")}</p>
          <h1 className="font-display text-2xl font-semibold text-primary sm:text-3xl">{nomeFundo(l.fundo)}</h1>
        </div>

        <Bloco titulo="Rentabilidades">
          <div className="space-y-3"><TabelaAnual l={l} /><TabelaMensal l={l} /></div>
          {l.notas[0] && <p className="mt-2 whitespace-pre-line text-[10px] text-muted-foreground">{l.notas[0]}</p>}
        </Bloco>

        <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
          <div className="space-y-6">
            {graficos.filter((g) => ["performance", "volatilidade_historica", "atribuicao_performance"].includes(g.papel)).map((g, i) => (
              <Bloco key={i} titulo={g.titulo_na_aba || TITULO_PADRAO[g.papel] || ""}><GraficoPorPapel g={g} /></Bloco>
            ))}
          </div>
          <Bloco titulo="Perfil risco x retorno"><Perfil l={l} /></Bloco>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {graficos.filter((g) => ["concentracao_faixa_risco", "composicao", "concentracao_barras_empilhadas"].includes(g.papel)).map((g, i) => (
            <Bloco key={i} titulo={g.titulo_na_aba || TITULO_PADRAO[g.papel] || ""}><GraficoPorPapel g={g} /></Bloco>
          ))}
        </div>

        {l.notas.slice(1).map((n, i) => <p key={i} className="whitespace-pre-line text-[10px] text-muted-foreground">{n}</p>)}
      </Folha>}

      {pagina !== 1 && <Folha numero="02" lamina={l}>
        <div className="grid gap-6 md:grid-cols-2">
          {[esquerda, direita].map((col, c) => (
            <div key={c} className="space-y-5">
              {col.map((s, i) => (
                <Bloco key={i} titulo={s.titulo}><p className="whitespace-pre-line text-xs leading-relaxed text-foreground">{s.texto}</p></Bloco>
              ))}
              {c === 1 && <Bloco titulo="Escala de risco"><EscalaRisco nivel={l.fundo.nivel_risco_1_a_5} /></Bloco>}
            </div>
          ))}
        </div>
      </Folha>}
    </div>
  );
}
