import { downloadBlob } from "@/lib/download";
import type { Celula } from "@/lib/alocacao";

/** Plain sheet "Alocacao": no formulas, no styling (date cell gets dd/mm/yyyy only). */
export async function baixarBoleta(linhas: Celula[][], filename: string) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Alocacao");
  linhas.forEach((l) => ws.addRow(l.map((v) => v ?? undefined)));
  ws.getCell("A1").numFmt = "dd/mm/yyyy";
  const buf = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buf.byteLength); bytes.set(new Uint8Array(buf));
  downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}
