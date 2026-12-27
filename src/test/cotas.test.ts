import { describe, it, expect } from "vitest";
import { codigoValido, dataValida, caminhoPasta, lerCabecalhoXml, ultimoDiaUtil, brParaIso, emailCotasValido, origemConvite, ORIGENS_CONVITE, TAMANHO_MAX_XML, BASE64_MAX_XML } from "@/lib/cotas";

describe("validação da data", () => {
  it("aceita AAAA-MM-DD real", () => expect(dataValida("2026-11-27")).toBe(true));
  it("recusa formato errado e datas inexistentes", () => {
    for (const d of ["27/11/2026", "2026-2-1", "2026-02-30", "2026-13-01", "../2026", ""]) expect(dataValida(d)).toBe(false);
  });
  it("converte dd/mm/aaaa", () => { expect(brParaIso("05/01/2026")).toBe("2026-01-05"); expect(brParaIso("31/02/2026")).toBeNull(); });
  it("último dia útil pula fim de semana", () => { expect(ultimoDiaUtil("2026-11-30")).toBe("2026-11-27"); expect(ultimoDiaUtil("2026-12-02")).toBe("2026-12-01"); });
});

describe("validação do código", () => {
  it("aceita letras, números, _ e -", () => expect(codigoValido("TOP_CP-RF2")).toBe(true));
  it("recusa caminhos e caracteres extras", () => {
    for (const c of ["../x", "a/b", "a.xml", "a b", "", "a\\b"]) expect(codigoValido(c)).toBe(false);
  });
});

describe("caminho da pasta", () => {
  it("monta Reportes/Cotas/AAAA/MM/DD com zeros", () => expect(caminhoPasta("2026-03-05")).toBe("Reportes/Cotas/2026/03/05"));
  it("recusa data inválida", () => expect(() => caminhoPasta("2026-3-5")).toThrow());
});

describe("e-mail autorizado", () => {
  it("só o domínio da Butiá", () => {
    expect(emailCotasValido("Ana.Souza@butiainvestimentos.com.br")).toBe(true);
    expect(emailCotasValido("ana@gmail.com")).toBe(false);
    expect(emailCotasValido("ana@butiainvestimentos.com.br.evil.com")).toBe(false);
  });
});

describe("leitura do cabeçalho", () => {
  const xml = `<?xml version="1.0" encoding="ISO-8859-1"?><arquivoposicao_4_01><fundo><header>
<isin>BRX</isin><cnpj>12345678000199</cnpj><nome>BUTIÁ TOP CRÉDITO PRIVADO FIC</nome><dtposicao>20261127</dtposicao>
<valorcota>1.23456789</valorcota><quantidade>1000.5</quantidade><patliq>1234567.89</patliq><valorativos>1300000.00</valorativos>
<valorreceber>10.00</valorreceber><valorpagar>65432.11</valorpagar><vlcotasemitir>0.00</vlcotasemitir><vlcotasresgatar>500.00</vlcotasresgatar>
</header><titpublico><isin>SECRETO</isin><nome>NAO_DEVE_APARECER</nome></titpublico></fundo></arquivoposicao_4_01>`;
  const bytes = Uint8Array.from([...xml].map((ch) => ch.charCodeAt(0))); // ISO-8859-1: 1 byte per char
  const c = lerCabecalhoXml(bytes);
  it("decodifica acentos em ISO-8859-1", () => expect(c.nome).toBe("BUTIÁ TOP CRÉDITO PRIVADO FIC"));
  it("lê os campos pedidos", () => {
    expect(c).toMatchObject({ cnpj: "12345678000199", dtposicao: "20261127", valorcota: "1.23456789", quantidade: "1000.5", patliq: "1234567.89", valorativos: "1300000.00", valorreceber: "10.00", valorpagar: "65432.11", vlcotasemitir: "0.00", vlcotasresgatar: "500.00" });
  });
  it("devolve só os 11 campos, nada das posições", () => {
    expect(Object.keys(c)).toHaveLength(11);
    expect(JSON.stringify(c)).not.toContain("NAO_DEVE_APARECER");
  });
});

describe("segurança do convite e do XML manual", () => {
  it("convite só aponta para o próprio app", () => {
    expect(origemConvite(ORIGENS_CONVITE[1])).toBe(ORIGENS_CONVITE[1]);
    for (const o of ["https://evil.example", "https://ops-and-risks.lovable.app.evil.example", "", null, undefined]) expect(origemConvite(o)).toBe("https://ops-and-risks.lovable.app");
  });
  it("XML manual limitado a 5 MB", () => { expect(TAMANHO_MAX_XML).toBe(5242880); expect(BASE64_MAX_XML).toBe(6990508); });
});
