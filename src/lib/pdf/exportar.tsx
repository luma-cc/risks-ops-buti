// Browser-only PDF export. Each sheet page is rendered off-screen in a fixed 794x1123 box,
// captured as JPEG (pixelRatio 3, quality 0.92) and placed full-bleed on an A4 page.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import type { QueryClient } from "@tanstack/react-query";
import { LaminaView } from "@/components/lamina/Lamina";
import { LaminaMarketing } from "@/components/lamina-mkt/LaminaMarketing";
import { FUNDOS_MODELO_MKT } from "@/config/textosFixos";
import type { LaminaMkt } from "@/lib/mkt";
import { ajustarPaginaMarketing, paginaMarketingCabe } from "@/lib/mkt-layout";
import { laminaQuery, type Lamina, type ManifestFundo } from "@/lib/laminas";
import { gerarEmSerie, nomePdf, nomeZip, type ResultadoZip } from "./nomes";

export const LARGURA = 794;
export const ALTURA = 1123;
/** Sheets are laid out at the on-screen width (900px, A4 ratio) then scaled into the fixed 794x1123 box. */
const LAYOUT_ANTIGO = 900;

export function enriquecer(l: Lamina, f: ManifestFundo) {
  return { ...l, fundo: { ...l.fundo, nome_oficial: l.fundo.nome_oficial || f.nome_oficial || null, benchmark: f.benchmark ?? "" }, erros: f.erros, mfo: f.mfo_exclusivo };
}

const quadro = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function graficosProntos(el: HTMLElement) {
  const fim = Date.now() + 5000;
  while (Date.now() < fim) {
    const wrappers = [...el.querySelectorAll<HTMLElement>(".recharts-responsive-container")];
    const ok = wrappers.every((w) => { const s = w.querySelector("svg"); return s && s.getBoundingClientRect().width > 0; });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

// Cross-origin font stylesheets can't be read by html-to-image; fetch them and inline the font files once.
let fontCss: Promise<string> | null = null;
async function blobParaDataUrl(b: Blob) {
  return new Promise<string>((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.onerror = j; fr.readAsDataURL(b); });
}
function cssDasFontes(): Promise<string> {
  fontCss ??= (async () => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis"]')];
    let css = "";
    for (const l of links) {
      let t = await (await fetch(l.href)).text();
      const urls = [...new Set([...t.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1] ?? "").filter(Boolean))];
      for (const u of urls) t = t.split(u).join(await blobParaDataUrl(await (await fetch(u)).blob()));
      css += t;
    }
    return css;
  })().catch((e) => { fontCss = null; throw e; });
  return fontCss;
}

async function capturarPagina(l: ReturnType<typeof enriquecer>, pagina: 1 | 2): Promise<string> {
  const { toJpeg } = await import("html-to-image");
  const palco = document.createElement("div");
  palco.setAttribute("aria-hidden", "true");
  Object.assign(palco.style, { position: "fixed", left: "-10000px", top: "0", pointerEvents: "none", zIndex: "-1" });
  const caixa = document.createElement("div");
  caixa.className = "lamina-captura";
  Object.assign(caixa.style, { width: `${LARGURA}px`, height: `${ALTURA}px`, overflow: "hidden", background: "var(--card)" });
  const mkt = FUNDOS_MODELO_MKT.includes(l.fundo.slug);
  const LAYOUT = mkt ? LARGURA : LAYOUT_ANTIGO;
  const interno = document.createElement("div");
  Object.assign(interno.style, { width: `${LAYOUT}px`, transformOrigin: "top left" });
  caixa.appendChild(interno); palco.appendChild(caixa); document.body.appendChild(palco);
  let erroRender: unknown = null;
  const root = createRoot(interno, { onUncaughtError: (e) => { erroRender = e; }, onCaughtError: (e) => { erroRender = e; } });
  try {
    flushSync(() => root.render(mkt ? <LaminaMarketing l={l as unknown as LaminaMkt} pagina={pagina} /> : <LaminaView l={l} pagina={pagina} />));
    if (erroRender || !interno.querySelector(".lamina-folha, .mkt-folha")) throw new Error(`Erro ao montar a lâmina: ${String(erroRender ?? "vazia")}`);
    const fontEmbedCSS = await cssDasFontes();
    await document.fonts.ready;
    await Promise.all([...interno.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
    for (const folha of interno.querySelectorAll<HTMLElement>(".mkt-folha")) ajustarPaginaMarketing(folha);
    await quadro(); await quadro();
    await graficosProntos(interno);
    await quadro();
    // Never cut regulatory text: shrink the whole page to fit if it overflows A4.
    for (const el of interno.querySelectorAll<HTMLElement>(".overflow-x-auto")) {
      if (el.scrollWidth > el.clientWidth + 1) console.info(`tabela larga ${el.scrollWidth}/${el.clientWidth}`);
      el.style.overflow = "visible";
    }
    await quadro();
    if (mkt) {
      for (const folha of interno.querySelectorAll<HTMLElement>(".mkt-folha")) {
        if (!paginaMarketingCabe(folha)) throw new Error("O conteúdo excede o A4 mesmo com texto de 7,5 pt. Revise a distribuição antes de exportar.");
      }
    }
    const h = interno.scrollHeight;
    const escala = Math.min(LARGURA / LAYOUT, ALTURA / h);
    const dx = (LARGURA - LAYOUT * escala) / 2;
    interno.style.transform = `translateX(${dx}px) scale(${escala})`;
    if (h * (LARGURA / LAYOUT) > ALTURA + 1) console.info(`Lâmina ${l.fundo.slug} p.${pagina} reduzida para caber no A4 (${h}px)`);
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--card").trim();
    return await toJpeg(caixa, { width: LARGURA, height: ALTURA, pixelRatio: 3, quality: 0.92, backgroundColor: bg ? `${bg}` : "#ffffff", cacheBust: false, fontEmbedCSS });
  } finally {
    root.unmount();
    palco.remove();
  }
}

export async function gerarPdfLamina(l: ReturnType<typeof enriquecer>): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  for (const p of [1, 2] as const) {
    const img = await capturarPagina(l, p);
    if (p === 2) pdf.addPage("a4", "portrait");
    pdf.addImage(img, "JPEG", 0, 0, 210, 297, undefined, "FAST");
  }
  return pdf.output("blob");
}

export async function pdfDoFundo(qc: QueryClient, f: ManifestFundo, comp: string) {
  const l = await qc.fetchQuery(laminaQuery(f.slug, comp));
  if (!l) throw new Error("Lâmina não encontrada neste mês");
  return { arquivo: nomePdf(f, comp), blob: await gerarPdfLamina(enriquecer(l, f)) };
}

export async function gerarZipGrupo(
  qc: QueryClient, fundos: ManifestFundo[], grupo: string, comp: string,
  nome: (f: ManifestFundo) => string, progresso: (feitos: number, total: number) => void,
  cancelado?: () => boolean,
): Promise<{ blob: Blob; arquivo: string; resultado: ResultadoZip }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const resultado = await gerarEmSerie(fundos, nome, (f) => pdfDoFundo(qc, f, comp), (a, b) => zip.file(a, b), progresso, cancelado);
  if (resultado.falhas.length) zip.file("erros.txt", resultado.falhas.map((x) => `${x.nome}: ${x.erro}`).join("\n"));
  const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
  return { blob, arquivo: nomeZip(grupo, comp), resultado };
}
