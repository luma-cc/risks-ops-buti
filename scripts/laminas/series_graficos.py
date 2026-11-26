"""Séries dos gráficos de linha de performance, calculadas da `hist` (replicam as colunas de apoio do Excel: ret fundo, ret bench, cota ajustada, vol).

Tipos (por fundo, no cadastro/de-para GRAFICO_LINHA):
- 'acumulado'  : fundo e benchmarks acumulados desde o início do fundo (base 0%), diário; benchmark medido sobre o mesmo período.
- 'nivel'      : fundo (cota/cota inicial) e benchmark rebaseado a 1,0 (Alpha 8).
- 'cota_ajustada': cota inicial x produto de (PL + resgate - captação)/PL anterior; mais PL (Campeche, MAMC).
- 'vol_ewma'   : volatilidade anualizada EWMA (λ=0,97) ao longo do tempo, sobre retornos diários da cota (Vila, Jabuticaba) - mesma metodologia da tabela.
Opções: 'pl' (Top Prev Icatu: série de PL junto).
"""
import numpy as np
import pandas as pd


def _r(s, n=6):
    return [None if pd.isna(x) else round(float(x), n) for x in s]


def _datas(idx):
    return [d.strftime("%Y-%m-%d") for d in idx]


def _ajustado(pl, capt, resg):
    """retorno diário ajustado por fluxo: (PL + resgate - captação) / PL anterior - 1"""
    return (pl + resg.fillna(0) - capt.fillna(0)) / pl.shift(1) - 1


LAMBDA = 0.97


def _ewma_vol_serie(r, lam=LAMBDA, seed=21):
    """série de vol anualizada EWMA em desvio da média móvel exponencial; semente = média e variância dos `seed` primeiros
    retornos (igual ao ewma_sigma do motor)."""
    x = r.dropna()
    m = float(np.mean(x.values[:seed])); v = float(np.var(x.values[:seed]))
    out = {}
    for i, (d, e) in enumerate(x.items()):
        if i >= seed:
            m = lam * m + (1 - lam) * e
            v = lam * v + (1 - lam) * (e - m) ** 2
            out[d] = np.sqrt(v) * np.sqrt(252)
    return pd.Series(out)


def _fmt(d):
    return pd.Timestamp(d).strftime("%d/%m/%Y")


def gerar(tipo, f, bench, nomes, corte, com_pl=False):
    """f: dict {cota, pl, capt, resg} do fundo; bench: {nome: série nível}."""
    corte = pd.Timestamp(corte)
    cota = f["cota"].dropna(); cota = cota[cota.index <= corte]
    idx = cota.index
    out = {"tipo": tipo, "datas": _datas(idx), "inicio": idx[0].strftime("%Y-%m-%d")}
    bs = {n: bench[n].reindex(idx).ffill() for n in nomes}
    if tipo == "acumulado":
        out["series"] = [{"nome": "Fundo", "valores": _r(cota / cota.iloc[0] - 1)}] + \
                        [{"nome": n, "valores": _r(s / s.iloc[0] - 1)} for n, s in bs.items()]
    elif tipo == "nivel":
        out["series"] = [{"nome": "Fundo", "valores": _r(cota / cota.iloc[0] * 1.0)}] + \
                        [{"nome": n, "valores": _r(s / s.iloc[0])} for n, s in bs.items()]
    elif tipo == "cota_ajustada":
        rj = _ajustado(f["pl"].reindex(idx), f["capt"].reindex(idx), f["resg"].reindex(idx))
        ca = cota.iloc[0] * (1 + rj.fillna(0)).cumprod()
        out["series"] = [{"nome": "Cota ajustada", "valores": _r(ca, 4)}]
        com_pl = True
    elif tipo == "vol_ewma":
        v = _ewma_vol_serie(cota.pct_change())
        out["datas"] = _datas(v.index)
        out["series"] = [{"nome": "Volatilidade anualizada (EWMA)", "valores": _r(v)}]
    ini = _fmt(idx[0])
    out["nota"] = {
        "acumulado": f"Rentabilidade acumulada desde a data de abertura do fundo ({ini}), calculada sobre cotas diárias; os benchmarks são medidos no mesmo período.",
        "nivel": f"Cota do fundo e benchmark rebaseados em 1,0 na data de abertura do fundo ({ini}), com base em cotas diárias.",
        "cota_ajustada": f"Cota ajustada por captações e resgates, a partir da cota de {ini}: retorno diário = (patrimônio + resgates − captações) ÷ patrimônio do dia anterior.",
        "vol_ewma": "Volatilidade anualizada estimada por EWMA (λ = 0,97), em desvio da média móvel exponencial, sobre os retornos diários da cota, a mesma metodologia da tabela de perfil de risco e retorno.",
    }[tipo]
    out["nota_estilo"] = "italico"
    if com_pl:
        out["pl"] = {"nome": "Patrimônio", "valores": _r(f["pl"].reindex(idx), 2)}
    return out
