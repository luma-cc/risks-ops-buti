"""Motor de cálculo das lâminas a partir da aba `hist` (cotas, PL e benchmarks) + `support` (cadastro).

Uso:  python motor_lamina.py hist.xlsx --corte 2026-10-30 [--saida calculo_2026-10.json]

Premissas (validadas contra as lâminas de set/26 e o print de out/26):
- retorno mensal = cota do último dia útil do mês / cota do último dia útil do mês anterior - 1; o primeiro mês do
  fundo é parcial (da data de início ao fim do mês) e entra na contagem de meses.
- retornos de N meses: base = último dia útil <= fim do mês-calendário da competência menos N meses.
- PL médio 12m = média dos PL diários de [base de 12m, corte] (base inclusive).
- Volatilidade e VaR: paramétricos sobre a série de COTAS do fundo; sigma diário por EWMA em desvio da média móvel exponencial (lambda 0,97, política de
  riscos); vol anualizada = sigma*sqrt(252); VaR(h) = 1,645*sigma*sqrt(h).
"""
import argparse, datetime as dt, json, re, unicodedata
import numpy as np, pandas as pd, openpyxl
from openpyxl.utils import column_index_from_string as C

LAMBDA, Z95 = 0.97, 1.6448536269514722
HIST_BENCH = {"CDI": 1, "Ibovespa": 2, "IDA-IPCA Infra": 3, "IMA Geral": 4, "IMA-B 5": 5, "IPCA": 6}  # colunas B..G
CAD = {"tag": "P", "cnpj": "S", "inicio": "W", "bench": "AB", "classe": "AE", "fic": "AJ", "excl": "AK",
       "fife": "AR", "nome": "BI", "anbima": "AF", "risco": "BN", "estrelas": "BO", "premios": "BP", "codanbima": "BC", "encerr": "BT"}


CAD_HEADER = {"tag": "codcarteira", "cnpj": "CNPJDACLASSE", "inicio": "INSEPCTION", "bench": "BENCHMARK",
              "classe": "CLASSIFICACAOCVM", "fic": "FEEDER", "excl": "EXCL", "fife": "RESEAPC",
              "nome": "RAZAOSOCIALFUNDO", "anbima": "Classificação ANBIMA", "risco": "RISCO", "estrelas": "MORNINGSTAR", "premios": "AWARDS", "codanbima": "cod ANBIMA", "encerr": "encerramento"}


def _norm(t):
    return re.sub(r"[^A-Z0-9]", "", unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode().upper())


_ALIAS = {_norm(k): k for k in HIST_BENCH}
_ALIAS.update({"IMAB5": "IMA-B 5", "IBOV": "Ibovespa", "IBOVESPA": "Ibovespa", "IDAIPCA": "IDA-IPCA Infra",
               "IDAIPCAINFRA": "IDA-IPCA Infra", "IMAGERAL": "IMA Geral"})


def _cnpj14(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        d = str(int(v)).zfill(14)
    else:
        d = re.sub(r"\D", "", str(v or ""))
        d = d.zfill(14) if len(d) == 13 else d
    return d if len(d) == 14 else None


def _sn(v):
    t = _norm(v)
    return True if t in ("SIM", "S") else False if t in ("NAO", "N") else None


def carregar(xlsx):
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    rows = list(wb["hist"].iter_rows(values_only=True))
    datas = [(i, r[0]) for i, r in enumerate(rows[3:], 3) if isinstance(r[0], dt.datetime)]
    idx = pd.to_datetime([d for _, d in datas])
    col = lambda j: pd.Series([rows[i][j] if isinstance(rows[i][j], (int, float)) else np.nan for i, _ in datas], index=idx)
    bench = {n: col(j) for n, j in HIST_BENCH.items()}
    fundos, j = {}, 8
    while j < len(rows[1]):
        if rows[1][j]:
            c = _cnpj14(rows[0][j])
            fundos[c] = {"tag": rows[1][j], "capt": col(j), "resg": col(j + 1), "pl": col(j + 2), "cota": col(j + 4)}
            j += 5
        else:
            j += 1
    ws = wb["support"]
    topo = list(ws.iter_rows(min_row=1, max_row=2, values_only=True))
    cab = {}
    for jj, h in enumerate(topo[1] if len(topo) > 1 else ()):
        cab.setdefault(_norm(h), jj)
    pos = {k: cab.get(_norm(CAD_HEADER[k]), C(CAD[k]) - 1) for k in CAD}   # cabeçalho (linha 2); letra fixa só como reserva
    sup = list(ws.iter_rows(min_row=3, max_row=80, values_only=True))
    g = lambda r, k: r[pos[k]] if len(r) > pos[k] else None
    cad = []
    for r in sup:
        c = _cnpj14(g(r, "cnpj"))
        if not c:
            continue
        fic, ex, fife = _sn(g(r, "fic")), _sn(g(r, "excl")), _sn(g(r, "fife"))
        encerrado = bool(str(g(r, "encerr") or "").strip())
        tem = ((fic and ex is False) or bool(ex) or (fife and fic is False)) and not encerrado
        benchs = [_ALIAS.get(_norm(b)) for b in str(g(r, "bench") or "").split(";") if _norm(b)]
        cad.append({"cnpj": c, "tag": g(r, "tag"), "inicio": g(r, "inicio"), "benchs": [b for b in benchs if b],
                    "benchs_invalidos": [b for b in str(g(r, "bench") or "").split(";") if _norm(b) and _ALIAS.get(_norm(b)) is None],
                    "tem_lamina": bool(tem), "classe": g(r, "classe"), "nome": g(r, "nome"), "anbima": g(r, "anbima"), "codanbima": g(r, "codanbima"), "risco": g(r, "risco"),
                    "estrelas": g(r, "estrelas"), "premios": g(r, "premios"), "fic": fic, "excl": ex, "fife": fife})
    return bench, fundos, cad


def ewma_sigma(r, lam=LAMBDA, seed=21):
    """sigma diario EWMA no ultimo ponto, em desvio da media movel exponencial (mesmo lambda).
    Semente: media e variancia dos `seed` primeiros retornos. Recursao: m = l*m + (1-l)*x ; v = l*v + (1-l)*(x-m)^2."""
    x = r.dropna().values
    if len(x) < seed + 1:
        return np.nan
    m = float(np.mean(x[:seed])); v = float(np.var(x[:seed]))
    for e in x[seed:]:
        m = lam * m + (1 - lam) * e
        v = lam * v + (1 - lam) * (e - m) ** 2
    return float(np.sqrt(v))


def _meses(cota, bench, corte):
    f = cota.dropna(); f = f[f.index <= corte]
    b = bench.reindex(f.index).ffill()
    me = f.groupby([f.index.year, f.index.month]).apply(lambda s: s.index[-1])
    pts = [f.index[0]] + [d for d in me.values if d > f.index[0]]
    pts = pd.DatetimeIndex(sorted(set(pts)))
    fm, bm = f.loc[pts], b.loc[pts]
    return f, b, pd.DataFrame({"fundo": fm.pct_change(), "bench": bm.pct_change()}).dropna(), fm, bm


def _metricas_serie(serie, f, d12, cdi, eh_cdi):
    """Mesmas métricas de risco do fundo, aplicadas à série do benchmark (alinhada às datas do fundo)."""
    rd = serie.pct_change().dropna()
    sg = ewma_sigma(rd)
    out = {"vol_anual_ewma97": sg * np.sqrt(252), "var_1du_95_ewma97": Z95 * sg, "var_21du_95_ewma97": Z95 * sg * np.sqrt(21),
           "sharpe_12m": None}
    if d12 is not None and d12 >= f.index[0] and not eh_cdi:
        v12 = rd[rd.index > d12].std() * np.sqrt(252)
        exc = (serie.iloc[-1] / serie[d12] - 1) - (cdi.iloc[-1] / cdi[d12] - 1)
        out["sharpe_12m"] = float(exc / v12) if v12 > 0 else None
    return out


def calcular(cota, pl, benchs, corte, nomes_bench):
    corte = pd.Timestamp(corte)
    f = cota.dropna(); f = f[f.index <= corte]
    if f.empty or f.index[-1] != corte:
        return {"erro": f"sem cota em {corte.date()}"}
    fim = corte + pd.offsets.MonthEnd(0)
    def base(m):
        alvo = (fim - pd.DateOffset(months=m)) + pd.offsets.MonthEnd(0)
        ok = f.index[f.index <= alvo]
        return ok[-1] if len(ok) else None
    out = {"corte": str(corte.date()), "inicio_serie": str(f.index[0].date()), "benchmarks": []}
    _, _, _rm0, _fm0, _ = _meses(cota, benchs[nomes_bench[0]], corte)
    out["retorno_mes"] = float(_rm0.fundo.iloc[-1])
    for nome in nomes_bench:
        _, b, rm, fm, bm = _meses(cota, benchs[nome], corte)
        item = {"nome": nome, "retorno_mes_bench": float(rm.bench.iloc[-1]), "meses_acima": int((rm.fundo > rm.bench).sum()), "meses_abaixo": int((rm.fundo < rm.bench).sum()),
                "maior_mensal": {"fundo": rm.fundo.max(), "bench": rm.bench.max()},
                "menor_mensal": {"fundo": rm.fundo.min(), "bench": rm.bench.min()}, "retornos": {}}
        for m in (6, 12, 24, 36, 48):
            d = base(m)
            ok = d is not None and (f.index[0] <= d) and (m <= 12 or f.index[0] <= base(m))
            item["retornos"][str(m)] = ({"fundo": f.iloc[-1] / f[d] - 1, "bench": b.iloc[-1] / b[d] - 1} if ok and d >= f.index[0] and (f.index[0] <= d) else None)
        item["metricas_bench"] = _metricas_serie(b.loc[f.index], f, base(12), benchs["CDI"].reindex(f.index).ffill(), nome == "CDI")
        item["retornos"]["inicio"] = {"fundo": f.iloc[-1] / f.iloc[0] - 1, "bench": b.iloc[-1] / b.loc[f.index[0]] - 1}
        out["benchmarks"].append(item)
    p = pl.dropna(); p = p[p.index <= corte]
    d12 = base(12)
    out["patrimonio"] = float(p.iloc[-1]); out["pl_medio_12m"] = float(p[p.index >= d12].mean()) if d12 is not None else float(p.mean())
    rd = f.pct_change().dropna()
    s = ewma_sigma(rd)
    out["vol_anual_ewma97"] = s * np.sqrt(252)
    out["vol_anual_21du"] = float(rd.iloc[-21:].std() * np.sqrt(252))
    out["var_1du_95_ewma97"] = Z95 * s
    out["var_21du_95_ewma97"] = Z95 * s * np.sqrt(21)
    out["var_21du_95_amostral21"] = float(Z95 * rd.iloc[-21:].std() * np.sqrt(21))
    d1 = base(12)
    if d1 is not None and d1 >= f.index[0]:
        r12 = rd[rd.index > d1]
        out["vol_anual_12m"] = float(r12.std() * np.sqrt(252))
        cdi = benchs["CDI"].reindex(f.index).ffill()
        exc = (f.iloc[-1] / f[d1] - 1) - (cdi.iloc[-1] / cdi[d1] - 1)
        out["sharpe_12m"] = float(exc / out["vol_anual_12m"]) if out["vol_anual_12m"] > 0 else None
    return out


# Métricas adicionais exibidas abaixo da volatilidade, por CNPJ (a mover para colunas do cadastro se preferir)
EXTRAS = {
    "30507510000110": ["var_21du"],                                   # TOP PREV ICATU
    "23186354000178": ["var_21du", "duration", "carrego", "premio"],    # Debentures INFRA RF
    "22632296000104": ["var_21du"], "29056024000144": ["var_21du"], "28819628000132": ["var_21du"],   # Excellence CIC, PREV FIM, PREV CIC
    "22344837000190": ["var_1du", "sharpe"], "36436823000101": ["var_1du", "sharpe"],              # Fundamental CIC, Long Biased
    "38048663000159": ["var_1du"], "23234145000152": ["var_1du"], "43584326000116": ["var_1du"],   # Alpha 8, Jabuticaba, MAMC
    "07865739000105": ["var_1du"], "29055980000101": ["var_1du"],                                  # Vila, Campeche
}


def carregar_aux(xlsx, corte=None):
    """Aba `aux`, bloco histórico (colunas L:Q a partir da linha 3): Data | Fundo | Duration | Carrego | Caixa | Prêmio.
    Retorna {tag: {"mes": {métricas do mês da competência}, "serie": [...]}}. O bloco à esquerda (A:I) é só foto do mês corrente."""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    if "aux" not in wb.sheetnames:
        return {}
    out = {}
    for r in wb["aux"].iter_rows(min_row=3, values_only=True):
        if len(r) < 17 or not r[11] or not r[12] or not hasattr(r[11], "year"):
            continue
        d = r[11]
        reg = {"data": d.date().isoformat(), "duration_anos_du": r[13], "carrego_aa": r[14], "caixa_pct_pl": r[15], "premio_spread_aa": r[16]}
        out.setdefault(str(r[12]), {"serie": [], "mes": None})["serie"].append(reg)
        if corte is not None and (d.year, d.month) == (corte.year, corte.month):
            out[str(r[12])]["mes"] = reg
    # bloco "Fundos/Bench" (foto do mês, sem histórico): colunas = fundos e benchmarks; linhas Duration / Yield / Spread
    todas = list(wb["aux"].iter_rows(values_only=True))
    for i, r in enumerate(todas):
        if r and str(r[0] or "").strip() == "Fundos/Bench":
            hdr = next((todas[k] for k in range(i + 1, min(i + 5, len(todas))) if todas[k] and "IMA-B 5" in [str(x).strip() for x in todas[k] if x]), None)
            if hdr is None:
                break
            for k in range(i + 1, min(i + 30, len(todas))):
                rot = str(todas[k][0] or "").strip()
                campo = {"Duration": "duration_anos_du", "Yield": "carrego_aa", "Spread": "premio_spread_aa"}.get(rot)
                if not campo:
                    continue
                for j, h in enumerate(hdr):
                    nome = (str(h).strip() if h and str(h).strip() in ("IMA-B 5", "IDA-IPCA Infra", "IMA-B", "IMA-B 5+", "IMA Geral", "CDI") else None)
                    v = todas[k][j] if j < len(todas[k]) else None
                    if nome and nome in ("IMA-B 5", "IDA-IPCA Infra", "IMA-B", "IMA-B 5+", "IMA Geral", "CDI") and isinstance(v, (int, float)):
                        out.setdefault(nome, {"serie": [], "mes": {}})
                        out[nome]["mes"] = out[nome]["mes"] or {}
                        out[nome]["mes"][campo] = v
            break
    return out


def _data(v):
    """Aceita data do Excel ou texto dd/mm/aaaa (ou aaaa-mm-dd)."""
    if hasattr(v, "year"):
        return v
    t = str(v or "").strip()
    for f in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(t, f)
        except ValueError:
            pass
    return None


def carregar_ajustes(xlsx):
    """Aba opcional `ajustes` (cabeçalho na linha 1): fundo | data_ini | data_fim | cota_origem | cota_destino | motivo | nota_lamina.
    Encadeamento pelos retornos: nas datas [data_ini, data_fim] a cota é multiplicada por cota_destino/cota_origem
    (ex.: série do master emendada à do FIC, ambas em 30/09)."""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    if "ajustes" not in wb.sheetnames:
        return {}
    out = {}
    for r in wb["ajustes"].iter_rows(min_row=2, values_only=True):
        if not r or not r[0]:
            continue
        di, df = _data(r[1]), _data(r[2])
        if di is None or df is None:
            continue
        out.setdefault(str(r[0]).strip(), []).append({
            "data_ini": di, "data_fim": df, "cota_origem": float(r[3]), "cota_destino": float(r[4]),
            "motivo": str(r[5] or "").strip(), "nota_lamina": (str(r[6]).strip() if len(r) > 6 and r[6] else None)})
    return out


def aplicar_ajustes(cota, ajustes):
    """Devolve (nova_serie, registros). `ajustes` = lista de dicts de carregar_ajustes()[tag]."""
    nova, regs = cota.copy(), []
    for a in ajustes or []:
        m = (nova.index >= pd.Timestamp(a["data_ini"])) & (nova.index <= pd.Timestamp(a["data_fim"]))
        nova[m] = nova[m] * a["cota_destino"] / a["cota_origem"]
        regs.append({"data_ini": str(pd.Timestamp(a["data_ini"]).date()), "data_fim": str(pd.Timestamp(a["data_fim"]).date()),
                     "fator": a["cota_destino"] / a["cota_origem"], "dias": int(m.sum()), "motivo": a["motivo"],
                     "nota_lamina": a["nota_lamina"]})
    return nova, regs


def _nota_bench(ex, bs):
    t = "vol. e VaR do benchmark calculados com a mesma metodologia do fundo, sobre as mesmas datas"
    if "sharpe" in ex:
        t += "; Sharpe 12m = retorno em excesso ao CDI dividido pela volatilidade do período"
        if any(b["nome"] == "CDI" for b in bs):
            t += " (não se aplica ao próprio CDI)"
    return t


def bloco_padrao(cnpj, calc, aux_fundo, aux_todos=None):
    """Bloco único 'Perfil risco x retorno' (ordem fixa) + métricas adicionais."""
    bs = calc["benchmarks"]
    cols = ["Fundo"] + [b["nome"] for b in bs]
    linhas = [
        {"id": "meses_acima", "rotulo": "Meses acima do benchmark", "por_benchmark": {b["nome"]: b["meses_acima"] for b in bs}},
        {"id": "meses_abaixo", "rotulo": "Meses abaixo do benchmark", "por_benchmark": {b["nome"]: b["meses_abaixo"] for b in bs}},
        {"id": "maior_mensal", "rotulo": "Maior retorno mensal", "fundo": bs[0]["maior_mensal"]["fundo"], "por_benchmark": {b["nome"]: b["maior_mensal"]["bench"] for b in bs}},
        {"id": "menor_mensal", "rotulo": "Menor retorno mensal", "fundo": bs[0]["menor_mensal"]["fundo"], "por_benchmark": {b["nome"]: b["menor_mensal"]["bench"] for b in bs}},
    ]
    for k, rot in (("6", "Retorno últimos 6 m"), ("12", "Retorno últimos 12 m"), ("24", "Retorno últimos 24 m"), ("36", "Retorno últimos 36 m"),
                   ("48", "Retorno últimos 48 m"), ("inicio", "Retorno desde o início")):
        if bs[0]["retornos"].get(k):
            linhas.append({"id": f"retorno_{k}", "rotulo": rot, "fundo": bs[0]["retornos"][k]["fundo"],
                           "por_benchmark": {b["nome"]: b["retornos"][k]["bench"] for b in bs}})
    linhas += [{"id": "patrimonio", "rotulo": "Patrimônio", "fundo": calc["patrimonio"]},
               {"id": "pl_medio_12m", "rotulo": "Patrimônio médio 12 meses", "fundo": calc["pl_medio_12m"]},
               {"id": "vol_anual", "rotulo": "Volatilidade anualizada", "fundo": calc["vol_anual_ewma97"], "nota_ref": "*",
                "por_benchmark": {b["nome"]: b["metricas_bench"]["vol_anual_ewma97"] for b in bs}}]
    ex = EXTRAS.get(cnpj, [])
    extras = []
    if "var_1du" in ex:
        extras.append({"id": "var_1du_95", "rotulo": "VaR (1du - 95%)", "fundo": calc["var_1du_95_ewma97"], "nota_ref": "*",
                       "por_benchmark": {b["nome"]: b["metricas_bench"]["var_1du_95_ewma97"] for b in bs}})
    if "var_21du" in ex:
        extras.append({"id": "var_21du_95", "rotulo": "VaR (21du - 95%)", "fundo": calc["var_21du_95_ewma97"], "nota_ref": "*",
                       "por_benchmark": {b["nome"]: b["metricas_bench"]["var_21du_95_ewma97"] for b in bs}})
    if "sharpe" in ex and calc.get("sharpe_12m") is not None:
        extras.append({"id": "sharpe_12m", "rotulo": "Índice de Sharpe (12 m)", "formato": "numero", "fundo": calc["sharpe_12m"],
                       "por_benchmark": {b["nome"]: b["metricas_bench"]["sharpe_12m"] for b in bs}})
    for k, rot, un in (("duration", "Duration (anos, du)", "duration_anos_du"), ("carrego", "Yield da carteira (a.a.)", "carrego_aa"),
                       ("premio", "Prêmio sobre ETTJ IPCA (a.a.)", "premio_spread_aa")):
        if k in ex:
            extras.append({"id": un, "rotulo": rot, **({"formato": "numero"} if k == "duration" else {}), "fundo": ((aux_fundo or {}).get("mes") or {}).get(un),
                           "por_benchmark": {b["nome"]: (((aux_todos or {}).get(b["nome"]) or {}).get("mes") or {}).get(un) for b in bs}})
    return {"colunas": cols, "linhas": linhas, "extras": extras,
            "metodologia": {"vol_var": "EWMA lambda=0,97, em desvio da média móvel exponencial, sobre retornos diários da cota; VaR paramétrico 95% (z=1,645); VaR 21du = VaR 1du x raiz(21)",
                            "retornos": "fim do mês-calendário da competência menos N meses", "primeiro_mes": "parcial, conta na contagem de meses",
                            "benchmark": _nota_bench(ex, bs)}}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("hist"); ap.add_argument("--corte", required=True); ap.add_argument("--saida")
    a = ap.parse_args()
    bench, fundos, cad = carregar(a.hist)
    aux = carregar_aux(a.hist, __import__("pandas").Timestamp(a.corte))
    res = {}
    for c in cad:
        if not c["tem_lamina"]:
            continue
        fd = fundos.get(c["cnpj"])
        if fd is None:
            print("! sem série na hist:", c["tag"]); continue
        calc = calcular(fd["cota"], fd["pl"], bench, a.corte, c["benchs"] or ["CDI"])
        if "erro" in calc:
            res[c["tag"]] = calc; continue
        res[c["tag"]] = {"cnpj": c["cnpj"], "nome": c["nome"], "perfil_risco_retorno": bloco_padrao(c["cnpj"], calc, aux.get(c["tag"]))}
    if a.saida:
        json.dump(res, open(a.saida, "w"), default=float, ensure_ascii=False, indent=1)
    return res


if __name__ == "__main__":
    main()
