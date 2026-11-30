import { montarHistExcel, type FundoHist, type LinhaHist, type LinhaIndice } from "./cotas-historico";
import { downloadBlob } from "./download";

export async function baixarHistExcel(fundos: FundoHist[], hist: LinhaHist[], indices: LinhaIndice[], inicio: string, fim: string) {
  const { default: ExcelJS } = await import("exceljs");
  const modelo = montarHistExcel(fundos, hist, indices);
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("hist", { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
  for (const [i, valores] of modelo.linhas.entries()) {
    const row = sheet.addRow(valores);
    if (i < 3) row.font = { name: "Arial", size: 10, bold: true };
    if (i >= 3) {
      const data = valores[0];
      if (typeof data === "string") { row.getCell(1).value = new Date(`${data}T00:00:00Z`); row.getCell(1).numFmt = "yyyy-mm-dd"; }
      for (let col = 2; col <= valores.length; col++) row.getCell(col).numFmt = col > 8 && (col - 9) % 5 === 4 ? "0.0000000" : "#,##0.0000000";
    }
  }
  sheet.columns.forEach((col, i) => { col.width = i === 7 ? 3 : 18; });
  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer.byteLength); bytes.set(new Uint8Array(buffer));
  downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Hist_${inicio}_${fim}.xlsx`);
  return modelo.cnpjsAusentes;
}