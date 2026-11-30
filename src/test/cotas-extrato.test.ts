import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { lerXlsxExtrato } from "@/lib/cotas-extrato-xlsx.server";
import { classificarLancamento, extratosRecentes, linhasDoExtrato, referenciaArquivo, resumoExtrato } from "@/lib/cotas-extrato";
import { ehDiaUtil, identificarFundo, linhasDia, statusFundo, type FundoCotas } from "@/lib/cotas-importacao";
import { ultimoDiaUtil } from "@/lib/cotas";
const cnpj = "07865739000105";
const header = ["Nome","Conta","Estrutura","CNPJ","Código CVM","Data","Lançamento","Financeiro","Saldo"];
const row = ["Vila","0000123","Fundo",cnpj,"123","27/11/2026","AQUISIÇÃO DE COTAS","-4000","1000"];
const fundo: FundoCotas = { id:"f",cod_carteira:"TOP_PREV_ICATU",cod_arquivo:"BUTIA TOP ICATU SEG PREV FIRF CP",cnpj,classificacao_cvm:"Renda fixa",excl:false,visao_butia:"Renda fixa",esperado_diario:true };
describe("Extrato de caixa", () => {
  it("mantém conta textual com zeros e CNPJ de 14 dígitos", () => { const l = linhasDoExtrato([header,[...row.slice(0,3),"7865739000105",...row.slice(4)]],[cnpj])[0]; expect(l?.conta).toBe("0000123"); expect(l?.cnpj).toBe(cnpj); expect(l?.financeiro).toBe("-4000"); expect(l?.data).toBe("2026-11-27"); });
  it("lê zeros da conta formatada em XLSX real", async () => { const w = new ExcelJS.Workbook(); const s = w.addWorksheet("Extrato"); s.addRow(header); s.addRow(["Vila",123,"Fundo",7865739000105,123,new Date("2026-11-27T00:00:00Z"),"Aquisição de cotas",-4000,1000]); s.getCell("B2").numFmt="0000000"; const l = (await lerXlsxExtrato(new Uint8Array(await w.xlsx.writeBuffer()),[cnpj]))[0]; expect(l?.conta).toBe("0000123"); expect(l?.data).toBe("2026-11-27"); expect(l?.cnpj).toBe(cnpj); expect(l?.financeiro).toBe("-4000"); });
  it("classifica sem caixa ou acentos", () => { expect(classificarLancamento("Crédito: aquisição de cotas")).toBe("Aplicação"); expect(classificarLancamento("resgate de COTAS")).toBe("Resgate"); expect(classificarLancamento("Taxa administrativa")).toBe("Outros"); });
  it("lê namespaces e títulos do relatório real do SharePoint", async () => { const w = new ExcelJS.Workbook(), s = w.addWorksheet("Dados"); s.addRow(["Nome da classe/subclasse","Conta da classe/subclasse","Estrutura do fundo","CNPJ da classe","Código CVM","Data","Lançamento","Financeiro (R$)","Saldo (R$)"]); s.addRow(row); const z = await JSZip.loadAsync(await w.xlsx.writeBuffer()); for (const path of ["xl/workbook.xml","xl/worksheets/sheet1.xml","xl/sharedStrings.xml","xl/styles.xml"]) { const f = z.file(path); if (!f) continue; let xml = await f.async("string"); xml = xml.replace(/<(\/?)([A-Za-z][\w]*)(?=[\s/>])/g,"<$1x:$2").replace(/xmlns="/g,'xmlns:x="'); z.file(path,xml); } const l = (await lerXlsxExtrato(await z.generateAsync({type:"uint8array"}),[cnpj]))[0]; expect(l?.conta).toBe("0000123"); expect(l?.financeiro).toBe("-4000"); });
  it("ignora CNPJ fora do cadastro ativo", () => expect(linhasDoExtrato([header,row],[])).toEqual([]));
  it("datas vêm das linhas, não da pasta", () => { const rows = linhasDoExtrato([header,row,[...row.slice(0,5),"26/11/2026",...row.slice(6)],[...row.slice(0,5),"25/11/2026",...row.slice(6)]],[cnpj]); expect(rows.map((r) => r.data)).toEqual(["2026-11-27","2026-11-26","2026-11-25"]); });
  it("carimbo do nome vence modificação e fallback usa modificação", () => { expect(referenciaArquivo("CaixaExtrato_20261130082238.xlsx","2026-12-01T00:00:00Z")).toBe("2026-11-30T11:22:38.000Z"); expect(referenciaArquivo("CaixaExtrato.xlsx","2026-11-29T20:00:00Z")).toBe("2026-11-29T20:00:00.000Z"); });
  it("arquivo mais recente vence por CNPJ/data sem combinar linhas antigas", () => { const b = { cnpj,data:"2026-11-27",arquivo:"a.xlsx",pasta:"27",referencia:"2026-11-27T00:00:00Z",linhas:linhasDoExtrato([header,row],[cnpj]) }; const novo = { ...b,arquivo:"b.xlsx",pasta:"30",referencia:"2026-11-30T00:00:00Z" }; expect(extratosRecentes([novo,b])).toEqual([novo]); expect(extratosRecentes([b,novo])).toEqual([novo]); expect(resumoExtrato(novo)).toEqual({aplicacoes:-4000,resgates:0,outros:0,saldo:1000,quantidade:1}); });
});
describe("Calendário e fundos ativos", () => {
  it("feriado não gera Pendente", () => { expect(ehDiaUtil("2026-11-20",["2026-11-20"])).toBe(false); expect(statusFundo(fundo,"2026-11-20",undefined,["2026-11-20"])).toBe("Sem expediente"); expect(ultimoDiaUtil("2026-11-23",["2026-11-20"])).toBe("2026-11-19"); });
  it("nome e extensão ignoram caixa", () => expect(identificarFundo("top_prev_icatu.XML",[fundo])).toEqual(fundo));
  it("fundos sem cod_arquivo ficam ocultos e não importam", () => { const inativo = { ...fundo,cod_arquivo:"" }; expect(linhasDia([inativo],[],"2026-11-27","Todas")).toEqual([]); expect(identificarFundo("TOP_PREV_ICATU.xml",[inativo])).toBeUndefined(); });
});