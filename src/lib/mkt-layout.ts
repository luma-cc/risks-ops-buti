/** A4 text sizing in CSS pixels (96 dpi): 9.5pt preferred, 7.5pt minimum. */
export const TEXTO_PREFERIDO = 9.5 * 96 / 72;
export const TEXTO_MINIMO = 7.5 * 96 / 72;

/** Internal overflows count too: a flexible grid alone can conceal an oversized table. */
export function paginaMarketingCabe(pagina: HTMLElement) {
  return [...pagina.querySelectorAll<HTMLElement>(".mkt-distribuicao, .mkt-coluna-graficos, .mkt-coluna-perfil, .mkt-perfil-tabela, .mkt-grafico-bloco")].every((el) => el.scrollHeight <= el.clientHeight + 2 && el.scrollWidth <= el.clientWidth + 2);
}

/** Fit natural table content first; then spend every remaining pixel on its rows. */
function ajustarPerfilEmpilhado(pagina: HTMLElement) {
  const tabela = pagina.querySelector<HTMLElement>(".mkt-perfil");
  const caixa = pagina.querySelector<HTMLElement>(".mkt-perfil-tabela");
  if (!tabela || !caixa) return;
  tabela.style.height = "auto";
  for (let fonte = 8.5 * 96 / 72; fonte >= TEXTO_MINIMO - 0.01; fonte -= 0.1) {
    pagina.style.setProperty("--mkt-perfil-fonte", `${Math.max(TEXTO_MINIMO, fonte)}px`);
    for (let padding = 6; padding >= 1.5; padding -= 0.5) {
      pagina.style.setProperty("--mkt-perfil-padding", `${padding}px`);
      pagina.style.setProperty("--mkt-perfil-grupo", `${Math.max(2, padding)}px`);
      if (tabela.offsetHeight <= caixa.clientHeight) {
        tabela.style.height = `${caixa.clientHeight}px`;
        return;
      }
    }
  }
  pagina.style.setProperty("--mkt-perfil-fonte", `${TEXTO_MINIMO}px`);
}

/** Measure actual content after fonts/images settle; keep every block in normal flow. */
export function ajustarPaginaMarketing(pagina: HTMLElement) {
  const corpo = pagina.querySelector<HTMLElement>(".mkt-distribuicao");
  if (!corpo) return;
  const texto = pagina.classList.contains("mkt-pagina2");
  pagina.style.setProperty("--mkt-texto-tamanho", `${TEXTO_PREFERIDO}px`);
  pagina.style.setProperty("--mkt-espaco-secao", "24px");
  pagina.style.setProperty("--mkt-densidade", "1");
  if (pagina.classList.contains("mkt-empilhada")) {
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