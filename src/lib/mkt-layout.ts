/** A4 text sizing in CSS pixels (96 dpi): 9.5pt preferred, 7.5pt minimum. */
export const TEXTO_PREFERIDO = 9.5 * 96 / 72;
export const TEXTO_MINIMO = 7.5 * 96 / 72;

type BlocoGrafico = { peso: number; minimo: number };
/** Preserve the requested shares where possible; drawing-area minima take precedence. */
export function alturasGraficosEmpilhados(altura: number, blocos: BlocoGrafico[]): number[] {
  const alturas = blocos.map(() => 0);
  let disponivel = altura;
  let livres = blocos.map((_, i) => i);
  while (livres.length) {
    const peso = livres.reduce((s, i) => s + (blocos[i]?.peso ?? 0), 0);
    const fixos = livres.filter((i) => disponivel * (blocos[i]?.peso ?? 0) / peso < (blocos[i]?.minimo ?? 0));
    if (!fixos.length) {
      for (const i of livres) alturas[i] = disponivel * (blocos[i]?.peso ?? 0) / peso;
      break;
    }
    for (const i of fixos) {
      alturas[i] = blocos[i]?.minimo ?? 0;
      disponivel -= alturas[i] ?? 0;
    }
    livres = livres.filter((i) => !fixos.includes(i));
  }
  return alturas;
}

function ajustarGraficosEmpilhados(pagina: HTMLElement) {
  const coluna = pagina.querySelector<HTMLElement>(".mkt-coluna-graficos");
  if (!coluna) return;
  const blocos = [...coluna.querySelectorAll<HTMLElement>(".mkt-grafico-bloco")];
  const escala = pagina.getBoundingClientRect().width / pagina.offsetWidth;
  const pesos: Record<string, number> = { performance: .38, concentracao: .30, composicao: .32 };
  const regras = blocos.map((bloco) => {
    if (bloco.dataset['grafico'] === "indicadores") {
      // Preserve the approved waterfall allocation: 200px drawing + measured heading + 6px axis.
      const temCascata = blocos.some((b) => b.dataset['grafico'] === "cascata");
      const grafico = bloco.querySelector<HTMLElement>(".mkt-grafico-indicadores");
      const extra = (bloco.getBoundingClientRect().height - (grafico?.getBoundingClientRect().height ?? 0)) / escala;
      return { peso: temCascata ? 0 : 1, minimo: 200 + Math.round(extra) + 6 };
    }
    const grafico = bloco.querySelector<HTMLElement>(".mkt-grafico-performance, .mkt-grafico-concentracao, .mkt-grafico-cascata");
    const extra = (bloco.getBoundingClientRect().height - (grafico?.getBoundingClientRect().height ?? 0)) / escala;
    // Waterfalls share their height by item count (Total included).
    const peso = bloco.dataset['grafico'] === "cascata" ? Number(bloco.dataset['itens'] ?? 1) : pesos[bloco.dataset['grafico'] ?? ''] ?? 1;
    return { peso, minimo: grafico ? 150 + extra : 50 };
  });
  const altura = coluna.clientHeight - parseFloat(getComputedStyle(coluna).gap) * Math.max(0, blocos.length - 1);
  const alturas = alturasGraficosEmpilhados(altura, regras);
  blocos.forEach((bloco, i) => { bloco.style.flex = `0 0 ${alturas[i] ?? 0}px`; });
  pagina.style.setProperty("--mkt-legenda-fonte", "10px");
  const composicao = pagina.querySelector<HTMLElement>(".mkt-composicao");
  const rosca = composicao?.querySelector<HTMLElement>(".mkt-grafico-composicao");
  const legenda = composicao?.querySelector<HTMLElement>("ul");
  if (!composicao || !rosca || !legenda) return;
  // Measure complete name/value pairs, including swatches and gaps, at the minimum font.
  const larguraLegenda = Math.max(...[...legenda.querySelectorAll("li")].map((li) => {
    const textos = [...li.querySelectorAll("span, b")];
    const larguraTexto = textos.reduce((s, el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return s + range.getBoundingClientRect().width / escala;
    }, 0);
    return Math.ceil(larguraTexto) + 7 + 8;
  }), 0);
  const larguraRosca = Math.max(0, Math.min(90, composicao.clientWidth - larguraLegenda - 8));
  rosca.style.width = `${larguraRosca}px`;
  rosca.style.height = `${Math.min(larguraRosca, composicao.clientHeight * .85, 140)}px`;
}

/** Internal overflows count too: a flexible grid alone can conceal an oversized table. */
export function paginaMarketingCabe(pagina: HTMLElement) {
  return [...pagina.querySelectorAll<HTMLElement>(".mkt-distribuicao, .mkt-coluna-graficos, .mkt-coluna-perfil, .mkt-perfil-tabela, .mkt-grafico-bloco, .mkt-faixas, .mkt-faixa-superior, .mkt-faixa-inferior")].every((el) => el.scrollHeight <= el.clientHeight + 2 && el.scrollWidth <= el.clientWidth + 2);
}

/** Fit natural table content first; then spend every remaining pixel on its rows. */
/** Natural profile row height in the approved Top CP sheet (18px) x 1.25. */
export const TETO_LINHA_PERFIL_PX = 18 * 1.25;
/** Two-band sheets reserve drawing height, not including heading and axes. */
export const DESENHO_INDICADORES_MIN_PX = 190;
export const DESENHO_INDICADORES_MAX_PX = 230;
/** Accepted floor when band 1 leaves too little height (indicators are the only block that yields). */
export const DESENHO_INDICADORES_PISO_PX = 90;
/** Priority: header/returns fixed > band 1 natural > indicators (190-230px drawing); leftover stays blank. */
export function alturasFaixas(alturaUtil: number, alturaNatural: number, extraIndicadores: number) {
  const desenho = Math.max(DESENHO_INDICADORES_MIN_PX, Math.min(DESENHO_INDICADORES_MAX_PX, alturaUtil - alturaNatural - extraIndicadores - 12));
  return { superior: alturaNatural, desenho };
}
export const alturaCascataLimitada = (itens: number) => Math.min(330, Math.max(150, itens * 30));

function ajustarFaixas(pagina: HTMLElement) {
  const faixas = pagina.querySelector<HTMLElement>(".mkt-faixas");
  const superior = pagina.querySelector<HTMLElement>(".mkt-faixa-superior");
  const inferior = pagina.querySelector<HTMLElement>(".mkt-faixa-inferior");
  const perfil = pagina.querySelector<HTMLElement>(".mkt-faixa-perfil");
  const grafico = inferior?.querySelector<HTMLElement>(".mkt-grafico-indicadores");
  const cascata = pagina.querySelector<HTMLElement>(".mkt-cascata-limitada");
  if (!faixas || !superior || !inferior || !grafico) return;
  if (cascata) cascata.style.height = `${alturaCascataLimitada(Number(cascata.dataset['itens'] ?? 0))}px`;
  superior.style.height = "auto";
  const natural = Math.max(perfil?.offsetHeight ?? 0, pagina.querySelector<HTMLElement>(".mkt-faixa-esquerda")?.offsetHeight ?? 0);
  const extra = inferior.offsetHeight - grafico.offsetHeight + 20;
  const alturas = alturasFaixas(faixas.clientHeight, natural, extra);
  superior.style.height = `${alturas.superior}px`;
  grafico.style.height = `${alturas.desenho + 20}px`;
  grafico.style.flex = "0 0 auto";
  // Never overlap the footer: if band 1 at natural size leaves too little, the shortfall comes only from the indicators.
  const falta = faixas.scrollHeight - faixas.clientHeight;
  if (falta > 0) grafico.style.height = `${Math.max(DESENHO_INDICADORES_PISO_PX, alturas.desenho - falta) + 20}px`;
}

function ajustarPerfilEmpilhado(pagina: HTMLElement) {
  return ajustarPerfilComTeto(pagina, TETO_LINHA_PERFIL_PX);
}

function ajustarPerfilComTeto(pagina: HTMLElement, teto: number) {
  const tabela = pagina.querySelector<HTMLElement>(".mkt-perfil");
  const caixa = pagina.querySelector<HTMLElement>(".mkt-perfil-tabela");
  if (!tabela || !caixa) return;
  tabela.style.height = "auto";
  caixa.style.flex = "";
  const cascata = pagina.classList.contains("mkt-perfil-teto");
  // Capped sheets (waterfall/indicators) keep the approved Top CP profile font (base 7.5px); only row spacing adapts.
  const inicio = cascata ? 7.5 : 8.5 * 96 / 72;
  const minimo = cascata ? 7.5 : TEXTO_MINIMO;
  for (let fonte = inicio; fonte >= minimo - 0.01; fonte -= 0.1) {
    pagina.style.setProperty("--mkt-perfil-fonte", `${Math.max(minimo, fonte)}px`);
    for (let padding = cascata ? 7 : 6; padding >= 1.5; padding -= 0.5) {
      pagina.style.setProperty("--mkt-perfil-padding", `${padding}px`);
      pagina.style.setProperty("--mkt-perfil-grupo", `${Math.max(2, padding)}px`);
      if (tabela.offsetHeight <= caixa.clientHeight) {
        if (cascata) {
          // Rows never stretch: cap each at 1.25x the natural Top CP row; leftover space stays blank at the bottom.
          const comuns = () => [...tabela.querySelectorAll<HTMLElement>("tbody tr:not(.mkt-sep)")];
          const media = () => comuns().reduce((s, r) => s + r.offsetHeight, 0) / Math.max(1, comuns().length);
          pagina.style.setProperty("--mkt-perfil-grupo", "5px");
          for (let p = padding; p >= 0.5 && media() > teto; p -= 0.25) pagina.style.setProperty("--mkt-perfil-padding", `${p}px`);
          caixa.style.flex = "0 0 auto";
          return;
        }
        tabela.style.height = `${caixa.clientHeight}px`;
        return;
      }
    }
  }
  pagina.style.setProperty("--mkt-perfil-fonte", `${minimo}px`);
}
/** Measure actual content after fonts/images settle; keep every block in normal flow. */
export function ajustarPaginaMarketing(pagina: HTMLElement) {
  const corpo = pagina.querySelector<HTMLElement>(".mkt-distribuicao");
  if (!corpo) return;
  const texto = pagina.classList.contains("mkt-pagina2");
  pagina.style.setProperty("--mkt-texto-tamanho", `${TEXTO_PREFERIDO}px`);
  pagina.style.setProperty("--mkt-espaco-secao", "24px");
  pagina.style.setProperty("--mkt-densidade", "1");
  if (pagina.classList.contains("mkt-duas-faixas")) {
    ajustarFaixas(pagina);
    return;
  }
  if (pagina.classList.contains("mkt-empilhada")) {
    // Natural sheets keep every chart at its CSS height; blank space at the column end is accepted.
    if (!pagina.classList.contains("mkt-natural")) ajustarGraficosEmpilhados(pagina);
    ajustarPerfilEmpilhado(pagina);
    return;
  }
  if (texto) {
    for (let tamanho = TEXTO_PREFERIDO; tamanho >= TEXTO_MINIMO; tamanho -= 0.1) {
      pagina.style.setProperty("--mkt-texto-tamanho", `${Math.max(TEXTO_MINIMO, tamanho)}px`);
      pagina.style.setProperty("--mkt-espaco-secao", `${20 + 4 * (tamanho - TEXTO_MINIMO) / (TEXTO_PREFERIDO - TEXTO_MINIMO)}px`);
      for (let d = 1; d >= 0.75; d -= 0.025) {
        pagina.style.setProperty("--mkt-densidade", `${d}`);
        if (corpo.scrollHeight <= corpo.clientHeight + 1) return;
      }
    }
    pagina.style.setProperty("--mkt-texto-tamanho", `${TEXTO_MINIMO}px`);
  }
  const minimoDensidade = pagina.closest(".mkt-lote") ? 0.15 : 0.4;
  for (let d = 1; d >= minimoDensidade; d -= 0.025) {
    pagina.style.setProperty("--mkt-densidade", `${d}`);
    if (corpo.scrollHeight <= corpo.clientHeight + 1) return;
  }
}