/** Decimal-return ticks on a round percentage scale, always including zero. */
export function escalaCascata(valores: readonly number[]) {
  const min = Math.min(0, ...valores), max = Math.max(0, ...valores);
  const amplitude = max - min;
  const alvo = (amplitude || 0.01) / 5;
  const potencia = 10 ** Math.floor(Math.log10(alvo));
  const passo = ([1, 2, 2.5, 5, 10].find((v) => v * potencia >= alvo) ?? 10) * potencia;
  const inferior = Math.floor(min / passo) - 1;
  const superior = Math.ceil(max / passo) + 1;
  const ticks = Array.from({ length: superior - inferior + 1 }, (_, i) => Number(((inferior + i) * passo).toPrecision(12)));
  return { ticks, domain: [inferior * passo, superior * passo] as [number, number] };
}

/** Keep the entire category name, balancing its words across at most two lines. */
export function quebrarCategoria(nome: string): string[] {
  if (nome.length <= 16) return [nome];
  const palavras = nome.split(" ");
  let linhas = [nome];
  let largura = Infinity;
  for (let i = 1; i < palavras.length; i++) {
    const tentativa = [palavras.slice(0, i).join(" "), palavras.slice(i).join(" ")];
    const maior = Math.max(...tentativa.map((t) => t.length));
    if (maior < largura) { linhas = tentativa; largura = maior; }
  }
  return linhas;
}