"""Atribuição (cascata) a partir da aba cockpit. Blocos: rótulo|valor para 'Mensal' e '12m'."""
import openpyxl
from openpyxl.utils import column_index_from_string as ci, get_column_letter as L

# fundo -> (linha do cabeçalho, coluna do cabeçalho, quais janelas a lâmina usa)
BLOCOS = {
    "Excellence_CIC":      (18, "AN", ("mensal", "12m")),
    "Excellence_PREV_CIC": (18, "AT", ("mensal", "12m")),
    "Excellence_PREV_FIM": (2,  "AT", ("mensal", "12m")),
    "Long_Biased_FIA":     (2,  "BF", ("mensal",)),
}
# o cabeçalho fica na coluna "Total" (col. do meio): mensal = [h-2, h-1], 12m = [h+1, h+2]


def _ler(ws, linha0, c_rot, c_val):
    itens, total, bench = [], None, None
    for r in range(linha0 + 2, linha0 + 14):   # linhas de dados: header+2 .. header+13
        rot, val = ws.cell(r, c_rot).value, ws.cell(r, c_val).value
        if not isinstance(rot, str) or not isinstance(val, (int, float)):
            continue
        if rot == "Total":
            total = float(val)
        elif total is not None and bench is None:
            bench = {"nome": rot, "valor": float(val)}
            break
        elif val != 0:
            itens.append({"categoria": rot, "valor": float(val)})
    # a tabela do cockpit nem sempre fecha com o Total (erro conhecido do processo de atribuição):
    # a diferença entra como "Outros" (marcada como ajuste), antes de "Despesas ADM."
    aviso, erro = None, None
    # controle: despesas são sempre redutoras do retorno; positiva = o processo de atribuição "plugou" a diferença nela
    pos = [i for i in itens if i["categoria"].startswith("Despesas") and i["valor"] > 0]
    if pos:
        erro = "; ".join(f"'{i['categoria']}' positiva ({i['valor']*100:+.2f} p.p.)" for i in pos) + ": deve ser negativa; revisar a atribuição no cockpit"
    if total is not None:
        dif = total - sum(i["valor"] for i in itens)
        if abs(dif) > 1e-6:
            pos = next((k for k, i in enumerate(itens) if i["categoria"].startswith("Despesas")), len(itens))
            itens.insert(pos, {"categoria": "Outros", "valor": dif, "ajuste": True})
            if abs(dif) > 0.005:
                aviso = f"atribuição não fecha com o total: 'Outros' = {dif*100:+.2f} p.p."
    return {"itens": itens, "total": total, "benchmark": bench, "aviso": aviso, "erro": erro}


def carregar_cascata(xlsx, so=None):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    if "cockpit" not in wb.sheetnames:
        return {}
    ws = wb["cockpit"]
    out = {}
    for tag, (lin, col, janelas) in BLOCOS.items():
        if so and tag not in so:
            continue
        assert ws.cell(lin, ci(col)).value == tag, f"cockpit: esperava {tag} em {col}{lin}, achei {ws.cell(lin, ci(col)).value!r}"
        h = ci(col)
        d = {}
        if "mensal" in janelas: d["mensal"] = _ler(ws, lin, h - 2, h - 1)
        if "12m" in janelas:    d["12m"] = _ler(ws, lin, h + 1, h + 2)
        out[tag] = d
    return out
