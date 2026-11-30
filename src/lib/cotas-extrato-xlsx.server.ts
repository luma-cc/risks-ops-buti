import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { linhasDoExtrato } from "./cotas-extrato";

// Uses OOXML in memory only; no Node filesystem or ExcelJS server dependency.
type Node = Record<string, unknown>;
const obj = (v: unknown): Node => v && typeof v === "object" && !Array.isArray(v) ? v as Node : {};
const arr = (v: unknown): unknown[] => v === undefined ? [] : Array.isArray(v) ? v : [v];
const text = (v: unknown): string => typeof v === "string" || typeof v === "number" ? String(v) : obj(v)["#text"] !== undefined ? text(obj(v)["#text"]) : arr(obj(v)["r"]).map((r) => text(obj(r)["t"])).join("");
export async function lerXlsxExtrato(bytes: Uint8Array, ativos: readonly string[]) {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: false });
  const xml = async (p: string) => { const f = zip.file(p); if (!f) return {}; const s = await f.async("string"); if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error("Extrato contém XML não permitido."); return obj(parser.parse(s)); };
  const shared = arr(obj((await xml("xl/sharedStrings.xml"))["sst"])["si"]).map((s) => { const n = obj(s); return n["t"] === undefined ? text(n) : text(n["t"]); });
  const styles = obj((await xml("xl/styles.xml"))["styleSheet"]);
  const formatos = new Map(arr(obj(styles["numFmts"])["numFmt"]).map((v) => [String(obj(v)["@_numFmtId"]), String(obj(v)["@_formatCode"])]));
  const xfs = arr(obj(styles["cellXfs"])["xf"]);
  const wb = obj((await xml("xl/workbook.xml"))["workbook"]);
  const epoch1904 = ["1", "true"].includes(String(obj(wb["workbookPr"])["@_date1904"]));
  const rels = arr(obj((await xml("xl/_rels/workbook.xml.rels"))["Relationships"])["Relationship"]);
  for (const sheet of arr(obj(wb["sheets"])["sheet"])) {
    const id = obj(sheet)["@_id"] ?? obj(sheet)["@_r:id"], rel = rels.map(obj).find((r) => r["@_Id"] === id);
    const target = String(rel?.["@_Target"] ?? "");
    if (!target || target.includes("..")) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const rows = arr(obj(obj((await xml(path))["worksheet"])["sheetData"])["row"]);
    const tabela = rows.map((r) => { const row: string[] = []; for (const cell of arr(obj(r)["c"])) {
      const c = obj(cell), ref = String(c["@_r"] ?? ""), letters = ref.replace(/\d/g, "");
      const index = [...letters].reduce((n,ch) => n*26+ch.charCodeAt(0)-64,0)-1;
      if (index < 0) continue;
      const raw = text(c["v"]), tipo = c["@_t"];
      let v = tipo === "s" ? shared[Number(raw)] ?? "" : tipo === "inlineStr" ? text(obj(c["is"])["t"] ?? c["is"]) : raw;
      const fmtId = String(obj(xfs[Number(c["@_s"] ?? 0)])["@_numFmtId"] ?? "0"), fmt = formatos.get(fmtId) ?? "";
      if (tipo !== "s" && tipo !== "inlineStr" && /^0+$/.test(fmt) && /^\d+$/.test(v)) v = v.padStart(fmt.length,"0");
      if (epoch1904 && tipo !== "s" && (Number(fmtId)>=14 && Number(fmtId)<=22 || /[dy]/i.test(fmt)) && /^\d+(\.\d+)?$/.test(v)) v = String(Number(v)+1462);
      row[index] = v;
    } return row; });
    try { return linhasDoExtrato(tabela,ativos); } catch (e) { if (e instanceof Error && e.message.includes("nove colunas")) continue; throw e; }
  }
  throw new Error("Nenhuma aba contém as colunas esperadas do extrato.");
}