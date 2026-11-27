/** Fit a waterfall category into one line without changing its row geometry. */
export function categoriaEmUmaLinha(nome: string, largura: number, medir: (texto: string) => number): string {
  if (medir(nome) <= largura) return nome;
  const caracteres = Array.from(nome);
  while (caracteres.length && medir(`${caracteres.join("").trimEnd()}…`) > largura) caracteres.pop();
  return `${caracteres.join("").trimEnd()}…`;
}