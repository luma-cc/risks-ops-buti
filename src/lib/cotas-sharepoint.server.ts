// Server-only SharePoint access through the Lovable connector gateway. Never logs file content.
import { CAMPOS_CABECALHO, SITE_COTAS, lerCabecalhoXml, normalizarNome, segmentosPasta, type CabecalhoCotas } from "./cotas";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_sharepoint";

export class ErroCotas extends Error {}

function cabecalhos() {
  const a = process.env["LOVABLE_API_KEY"], b = process.env["MICROSOFT_SHAREPOINT_API_KEY"];
  if (!a || !b) throw new ErroCotas("A conexão com o SharePoint não está configurada neste projeto.");
  return { Authorization: `Bearer ${a}`, "X-Connection-Api-Key": b };
}

async function graph<T>(caminho: string): Promise<{ ok: true; dados: T } | { ok: false; status: number }> {
  const r = await fetch(`${GATEWAY}${caminho}`, { headers: cabecalhos() });
  if (r.ok) return { ok: true, dados: (await r.json()) as T };
  const corpo = await r.text();
  console.error(`SharePoint ${r.status} em ${caminho.split("?")[0]}: ${corpo.slice(0, 300)}`);
  if (r.status === 401) throw new ErroCotas("A conexão com o SharePoint expirou. Peça para reconectar a conexão do SharePoint no Lovable.");
  if (r.status === 403) throw new ErroCotas("A conexão do SharePoint não tem permissão para ler este site ou pasta.");
  if (r.status === 404) return { ok: false, status: 404 };
  throw new ErroCotas(`O SharePoint não respondeu como esperado (código ${r.status}). Tente de novo em instantes.`);
}

interface Item { id: string; name: string; size?: number; lastModifiedDateTime?: string; folder?: unknown; file?: unknown; "@microsoft.graph.downloadUrl"?: string }

async function acharSite(): Promise<{ id: string } | { candidatos: string[] }> {
  const alvo = normalizarNome(SITE_COTAS);
  const tokens = alvo.split(" ");
  const termos = [SITE_COTAS, "OPERACOES", "Operações", "Butiá"];
  const vistos = new Map<string, string>();
  for (const t of termos) {
    const r = await graph<{ value: { id: string; displayName?: string; name?: string }[] }>(`/sites?search=${encodeURIComponent(t)}&$select=id,displayName,name`);
    if (!r.ok) continue;
    for (const s of r.dados.value) {
      const nome = s.displayName ?? s.name ?? "";
      vistos.set(s.id, nome);
      if (normalizarNome(nome) === alvo) return { id: s.id };
    }
  }
  for (const [id, nome] of vistos) if (tokens.every((k) => normalizarNome(nome).includes(k))) return { id };
  return { candidatos: [...new Set(vistos.values())].sort() };
}

const listar = async (base: string) => {
  const r = await graph<{ value: Item[] }>(`${base}/children?$select=id,name,size,lastModifiedDateTime,folder,file&$top=999`);
  return r.ok ? r.dados.value : [];
};

export type ResultadoListagem =
  | { ok: true; caminho: string; arquivos: { codigo: string; tamanho: number; modificado: string }[] }
  | { ok: false; motivo: string; chegouAte: string[]; nomesEncontrados: string[] };

const fmtSP = (iso?: string) => iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" }).format(new Date(iso)) : "—";

/** Walks site → Reportes/Cotas/AAAA/MM/DD and lists .xml files. */
async function abrirPasta(data: string) {
  const site = await acharSite();
  if (!("id" in site)) return { erro: { ok: false as const, motivo: `Site "${SITE_COTAS}" não encontrado.`, chegouAte: [], nomesEncontrados: site.candidatos } };
  let base = `/sites/${site.id}/drive/root`;
  const chegou = [SITE_COTAS];
  for (const seg of segmentosPasta(data)) {
    const filhos = await listar(base);
    const achado = filhos.find((f) => f.folder && normalizarNome(f.name) === normalizarNome(seg));
    if (!achado) return { erro: { ok: false as const, motivo: `A pasta "${seg}" não existe em ${chegou.join(" / ")}.`, chegouAte: chegou, nomesEncontrados: filhos.map((f) => f.name).sort() } };
    base = `/sites/${site.id}/drive/items/${achado.id}`;
    chegou.push(achado.name);
  }
  return { base, chegou };
}

export async function listarCarteirasDia(data: string): Promise<ResultadoListagem> {
  const p = await abrirPasta(data);
  if ("erro" in p && p.erro) return p.erro;
  const { base, chegou } = p as { base: string; chegou: string[] };
  const arquivos = (await listar(base))
    .filter((f) => f.file && /\.xml$/i.test(f.name))
    .map((f) => ({ codigo: f.name.replace(/\.xml$/i, ""), tamanho: f.size ?? 0, modificado: fmtSP(f.lastModifiedDateTime) }))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
  return { ok: true, caminho: chegou.join(" / "), arquivos };
}

export async function lerCabecalhoCarteira(data: string, codigo: string): Promise<CabecalhoCotas> {
  const p = await abrirPasta(data);
  if ("erro" in p && p.erro) throw new ErroCotas(p.erro.motivo);
  const { base } = p as { base: string };
  const item = (await listar(base)).find((f) => f.file && f.name.toLowerCase() === `${codigo.toLowerCase()}.xml`);
  if (!item) throw new ErroCotas(`O arquivo ${codigo}.xml não existe na pasta do dia.`);
  const det = await graph<Item>(`${base.replace(/\/items\/[^/]+$/, "")}/items/${item.id}`);
  const url = det.ok ? det.dados["@microsoft.graph.downloadUrl"] : undefined;
  if (!url) throw new ErroCotas("Não foi possível baixar o arquivo do SharePoint.");
  const r = await fetch(url);
  if (!r.ok) throw new ErroCotas("Não foi possível baixar o arquivo do SharePoint.");
  const cab = lerCabecalhoXml(new Uint8Array(await r.arrayBuffer()));
  return Object.fromEntries(CAMPOS_CABECALHO.map((c) => [c, cab[c]])) as CabecalhoCotas;
}
