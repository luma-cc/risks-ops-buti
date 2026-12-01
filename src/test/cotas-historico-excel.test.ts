import { expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { baixarHistExcel } from "@/lib/cotas-historico-excel";
import { downloadBlob } from "@/lib/download";
vi.mock("@/lib/download", () => ({ downloadBlob: vi.fn() }));
it("gera um XLSX hist com dados numéricos, datas, CNPJ textual e posições nulas", async () => {
  const ausentes = await baixarHistExcel([
    { cod_carteira: "PLUS_CP_RF", cnpj: "40897658000162", visao_butia: "Renda fixa", ativo: true },
    { cod_carteira: "Vila_FIM_CP", cnpj: "07865739000105", visao_butia: "MFO", ativo: true },
  ], [{ data: "2026-11-26", cod_carteira: "PLUS_CP_RF", captacao: 500, resgate: 200, pl: 1000, qtd_cotas: null, cota: 1.1234567, origem: "carga Excel", xml_versao: null }], [{ data: "2026-11-26", cdi: 10, ibovespa: null, ida_ipca_infra: null, ima_geral: null, ima_b_5: null, ipca: null }], "2026-11-01", "2026-11-26");
  const chamada = vi.mocked(downloadBlob).mock.calls[0];
  if (!chamada) throw new Error("Download não gerado.");
  const [blob, nome] = chamada;
  expect(nome).toBe("Hist_2026-11-01_2026-11-26.xlsx");
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => { if (reader.result instanceof ArrayBuffer) resolve(reader.result); else reject(new Error("Blob inválido")); }; reader.onerror = reject; reader.readAsArrayBuffer(blob);
  });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes);
  const hist = wb.getWorksheet("hist");
  if (!hist) throw new Error("Aba hist ausente.");
  expect(wb.worksheets).toHaveLength(1);
  expect(hist.getCell("I1").value).toBe("40897658000162");
  expect(hist.getCell(1, 104).value).toBe("07865739000105");
  expect(hist.getCell("I2").value).toBe("PLUS_CP_RF");
  expect(hist.getCell("I4").value).toBe(500);
  expect(hist.getCell("J4").value).toBe(200);
  expect(hist.getCell("K4").value).toBe(1000);
  expect(hist.getCell("L4").value).toBeNull();
  expect(hist.getCell("M4").value).toBe(1.1234567);
  expect(hist.getCell("H4").value).toBeNull();
  expect(hist.getCell("B4").value).toBe(10);
  expect((hist.getCell("A4").value as Date).toISOString()).toBe("2026-11-26T00:00:00.000Z");
  expect(ausentes).toContain("Multicap_FIA");
});