import { downloadBlob } from "@/lib/download";
import type { TabelaExcel } from "@/lib/termos";

const FMT = { brl: '"R$" #,##0.00', qtd: "#,##0", preco: "#,##0.00", preco4: "#,##0.0000", data: "dd/mm/yyyy" } as const;
const isoParaData = (s: unknown) => {
  const m = typeof s === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : null;
};

export async function baixarExcelTermos(t: TabelaExcel, filename: string) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(t.nome, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = t.colunas.map((c) => ({ header: c.titulo, width: Math.max(12, c.titulo.length + 4) }));
  const head = ws.getRow(1);
  head.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2A55" } }; });
  for (const l of t.linhas) {
    const row = ws.addRow(l.map((v, i) => (t.colunas[i]?.tipo === "data" ? isoParaData(v) : v)));
    row.font = { name: "Arial" };
    t.colunas.forEach((c, i) => { if (c.tipo !== "texto") row.getCell(i + 1).numFmt = FMT[c.tipo]; });
  }
  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer));
  downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}
