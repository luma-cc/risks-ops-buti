"""CSV 'informacoes_relevantes_<slug>.csv' -> bloco 'Indicadores estruturais da carteira'."""
import csv, re, unicodedata

TITULO = "Indicadores estruturais da carteira"
GRUPOS = {  # coluna do CSV -> (id, categorias esperadas, na ordem de exibição)
    "Concentração": ("concentracao", ["Cash", "TOP 5 ações", "Demais ações"]),
    "Governança": ("governanca", ["Novo Mercado", "Nível 1", "Nível 2", "Outros"]),
    "Market Cap": ("market_cap", ["Cash", "> 5 bi R$", "< 5 bi R$"]),
    "Liquidez": ("liquidez", ["Cash", "> 5 mi R$", "< 5 mi R$"]),
}


def slug(t):
    t = unicodedata.normalize("NFKD", str(t)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", t.lower()).strip("_")


def ler_csv(caminho):
    linhas = list(csv.reader(open(caminho, encoding="utf-8-sig"), delimiter=";"))
    cab, dados = linhas[0], {r[0].strip(): r for r in linhas[1:] if r and r[0].strip()}
    idx = {c: cab.index(c) for c in GRUPOS}
    out, erros = {"titulo": TITULO, "grupos": []}, []
    for col, (gid, cats) in GRUPOS.items():
        itens = []
        for c in cats:
            if c not in dados:
                erros.append(f"categoria ausente: {c}"); continue
            itens.append({"categoria": "Caixa" if c == "Cash" else c, "valor": float(dados[c][idx[col]].replace(",", "."))})
        soma = round(sum(i["valor"] for i in itens), 2)
        out["grupos"].append({"id": gid, "rotulo": col, "itens": itens, "soma": soma})
    extras = set(dados) - {c for _, cs in GRUPOS.values() for c in cs}
    if extras:
        erros.append(f"categorias não previstas: {sorted(extras)}")
    return out, erros
