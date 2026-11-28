"""CARGA HISTÓRICA (uso único): unifica as duas fontes de entradas e os eventos legados.

Fontes:
  --termos-xlsm  termos.xlsm  -> aba 'Historico de termos' (jan/25 a out/26, com saída/repasse), 'Movimentos Termos' (eventos por contrato, jun a out/26),
                                 'Feriados'.  (lido com python-calamine: o openpyxl não abre esse arquivo)
  --cotas-xlsm   cotas.xlsm   -> aba 'termos': base M:X (entradas de 24/07 a 18/11) e bloco A97:J (vencimentos/antecipações, jul a 13/11)
  --base         base_laminas_hist.xlsx (aba support): conta -> código do app
Saídas:  entrada/termos/base/entradas.csv, entrada/termos/base/eventos_legado.csv, config/termos/feriados.csv
Dedupe das entradas: chave conta|corretora|ativo|data da operação|vencimento|quantidade (a mesma 'Chave Conciliação' do termos.xlsm).
Em caso de duplicata vale o 'Historico de termos' (tem saída, carrego e repasse)."""
import argparse, csv, datetime as dt, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from comum import ler_cadastro, dparse, iso, num

ENT = ["id_entrada", "fonte", "data_operacao", "vencimento", "prazo", "conta", "fundo", "corretora", "ativo", "qtd", "preco_termo", "preco_spot",
       "id_ordem", "valor_termo", "carrego_hist", "resultado_hist", "repasse_corretora", "financeiro_saida", "antecipou_hist", "data_antecipacao_hist", "chave"]
EVT = ["data", "tipo", "conta", "fundo", "corretora", "ativo", "vencimento", "qtd", "qtd_anterior", "qtd_atual", "valor", "contrato", "id_entrada", "fonte"]


def chave(conta, corr, ativo, dop, vcto, qtd):
    return f"{conta}|{int(float(corr))}|{ativo.rstrip('T') if ativo.endswith('T') else ativo}|{dop:%Y%m%d}|{vcto:%Y%m%d}|{int(round(float(qtd)))}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--termos-xlsm", required=True); ap.add_argument("--cotas-xlsm", required=True); ap.add_argument("--base", required=True)
    ap.add_argument("--saida", default="entrada/termos/base"); ap.add_argument("--config", default="config/termos")
    a = ap.parse_args()
    conta2f, f2conta, _ = ler_cadastro(a.base)
    from python_calamine import CalamineWorkbook
    wb = CalamineWorkbook.from_path(a.termos_xlsm)
    def tab(n, h):
        d = wb.get_sheet_by_name(n).to_python(); return [dict(zip(d[h], r)) for r in d[h + 1:]]
    entradas, vistos, avisos = [], {}, []

    # 1) Historico de termos
    for r in tab("Historico de termos", 1):
        if r["Data Operação"] in ("", None): continue
        conta = str(int(r["Conta"])); fundo = conta2f.get(conta)
        if not fundo: avisos.append(f"conta {conta} sem fundo no cadastro (Historico): linha ignorada"); continue
        dop, vc = dparse(r["Data Operação"]), dparse(r["Vencimento"]); at = str(r["Título"]).strip() + "T"
        k = chave(conta, r["Corretora"], at, dop, vc, r["Quantidade"])
        e = dict(id_entrada=r["TermoID"] or "", fonte="historico", data_operacao=iso(dop), vencimento=iso(vc), prazo=int(num(r["Prazo"])), conta=conta, fundo=fundo,
                 corretora=int(float(r["Corretora"])), ativo=at, qtd=int(round(num(r["Quantidade"]))), preco_termo=round(num(r["Preço Saída (V)"]), 6),
                 preco_spot=round(num(r["Preço Entrada (C)"]), 6), id_ordem="", valor_termo=round(num(r["Financeiro Saída"]), 2),
                 carrego_hist=round(num(r["Carrego"]), 2), resultado_hist=round(num(r["Resultado $"]), 2), repasse_corretora=round(num(r["Repasse Corretora"]), 2),
                 financeiro_saida=round(num(r["Financeiro Saída"]), 2), antecipou_hist=r["Antecipou"] or "", data_antecipacao_hist=iso(dparse(r["Data de antecipação"])) if r["Data de antecipação"] else "",
                 chave=k)
        if k in vistos: avisos.append(f"duplicata no próprio Historico: {k}"); e["chave"] = k + "#dup"
        vistos[e["chave"]] = e; entradas.append(e)
    n_hist = len(entradas)

    # 2) cotas.xlsm, aba termos M:X
    import openpyxl, warnings; warnings.filterwarnings("ignore")
    wbc = openpyxl.load_workbook(a.cotas_xlsm, data_only=True, read_only=True, keep_vba=False)
    ws = wbc["termos"]; G = list(ws.iter_rows(min_row=1, max_row=3000, max_col=50, values_only=True))
    add, dup = 0, 0
    for r in G[1:]:
        if r[12] in (None, ""): continue
        idord, liq, dias, vl, preg, at, qtot, pr, corr, eqb, qf, fundo = r[12:24]
        if not fundo or not qf: continue
        conta = f2conta.get(str(fundo).strip())
        if not conta: avisos.append(f"fundo {fundo} sem Conta BTG no cadastro (cotas M:X): linha ignorada"); continue
        dop = dparse(preg); vc = dop + dt.timedelta(days=int(float(dias)))
        k = chave(conta, corr, str(at).strip(), dop, vc, qf)
        if k in vistos: dup += 1; continue
        e = dict(id_entrada="", fonte="cotas", data_operacao=iso(dop), vencimento=iso(vc), prazo=int(float(dias)), conta=conta, fundo=str(fundo).strip(), corretora=int(float(corr)),
                 ativo=str(at).strip(), qtd=int(qf), preco_termo=round(num(pr), 6), preco_spot=round(num(eqb), 6), id_ordem=str(int(idord)), valor_termo=round(num(pr) * int(qf), 2),
                 carrego_hist="", resultado_hist="", repasse_corretora="", financeiro_saida="", antecipou_hist="", data_antecipacao_hist="", chave=k)
        vistos[k] = e; entradas.append(e); add += 1
    # ids determinísticos para as entradas sem TermoID
    seq = {}
    for e in sorted(entradas, key=lambda x: (x["data_operacao"], x["conta"], x["ativo"], x["vencimento"], x["corretora"], x["qtd"])):
        if e["id_entrada"]: continue
        base = f"T-{e['data_operacao'].replace('-', '')}-{e['conta']}-{e['ativo'][:-1]}-{e['vencimento'].replace('-', '')}-{e['corretora']}"
        seq[base] = seq.get(base, 0) + 1; e["id_entrada"] = f"{base}-{seq[base]:03d}"
    ids = [e["id_entrada"] for e in entradas]
    assert len(ids) == len(set(ids)), "id_entrada duplicado"

    # 3) eventos legados
    ev = []
    for r in tab("Movimentos Termos", 0):
        if r["Tipo Movimento"] in ("", None): continue
        tipo = {"VENCIMENTO": "Vencimento", "ANTECIPACAO_TOTAL": "Antecipação total", "ANTECIPACAO_PARCIAL": "Antecipação parcial"}[r["Tipo Movimento"]]
        conta = str(int(r["Conta"]))
        ev.append(dict(data=iso(dparse(r["Data Ref Movimento BTG"])), tipo=tipo, conta=conta, fundo=conta2f.get(conta, ""), corretora=int(float(r["Corretora"])), ativo=r["Ativo"],
                       vencimento=iso(dparse(r["Vencimento"])), qtd=int(r["Qtd Movimento"]), qtd_anterior=int(r["Qtd Anterior"]), qtd_atual=int(r["Qtd Atual"]), valor="",
                       contrato=str(int(r["Numero Contrato"])), id_entrada=r["TermoID"] or "", fonte="movimentos_termos_xlsm"))
    nmov = len(ev); datas_mov = [e["data"] for e in ev]
    # bloco A97:J do cotas.xlsm (só o que não está coberto pelos movimentos por contrato)
    corte_mov = max(datas_mov) if datas_mov else ""
    nblk = 0
    for r in G[97:]:
        if r[0] in (None, "") or r[1] in (None, ""): continue
        corr, at, vc, q, val, fundo, ref, key, evento, dtev = r[:10]
        if isinstance(dtev, str) or dtev is None: dtev = ref
        d = dparse(dtev)
        if iso(d) <= corte_mov: continue            # coberto por Movimentos Termos (por contrato)
        tipo = {"Vencimento": "Vencimento", "Antecipação": "Antecipação total", "Antecipação Parcial": "Antecipação parcial"}.get(evento, evento)
        ev.append(dict(data=iso(d), tipo=tipo, conta=f2conta.get(str(fundo), ""), fundo=fundo, corretora=int(float(corr)), ativo=at, vencimento=iso(dparse(vc)), qtd=int(q),
                       qtd_anterior="", qtd_atual="", valor=round(num(val), 2), contrato="", id_entrada="", fonte="cotas_bloco_A97"))
        nblk += 1

    os.makedirs(a.saida, exist_ok=True); os.makedirs(a.config, exist_ok=True)
    entradas.sort(key=lambda x: (x["data_operacao"], x["conta"], x["ativo"], x["id_entrada"]))
    with open(os.path.join(a.saida, "entradas.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, ENT); w.writeheader(); w.writerows(entradas)
    ev.sort(key=lambda x: (x["data"], x["ativo"], x["contrato"]))
    with open(os.path.join(a.saida, "eventos_legado.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, EVT); w.writeheader(); w.writerows(ev)
    fer = [r for r in wb.get_sheet_by_name("Feriados").to_python()[1:] if isinstance(r[0], dt.date) and 2024 <= r[0].year <= 2035]
    with open(os.path.join(a.config, "feriados.csv"), "w", newline="", encoding="utf-8") as f:
        f.write("data,feriado\n"); [f.write(f"{r[0].isoformat()},{r[2]}\n") for r in fer]
    print(f"entradas: {len(entradas)} (historico {n_hist} + cotas {add}; {dup} duplicatas do cotas descartadas) | eventos legados: {len(ev)} (movimentos {nmov} + bloco A97 {nblk}) | feriados {len(fer)}")
    for x in avisos[:20]: print("AVISO:", x)

if __name__ == "__main__": main()
