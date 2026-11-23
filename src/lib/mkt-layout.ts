/** A4 text sizing in CSS pixels (96 dpi): 9.5pt preferred, 7.5pt minimum. */
export const TEXTO_PREFERIDO = 9.5 * 96 / 72;
export const TEXTO_MINIMO = 7.5 * 96 / 72;

/** Measure actual content after fonts/images settle; keep every block in normal flow. */
export function ajustarPaginaMarketing(pagina: HTMLElement) {
  const corpo = pagina.querySelector<HTMLElement>(".mkt-distribuicao");
  if (!corpo) return;
  const texto = pagina.classList.contains("mkt-pagina2");
  pagina.style.setProperty("--mkt-texto-tamanho", `${TEXTO_PREFERIDO}px`);
  pagina.style.setProperty("--mkt-espaco-secao", "24px");
  pagina.style.setProperty("--mkt-densidade", "1");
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