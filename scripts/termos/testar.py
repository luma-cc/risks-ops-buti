"""Testes do motor de Termos (sintéticos + identidades sobre os arquivos reais). Rodar da raiz: python scripts/termos/testar.py"""
import csv, datetime as dt, glob, json, os, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from motor import Motor
from comum import base_mais_recente, ler_corretoras
import alocacao as al

H = ["Número do Contrato", "Conta", "Ativo", "Lado", "Dt Vencimento", "Preço", "Valor", "Qtd Atual", "Corretora Executora"]
EH = ["id_entrada", "fonte", "data_operacao", "vencimento", "prazo", "conta", "fundo", "corretora", "ativo", "qtd", "preco_termo", "preco_spot", "id_ordem", "valor_termo", "carrego_hist", "resultado_hist",
      "repasse_corretora", "financeiro_saida", "antecipou_hist", "data_antecipacao_hist", "chave"]
LH = ["data", "tipo", "conta", "fundo", "corretora", "ativo", "vencimento", "qtd", "qtd_anterior", "qtd_atual", "valor", "contrato", "id_entrada", "fonte"]
AH = ["Pregão", "Ativo", "Lado", "Preço", "Quantidade", "Market Abbreviation", "Corretora Exec", "Dias p/venc. Termo", "Data de Liquidação", "Id Ordem"]
ok = 0


def check(cond, msg):
    global ok
    if not cond: print("FALHOU:", msg); sys.exit(1)
    ok += 1


def w(path, head, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        c = csv.writer(f); c.writerow(head); c.writerows(rows)


def adm(raiz, data, linhas):
    w(f"{raiz}/adm/{data}.csv", H, [[n, 235318, a, "Venda", v, p, round(p * q, 2), q, cr] for (n, a, v, p, q, cr) in linhas])


def rodar(raiz):
    m = Motor(raiz, base_mais_recente()); m.rodar(); return m


def sintetico():
    raiz = tempfile.mkdtemp()
    w(f"{raiz}/base/entradas.csv", EH, [])
    w(f"{raiz}/base/eventos_legado.csv", LH, [])
    # 25/11 (qua) -> 26/11 (qui) -> 30/11 (seg; 27/11 sem arquivo)
    base = [(1, "AAAA3T", "27/11/2026", 10.0, 100, 120), (2, "BBBB3T", "30/12/2026", 5.0, 1000, 120), (3, "CCCC3T", "30/12/2026", 2.0, 500, 120), (4, "DDDD3T", "30/12/2026", 3.0, 300, 120)]
    adm(raiz, "2026-11-25", base)
    adm(raiz, "2026-11-26", base)
    adm(raiz, "2026-11-30", [(2, "BBBB3T", "30/12/2026", 5.0, 400, 120), (3, "CCCC3T", "30/12/2026", 2.0, 500, 120), (5, "EEEE3T", "30/12/2026", 7.0, 50, 107)])
    m = rodar(raiz); ev = {e["contrato"]: e for e in m.eventos}
    check(ev["1"]["tipo"] == "Vencimento" and ev["1"]["data"] == dt.date(2026, 11, 30), "vencimento no fim de semana/feriado deve ser Vencimento")
    check(ev["2"]["tipo"] == "Antecipação parcial" and ev["2"]["qtd"] == 600 and ev["2"]["qtd_atual"] == 400, "parcial: movimento 600, resta 400")
    check(ev["4"]["tipo"] == "Antecipação total", "contrato que some antes do vencimento = antecipação total")
    check("3" not in ev, "contrato igual não gera evento")
    check(any("sem snapshot em 27/11" in a for a in m.avisos), "aviso de lacuna de snapshot")
    check(ev["1"]["aproximada"] is True, "evento após lacuna marcado como data aproximada")
    ab = m.json_em_aberto(); check(ab["totais"]["contratos"] == 3, "3 contratos abertos em 30/11")
    # aumento de quantidade = erro
    adm(raiz, "2026-12-01", [(2, "BBBB3T", "30/12/2026", 5.0, 900, 120), (3, "CCCC3T", "30/12/2026", 2.0, 500, 120), (5, "EEEE3T", "30/12/2026", 7.0, 50, 107)])
    m = rodar(raiz); check(any("AUMENTOU" in e for e in m.erros), "quantidade maior deve gerar erro")
    shutil.rmtree(raiz)


def com_entradas_e_alocacao():
    raiz = tempfile.mkdtemp()
    ent = [["T-X1", "historico", "2026-11-20", "2026-12-30", 40, "235318", "TOP_CP_RF", 186, "BBBB3T", 1000, 5.0, 4.9, "", 5000, "", "", "", "", "", "", "k1"]]
    w(f"{raiz}/base/entradas.csv", EH, ent); w(f"{raiz}/base/eventos_legado.csv", LH, [])
    adm(raiz, "2026-11-26", [(2, "BBBB3T", "30/12/2026", 5.0, 1000, 120)])       # corretora do ADM (120) difere da da entrada (186): liga mesmo assim
    # Alocacao do pregão 26/11: perna TER + compras à vista; liquida em 30/11
    w(f"{raiz}/alocacao/2026-11-26.csv", AH, [["26/11/2026", "ZZZZ3T", "Venda", 2.5, 3000, "TER", 120, 30, "30/11/2026", "O1"],
                                             ["26/11/2026", "ZZZZ3", "Compra", 2.0, 1000, "VIS", 120, "", "30/11/2026", "O2"], ["26/11/2026", "ZZZZ3", "Compra", 2.2, 2000, "VIS", 120, "", "30/11/2026", "O3"],
                                             ["26/11/2026", "ZZZZ3", "Compra", 9.0, 500, "VIS", 114, "", "30/11/2026", "O4"]])
    m = rodar(raiz)
    check(m.link["2"]["id"] == "T-X1", "ligação ignora diferença de código de corretora")
    check(len(m.a_liquidar) == 1 and m.a_liquidar[0]["restante"] == 3000 and abs(m.a_liquidar[0]["spot"] - (2.0 * 1000 + 2.2 * 2000) / 3000) < 1e-9, "perna do Alocacao a liquidar com B_Eq médio só da corretora 120")
    # 30/11: ADM mostra a perna dividida em 2 fundos (2 contratos, mesma conta aqui) -> entradas derivadas com fundo da conta
    adm(raiz, "2026-11-30", [(2, "BBBB3T", "30/12/2026", 5.0, 1000, 120), (7, "ZZZZ3T", "26/12/2026", 2.5, 1800, 120), (8, "ZZZZ3T", "26/12/2026", 2.5, 1200, 120)])
    m = rodar(raiz)
    der = [e for e in m.entradas if e["fonte"] == "alocacao"]
    check(len(der) == 2 and sum(e["qtd"] for e in der) == 3000 and all(e["fundo"] == "TOP_CP_RF" for e in der), "entradas derivadas do Alocacao com o fundo vindo da conta do contrato")
    check(not m.a_liquidar, "nada a liquidar depois que o ADM mostra os contratos")
    check(all(e["status"] == "Aberto" for e in m.entradas), "todas abertas")
    shutil.rmtree(raiz)


def corretoras():
    import openpyxl
    d = tempfile.mkdtemp(); f = os.path.join(d, "b.xlsx"); wb = openpyxl.Workbook(); ws = wb.active; ws.title = "support"
    ws["C6"] = "[DEPARA] CORRETORAS"
    for j, v in enumerate(["Corretora", "cadastro", "cod Prime", None]): ws.cell(7, 3 + j, v)
    for i, r in enumerate([("Itaú", "a@b.com", None, None), ("Terra", "t@x.com", "107", "Terra DTVM"), ("BTG", None, 1026, "Banco BTG"), (None, None, None, None), ("Fora", None, "999", None)]):
        for j, v in enumerate(r): ws.cell(8 + i, 3 + j, v)
    wb.save(f); m, av = ler_corretoras(f)
    check(m == {107: dict(nome="Terra", razao_social="Terra DTVM"), 1026: dict(nome="BTG", razao_social="Banco BTG")}, "de-para de corretoras: lê por marcador, ignora sem código, para na linha vazia")
    check("a@b.com" not in json.dumps(m) and "t@x.com" not in json.dumps(m), "e-mail de cadastro não é lido")
    ws.insert_rows(7); wb.save(f); m2, _ = ler_corretoras(f); check(m2 == m, "linha em branco entre o marcador e o cabeçalho é tolerada")
    ws["C6"] = "outro"; wb.save(f); m, av = ler_corretoras(f); check(m == {} and len(av) == 1, "sem marcador: vazio + aviso")
    shutil.rmtree(d)


def alocacao():
    L = [dict(n=1, ativo="XXXX3", lado="C", qtd=1001, tipo="vista", base="XXXX3"), dict(n=2, ativo="XXXX3", lado="C", qtd=999, tipo="vista", base="XXXX3"),
         dict(n=3, ativo="XXXX3T", lado="V", qtd=1000, tipo="termo", base="XXXX3"), dict(n=4, ativo="XXXX3T", lado="V", qtd=1000, tipo="termo", base="XXXX3")]
    ordem = ["A", "B", "C"]
    r = al.alocar(L, {"A": 0.3333, "C": 0.6667}, ordem)           # B fora da seleção; maior peso = C
    check(r["maior"] == "C" and r["qtd"][0][1] is None, "rateio: fundo de maior peso fica com o resto; fundo não marcado fica vazio")
    check(all(r["checks"].values()), "rateio sintético: 3 checks ok depois do ajuste de espelho")
    M, _ = al.ratear(L, {"A": 0.3333, "C": 0.6667}, ordem)
    check(all(q["A"] == int(L[i]["qtd"] * 0.3333) for i, q in enumerate(M)), "rateio: fundos menores = INT(qtd x peso)")
    check(all(sum(q.values()) == L[i]["qtd"] for i, q in enumerate(M)), "rateio: soma dos fundos = total da linha")
    check(len(al.espelho(L, M, ["A", "C"])) > 0 and len(r["ajustes"]) > 0, "espelho: descasamento detectado e corrigido na linha de compra de maior quantidade")
    r1 = al.alocar(L, {"B": 1.0}, ordem)
    check(r1["qtd"][0] == [None, 1001, None] and all(r1["checks"].values()) and r1["ajustes"] == [], "um fundo só: recebe tudo, sem ajuste")
    # real: se houver Alocacao.csv + PL em entrada/termos, todas as 31 combinações devem fechar nos 3 checks
    if glob.glob("entrada/termos/alocacao/*.csv") and glob.glob("entrada/termos/pl/*.csv"):
        d = tempfile.mkdtemp(); o = al.gerar("entrada/termos", d)
        if o: check(len(o["combos"]) >= 1 and all(all(c["checks"].values()) for c in o["combos"].values()), "alocação real: todas as combinações passam nos 3 checks")
        shutil.rmtree(d)


def real():
    raiz = "entrada/termos"
    if not os.path.exists(f"{raiz}/base/entradas.csv"): return
    m = rodar(raiz)
    d, cs = m.snaps[-1]; tot_csv = round(sum(c["valor"] for c in cs.values()), 2)
    ab = m.json_em_aberto(); check(abs(ab["totais"]["valor"] - tot_csv) < 0.01, "total em aberto = soma do CSV do ADM")
    check(sum(z["contratos"] for z in ab["por_faixa"]["TOTAL"].values()) == len(cs), "faixas somam todos os contratos")
    for (d0, a), (d1, b) in zip(m.snaps, m.snaps[1:]):       # identidade de quantidades: antes - depois + novos = Σ eventos
        qa, qb = sum(c["qtd"] for c in a.values()), sum(c["qtd"] for c in b.values()); novos = sum(c["qtd"] for n, c in b.items() if n not in a)
        evq = sum(e["qtd"] for e in m.eventos if e["data"] == d1)
        check(qa - qb + novos == evq, f"identidade de quantidades {d0}->{d1}")
    ids = [e["id"] for e in m.entradas]; check(len(ids) == len(set(ids)), "ids de entrada únicos")
    # nenhum contrato ligado a duas entradas
    ctr = [n for e in m.entradas for n in e["contratos"]]; check(len(ctr) == len(set(ctr)), "contrato ligado a uma só entrada")


if __name__ == "__main__":
    sintetico(); com_entradas_e_alocacao(); corretoras(); alocacao(); real()
    print(f"OK: {ok} verificações")
