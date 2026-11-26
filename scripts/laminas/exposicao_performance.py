"""Exposição por classe (Vila, Jabuticaba): soma de Position (col. H da aba `performance`) por categoria (col. R) na data da competência,
dividida pelo PL do fundo na `hist`. Categorias com '*' no fim = 'começa com'. O que não entra em nenhuma classe vai para 'Outros' (resíduo até 100%)."""
import openpyxl, pandas as pd, re


def _norm(t):
    return re.sub(r"\s+", " ", str(t or "").strip().lower())


def carregar_performance(xlsx, corte):
    ws = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)["performance"]
    corte = pd.Timestamp(corte); out = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        if r and r[1] is not None and len(r) > 17 and pd.Timestamp(r[1]) == corte:
            out.append((r[16], r[17], r[7]))
    return pd.DataFrame(out, columns=["fundo", "cat", "pos"])


def exposicao(df, tag, regras, pl):
    """regras: linhas (fundo, ordem, classe, categoria). Retorna (itens, soma_classes, categorias_fora)."""
    rs = sorted([r for r in regras if r[0] == tag], key=lambda r: (r[1], r[2]))
    if not rs or not pl:
        return None
    d = df[df.fundo == tag].copy(); d["c"] = d["cat"].map(_norm); d["pos"] = pd.to_numeric(d["pos"], errors="coerce").fillna(0)
    usado = pd.Series(False, index=d.index); soma = {}
    for _, _, classe, cat in rs:
        c = _norm(cat)
        m = d["c"].str.startswith(c[:-1]) if c.endswith("*") else d["c"] == c
        soma[classe] = soma.get(classe, 0.0) + float(d.loc[m, "pos"].sum()); usado |= m
    itens = [{"nome": k, "participacao": v / pl} for k, v in soma.items()]
    fora = d.loc[~usado].groupby("cat", dropna=False)["pos"].sum()
    return itens, sum(i["participacao"] for i in itens), {str(k): float(v / pl) for k, v in fora.items() if abs(v / pl) > 1e-4}
