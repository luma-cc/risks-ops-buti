"""Composição e concentração por faixa de risco dos fundos de crédito, a partir da foto do mês na aba `aux` (blocos RATING e CLASSE)."""
import openpyxl

FAIXAS_ORDEM = ["SOBERANO", "AAA", "AA", "A", "BBB", "<BBB", "Sem Rating"]
MAP_RATING = {}      # preenchidos por definir_mapas() a partir dos de-paras da aba support (ou do padrão)
MAP_CLASSE = {}


def definir_mapas(faixa_risco, composicao_credito):
    MAP_RATING.clear(); MAP_RATING.update({str(a).strip(): b for a, b in faixa_risco})
    MAP_CLASSE.clear(); MAP_CLASSE.update({str(a).strip(): b for a, b in composicao_credito})


def faixa_de(rating):
    """Rating da aux -> faixa. Qualquer rating abaixo de BBB que não esteja no de-para cai em '<BBB'."""
    k = str(rating).strip()
    if k in MAP_RATING:
        return MAP_RATING[k]
    base = k.upper().rstrip("+-")
    for a, b in MAP_RATING.items():
        if a.upper() == base:
            return b
    return None


def _bloco(rows, titulo):
    """Lê o bloco que começa na linha com `titulo` na col A; cabeçalho de fundos duas linhas abaixo; valor nas colunas B, D, F, H..."""
    for i, r in enumerate(rows):
        if r and str(r[0] or "").strip() == titulo:
            hdr = rows[i + 2]
            cols = {str(h): j for j, h in enumerate(hdr) if isinstance(h, str) and j > 0}
            out = {t: {} for t in cols}
            for k in range(i + 3, min(i + 14, len(rows))):
                rot = str(rows[k][0] or "").strip()
                if rot.lower() == "check" or not rot or rot.startswith("*") or rot.startswith(">>"):
                    if rot.lower() == "check":
                        break
                    continue
                for t, j in cols.items():
                    v = rows[k][j] if j < len(rows[k]) else None      # valor do fundo na mesma coluna do rótulo (a seguinte é o acumulado)
                    if isinstance(v, (int, float)):
                        out[t][rot] = float(v)
            return out
    return {}


def carregar_composicao_aux(xlsx):
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    if "aux" not in wb.sheetnames:
        return {}
    rows = [list(r) for r in wb["aux"].iter_rows(max_col=10, values_only=True)]
    rating, classe = _bloco(rows, "RATING"), _bloco(rows, "CLASSE")
    res = {}
    for tag in set(rating) | set(classe):
        r, c = rating.get(tag, {}), classe.get(tag, {})
        faixas = {}
        for k, v in r.items():
            f = faixa_de(k)
            if f:
                faixas[f] = faixas.get(f, 0.0) + v
        comp = {MAP_CLASSE[k]: v for k, v in c.items() if k in MAP_CLASSE}
        if tag == "Debentures_INFRA_RF" and "Debêntures" in comp:      # fundo incentivado: todo o corporativo é debênture da Lei 12.431
            comp = {("Debêntures Lei n.º 12.431/11" if k == "Debêntures" else k): v for k, v in comp.items()}
        res[tag] = {"faixas": faixas, "composicao": comp}
    return res


def montar_graficos(res_tag):
    """Estrutura final: faixas (barras + acumulado) e composição (itens), sem zeros na composição; 'Sem Rating' só se > 0."""
    f = res_tag["faixas"]
    nomes = [n for n in FAIXAS_ORDEM if n != "Sem Rating" or f.get("Sem Rating", 0) > 0]
    part = [f.get(n, 0.0) for n in nomes]
    acum, t = [], 0.0
    for p in part:
        t += p; acum.append(t)
    comp = sorted([{"nome": k, "participacao": v} for k, v in res_tag["composicao"].items() if abs(v) > 1e-9], key=lambda c: -c["participacao"])
    return {"concentracao_faixa_risco": {"faixas": nomes, "participacao": part, "participacao_acumulada": acum},
            "composicao": {"itens": comp}}


def carregar_exposicao_setor(xlsx, titulos, tags=()):
    """Blocos "<FUNDO> | Exposição setor" da aba aux: título numa célula; abaixo, valor na mesma coluna e rótulo na coluna ao lado.
    A 1ª linha abaixo do título é o total (ex.: 'App'); as demais são os setores. Retorna {tag: {"total", "itens"}}."""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    grade = [list(r) for r in wb["aux"].iter_rows(values_only=True)]
    res = {}
    for i, r in enumerate(grade):
        for j, v in enumerate(r):
            tag = titulos.get(str(v).strip()) if isinstance(v, str) else None
            if not tag and i == 0 and isinstance(v, str):      # atalho: célula da linha 1 contendo só a tag do fundo (ex.: Alpha_8_FIA)
                tag = next((t for t in tags if t.lower() == v.strip().lower()), None)
            if not tag:
                continue
            total = grade[i + 1][j] if isinstance(grade[i + 1][j], (int, float)) else None
            itens, k = [], i + 2
            while k < len(grade) and isinstance(grade[k][j], (int, float)) and (j + 1 < len(grade[k]) and grade[k][j + 1]):
                itens.append({"nome": str(grade[k][j + 1]).strip(), "participacao": float(grade[k][j])}); k += 1
            res[tag] = {"total": total, "itens": itens}
    return res
