import { downloadBlob } from "@/lib/download";
import type { AbaExcel } from "@/lib/atribuicao-excel";

/** Convert semantic theme colors for the XLSX format only, at click time. */
function corExcel(token: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1; canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar as cores do arquivo.");
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  ctx.fillRect(0, 0, 1, 1);
  return "FF" + [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function baixarExcelAtribuicao(abas: AbaExcel[], filename: string) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const azul = corExcel("--primary"), branco = corExcel("--card");
  for (const aba of abas) {
    const sheet = wb.addWorksheet(aba.nome, { views: [{ state: "frozen", ySplit: aba.cabecalho }] });
    sheet.columns = [{ width: 48 }, ...Array.from({ length: 5 }, () => ({ width: 16 }))];
    for (const linha of aba.linhas) {
      const row = sheet.addRow(linha.valores);
      row.font = { name: "Arial", size: 11 };
      row.alignment = { vertical: "middle", wrapText: true };
      if (["titulo", "subtitulo", "bloco", "nota"].includes(linha.tipo)) sheet.mergeCells(row.number, 1, row.number, 6);
      if (linha.tipo === "titulo") { row.font = { name: "Arial", size: 14, bold: true }; row.height = 26; }
      if (linha.tipo === "bloco") row.font = { name: "Arial", size: 11, bold: true };
      if (linha.tipo === "cabecalho") {
        row.height = 24;
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: azul } };
          cell.font = { name: "Arial", size: 11, bold: true, color: { argb: branco } };
        });
      }
      if (["categoria", "total", "benchmark"].includes(linha.tipo)) {
        for (let col = 2; col <= 6; col++) {
          const cell = row.getCell(col);
          cell.numFmt = "0.00%";
          cell.alignment = { horizontal: "right" };
        }
        if (linha.tipo === "total") {
          row.font = { name: "Arial", size: 11, bold: true };
          for (let col = 1; col <= 6; col++) row.getCell(col).border = { top: { style: "thin", color: { argb: azul } } };
        }
        if (linha.tipo === "benchmark") row.font = { name: "Arial", size: 11, italic: true };
      }
    }
  }
  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer));
  downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}