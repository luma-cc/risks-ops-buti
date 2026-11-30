// Server-only, read-only SharePoint access through the Lovable connector gateway. Never logs file content.
// Path: tenant root site → document library BIBLIOTECA_COTAS → Reportes/Cotas/AAAA/MM/DD.
import { BIBLIOTECA_COTAS, CAMPOS_CABECALHO, lerCabecalhoXml, normalizarNome, segmentosPasta, type CabecalhoCotas } from "./cotas";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_sharepoint";
const GRAPH = "https://graph.microsoft.com/v1.0";

export class ErroCotas extends Error {}

function cabecalhos() {
  const a = process.env["LOVABLE_API_KEY"], b = process.env["MICROSOFT_SHAREPOINT_API_KEY"];
  if (!a || !b) throw new ErroCotas("A conexão com o SharePoint não está configurada neste projeto.");
  return { Authorization: `Bearer ${a}`, "X-Connection-Api-Key": b };
}

export interface ErroMs { status: number; codigo: string; mensagem: string }
type Resp<T> = { ok: true; dados: T } | { ok: false; erro: ErroMs };

async function graph<T>(caminho: string): Promise<Resp<T>> {
  const r = await fetch(`${GATEWAY}${caminho}`, { headers: cabecalhos() });
  if (r.ok) return { ok: true, dados: (await r.json()) as T };
  const corpo = await r.text();
  console.error(`SharePoint ${r.status} em ${caminho.split("?")[0]}: ${corpo.slice(0, 300)}`);
  let codigo = `HTTP ${r.status}`, mensagem = corpo.slice(0, 300);
  try {
    const j = JSON.parse(corpo) as { error?: { code?: string; message?: string } | string; message?: string };
    if (typeof j.error === "object" && j.error) { codigo = j.error.code ?? codigo; mensagem = j.error.message ?? mensagem; }
    else if (typeof j.error === "string") { codigo = j.error; mensagem = j.message ?? mensagem; }
  } catch { /* corpo não-JSON */ }
  return { ok: false, erro: { status: r.status, codigo, mensagem } };
}

interface Item { id: string; name: string; size?: number; lastModifiedDateTime?: string; folder?: unknown; file?: unknown }

/** Lists every child (follows pagination). */
async function listarTudo(caminho: string): Promise<Resp<Item[]>> {
  const itens: Item[] = [];
  let prox: string | undefined = `${caminho}?$select=id,name,size,lastModifiedDateTime,folder,file&$top=999`;
  while (prox) {
    const r: Resp<{ value: Item[]; "@odata.nextLink"?: string }> = await graph(prox);
    if (!r.ok) return r;
    itens.push(...r.dados.value);
    const n: string | undefined = r.dados["@odata.nextLink"];
    prox = n?.startsWith(GRAPH) ? n.slice(GRAPH.length) : undefined;
  }
  return { ok: true, dados: itens };
}

export type Passo =
  | { ok: true; detalhe: string }
  | { ok: false; erro: ErroMs | null; mensagem: string };

export interface ResultadoListagem {
  site: Passo | null;
  biblioteca: Passo | null;
  /** Library names the connected account sees on the root site (shown on any error). */
  bibliotecasVisiveis: string[];
  pasta: Passo | null;
  arquivos: { codigo: string; tamanho: number; modificado: string }[];
  itens: { nome: string; modificado: string; arquivo: boolean }[];
}

const fmtSP = (iso?: string) => iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" }).format(new Date(iso)) : "—";
const caminhoDrive = (driveId: string, data: string) => `/drives/${encodeURIComponent(driveId)}/root:/${segmentosPasta(data).map(encodeURIComponent).join("/")}:`;

async function abrir(data: string): Promise<{ r: ResultadoListagem; driveId?: string }> {
  const r: ResultadoListagem = { site: null, biblioteca: null, pasta: null, bibliotecasVisiveis: [], arquivos: [], itens: [] };
  const site = await graph<{ id: string; webUrl?: string; displayName?: string }>(`/sites/root?$select=id,webUrl,displayName`);
  if (!site.ok) { r.site = { ok: false, erro: site.erro, mensagem: "Não foi possível abrir o site raiz do SharePoint." }; return { r }; }
  r.site = { ok: true, detalhe: site.dados.webUrl ?? site.dados.displayName ?? "site raiz" };

  const drives = await graph<{ value: { id: string; name: string; webUrl?: string }[] }>(`/sites/root/drives?$select=id,name,webUrl`);
  if (!drives.ok) { r.biblioteca = { ok: false, erro: drives.erro, mensagem: "Não foi possível listar as bibliotecas do site raiz." }; return { r }; }
  const nomes = drives.dados.value.map((d) => d.name).sort((a, b) => a.localeCompare(b, "pt-BR"));
  r.bibliotecasVisiveis = nomes;
  const alvo = normalizarNome(BIBLIOTECA_COTAS);
  const drive = drives.dados.value.find((d) => normalizarNome(d.name) === alvo)
    ?? drives.dados.value.find((d) => d.webUrl && normalizarNome(decodeURIComponent(d.webUrl.split("/").pop() ?? "")) === alvo);
  if (!drive) { r.biblioteca = { ok: false, erro: null, mensagem: `A biblioteca "${BIBLIOTECA_COTAS}" não aparece para esta conta.` }; return { r }; }
  r.biblioteca = { ok: true, detalhe: drive.webUrl ?? drive.name };
  return { r, driveId: drive.id };
}

export async function listarCarteirasDia(data: string): Promise<ResultadoListagem> {
  const { r, driveId } = await abrir(data);
  if (!driveId) return r;
  const filhos = await listarTudo(`${caminhoDrive(driveId, data)}/children`);
  const caminho = segmentosPasta(data).join("/");
  if (!filhos.ok) {
    r.pasta = { ok: false, erro: filhos.erro, mensagem: filhos.erro.status === 404 ? `A pasta ${caminho} não existe na biblioteca ${BIBLIOTECA_COTAS}.` : `Não foi possível abrir a pasta ${caminho}.` };
    return r;
  }
  r.itens = filhos.dados.map((f) => ({ nome: f.name, modificado: f.lastModifiedDateTime ?? "", arquivo: !!f.file }));
  r.arquivos = filhos.dados
    .filter((f) => f.file && /\.xml$/i.test(f.name))
    .map((f) => ({ codigo: f.name.replace(/\.xml$/i, ""), tamanho: f.size ?? 0, modificado: fmtSP(f.lastModifiedDateTime) }))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
  r.pasta = { ok: true, detalhe: `${BIBLIOTECA_COTAS}/${caminho} · ${filhos.dados.length} item(ns), ${r.arquivos.length} .xml` };
  return r;
}

export async function lerCabecalhoCarteira(data: string, codigo: string): Promise<CabecalhoCotas> {
  const cab = lerCabecalhoXml(await baixarXmlCarteira(data, codigo));
  return Object.fromEntries(CAMPOS_CABECALHO.map((c) => [c, cab[c]])) as CabecalhoCotas;
}

/** Original bytes stay server-side and are persisted privately by the import service. */
export async function baixarXmlCarteira(data: string, codigo: string): Promise<Uint8Array> {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(codigo)) throw new ErroCotas("Código de carteira inválido.");
  const listagem = await listarCarteirasDia(data);
  const nome = listagem.itens.find((f) => f.arquivo && f.nome.toLowerCase() === `${codigo}.xml`.toLowerCase())?.nome;
  if (!nome) throw new ErroCotas(`O arquivo ${codigo}.xml não existe na pasta do dia.`);
  return baixarArquivoCarteira(data, nome);
}

export async function baixarArquivoCarteira(data: string, arquivo: string): Promise<Uint8Array> {
  if (!/^[^/\\\x00-\x1f]{1,240}\.(xml|xlsx)$/i.test(arquivo) || arquivo.includes("..")) throw new ErroCotas("Nome de arquivo inválido.");
  const { r, driveId } = await abrir(data);
  if (!driveId) throw new ErroCotas(r.site?.ok === false ? r.site.mensagem : r.biblioteca?.ok === false ? r.biblioteca.mensagem : "SharePoint indisponível.");
  // codigo is validated to [A-Za-z0-9_-], so the file stays inside the day folder.
  const url = `${GATEWAY}${caminhoDrive(driveId, data).slice(0, -1)}/${encodeURIComponent(arquivo)}:/content`;
  const resp = await fetch(url, { headers: cabecalhos() });
  if (!resp.ok) { const corpo = await resp.text(); console.error(`SharePoint ${resp.status} ao baixar arquivo: ${corpo.slice(0,300)}`); throw new ErroCotas(`Não foi possível baixar ${arquivo} do SharePoint (${resp.status}): ${corpo.slice(0,300)}`); }
  return new Uint8Array(await resp.arrayBuffer());
}
