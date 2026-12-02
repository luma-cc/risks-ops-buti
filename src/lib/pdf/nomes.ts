import type { ManifestFundo } from "@/lib/laminas";
import { nomeCurto } from "@/lib/visoes";

type FundoNome = Pick<ManifestFundo, "slug" | "nome_interno" | "nome_oficial"> & { mfo_exclusivo?: boolean };
/** "Lâmina - [Butiá ]<nome exibido>_AAAA-MM": "Butiá" only for non-exclusive funds (support "excl." = Sim → mfo_exclusivo). */
export const tituloPdf = (fundo: FundoNome, comp: string) =>
  `Lâmina - ${fundo.mfo_exclusivo ? "" : "Butiá "}${nomeCurto(fundo)}_${comp}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "");
export const nomePdf = (fundo: FundoNome, comp: string) => `${tituloPdf(fundo, comp)}.pdf`;
export const nomeZip = (visao: string, comp: string) => `Laminas_${visao}_${comp}.zip`;

export interface ResultadoZip { ok: string[]; falhas: { nome: string; erro: string }[] }

/** Runs each job in sequence; one failure never stops the others. */
export async function gerarEmSerie<T>(
  itens: T[],
  nome: (t: T) => string,
  gerar: (t: T) => Promise<{ arquivo: string; blob: Blob }>,
  adicionar: (arquivo: string, blob: Blob) => void,
  progresso?: (feitos: number, total: number) => void,
  cancelado?: () => boolean,
): Promise<ResultadoZip> {
  const r: ResultadoZip = { ok: [], falhas: [] };
  for (const [i, item] of itens.entries()) {
    if (cancelado?.()) break;
    try {
      const { arquivo, blob } = await gerar(item);
      adicionar(arquivo, blob);
      r.ok.push(nome(item));
    } catch (e) {
      console.error("Falha ao gerar PDF", nome(item), e);
      r.falhas.push({ nome: nome(item), erro: e instanceof Error ? e.message : String(e) });
    }
    progresso?.(i + 1, itens.length);
  }
  return r;
}
