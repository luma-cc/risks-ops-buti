import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type { Celula, Grade } from "./cotas-mrd";

// In-memory OOXML reader returning cached values only (formulas are never evaluated).
type Node = Record<string, unknown>;
const obj = (v: unknown): Node => v && typeof v === "object" && !Array.isArray(v) ? v as Node : {};
const arr = (v: unknown): unknown[] => v === undefined ? [] : Array.isArray(v) ? v : [v];
const text = (v: unknown): string => typeof v === "string" || typeof v === "number" ? String(v) : obj(v)["#text"] !== undefined ? text(obj(v)["#text"]) : arr(obj(v)["r"]).map((r) => text(obj(r)["t"])).join("");

export async function lerAbasXlsx(bytes: Uint8Array, nomes: readonly string[]): Promise<Map<string, Grade>> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: false });
  const xml = async (p: string) => { const f = zip.file(p); if (!f) return {}; const s = await f.async("string"); if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error("Planilha contém XML não permitido."); return obj(parser.parse(s)); };
  const shared = arr(obj((await xml("xl/sharedStrings.xml"))["sst"])["si"]).map((s) => { const n = obj(s); return n["t"] === undefined ? text(n) : text(n["t"]); });
  const wb = obj((await xml("xl/workbook.xml"))["workbook"]);
  const epoch1904 = ["1", "true"].includes(String(obj(wb["workbookPr"])["@_date1904"]));
  const rels = arr(obj((await xml("xl/_rels/workbook.xml.rels"))["Relationships"])["Relationship"]).map(obj);
  if (epoch1904) throw new Error("Planilha com calendário 1904 não é suportada.");
  const alvo = new Set(nomes.map((n) => n.toLowerCase()));
  const out = new Map<string, Grade>();
  for (const sheet of arr(obj(wb["sheets"])["sheet"]).map(obj)) {
    const nome = String(sheet["@_name"] ?? "").trim().toLowerCase();
    if (!alvo.has(nome)) continue;
    const id = sheet["@_id"] ?? sheet["@_r:id"], target = String(rels.find((r) => r["@_Id"] === id)?.["@_Target"] ?? "");
    if (!target || target.includes("..")) continue;
    const rows = arr(obj(obj((await xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`))["worksheet"])["sheetData"])["row"]);
    const grade: Grade = [];
    for (const r of rows.map(obj)) {
      const linha: Celula[] = [];
      for (const c of arr(r["c"]).map(obj)) {
        const letras = String(c["@_r"] ?? "").replace(/\d/g, "");
        const idx = [...letras].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        if (idx < 0) continue;
        const t = String(c["@_t"] ?? "n"), temV = c["v"] !== undefined, raw = text(c["v"]);
        let cel: Celula;
        if (t === "s") cel = { v: shared[Number(raw)] ?? "", t: "s" };
        else if (t === "inlineStr") cel = { v: text(obj(c["is"])["t"] ?? c["is"]), t: "s" };
        else if (t === "str") cel = { v: raw, t: "s" };
        else if (t === "e") cel = { v: raw || "#ERRO", t: "e" };
        else if (t === "b") cel = { v: raw, t: "b" };
        else cel = temV && raw.trim() !== "" ? { v: raw, t: "n" } : { v: "", t: "vazio" };
        linha[idx] = cel;
      }
      const n = Number(r["@_r"] ?? grade.length + 1) - 1;
      grade[n >= 0 ? n : grade.length] = linha;
    }
    for (let i = 0; i < grade.length; i++) grade[i] ??= [];
    out.set(nome, grade);
  }
  return out;
}
