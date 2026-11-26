"""De-paras estruturados lidos da aba `support` (marcador "[DEPARA] NOME" em qualquer célula; cabeçalho na linha seguinte; dados abaixo até a 1ª linha vazia).
Se um de-para não existir na aba, o motor usa o padrão abaixo (e avisa)."""
import openpyxl

PADRAO = {
    "FAIXA_RISCO": [("Caixa", "SOBERANO"), ("AAA", "AAA"), ("AA", "AA"), ("A", "A"), ("BBB", "BBB"),
                    ("BB", "<BBB"), ("B", "<BBB"), ("CCC", "<BBB"), ("CC", "<BBB"), ("C", "<BBB"),
                    ("DDD", "<BBB"), ("DD", "<BBB"), ("D", "<BBB"), ("Sem rating", "Sem Rating")],
    "COMPOSICAO_CREDITO": [("Caixa", "Títulos Públicos"), ("Corporativo", "Debêntures"), ("Financeiro", "Emissões Bancárias"),
                           ("Fundos investidos", "FIDC"), ("Termos", "Termo"), ("Fundos de Crédito", "Fundo de Liquidez")],
    "FONTE_AUX": [("TOP_CP_CIC", "TOP_CP_RF"), ("PLUS_CP_RF", "PLUS_CP_RF"), ("TOP_PREV_FIFE", "TOP_PREV_FIFE"),
                  ("TOP_PREV_ICATU", "TOP_PREV_FIFE"), ("Debentures_INFRA_RF", "Debentures_INFRA_RF")],
    "GRAFICO_LINHA": [("TOP_CP_CIC", "acumulado", "CDI", ""), ("PLUS_CP_RF", "acumulado", "CDI", ""), ("TOP_PREV_FIFE", "acumulado", "CDI", ""),
                      ("TOP_PREV_ICATU", "acumulado", "CDI", "pl"), ("Debentures_INFRA_RF", "acumulado", "CDI;IPCA", ""),
                      ("Alpha_8_FIA", "nivel", "Ibovespa", ""), ("Campeche_FIA", "cota_ajustada", "", "pl"), ("MAMC_FIA", "cota_ajustada", "", "pl"),
                      ("Vila_FIM_CP", "vol_ewma", "", ""), ("Jabuticaba_FIM", "vol_ewma", "", "")],
    "EXPOSICAO_SETOR_AUX": [("ALPHA 8 FIA | Exposição setor", "Alpha_8_FIA")],
    "EXPOSICAO_CLASSE": [
        ("Vila_FIM_CP", 1, "CDI +", "Dir. PRÉ"), ("Vila_FIM_CP", 1, "CDI +", "Juros*"),
        ("Vila_FIM_CP", 2, "Caixa e provisões", "Caixa"), ("Vila_FIM_CP", 2, "Caixa e provisões", "Despesas*"), ("Vila_FIM_CP", 2, "Caixa e provisões", "IR diferimento"),
        ("Vila_FIM_CP", 3, "Fundos FIDCs", "FIDC"), ("Vila_FIM_CP", 3, "Fundos FIDCs", "Crédito"), ("Vila_FIM_CP", 3, "Fundos FIDCs", "Corporativo"),
        ("Vila_FIM_CP", 4, "IPCA +", "Dir. NTNB"), ("Vila_FIM_CP", 5, "Commodities", "Commodities"),
        ("Vila_FIM_CP", 6, "Fundos FIFs", "Multimercado"), ("Vila_FIM_CP", 7, "Bolsa", "Bolsa*"), ("Vila_FIM_CP", 7, "Bolsa", "Índice"),
        ("Jabuticaba_FIM", 1, "Ações BR", "Bolsa*"), ("Jabuticaba_FIM", 1, "Ações BR", "Dir. PRÉ"), ("Jabuticaba_FIM", 1, "Ações BR", "Índice"), ("Jabuticaba_FIM", 1, "Ações BR", "Juros*"),
        ("Jabuticaba_FIM", 2, "Fundos Multimercados", "Multimercado"),
        ("Jabuticaba_FIM", 3, "Caixa e provisões", "Caixa"), ("Jabuticaba_FIM", 3, "Caixa e provisões", "Despesas*"),
        ("Jabuticaba_FIM", 4, "Renda Fixa", "FIDC"), ("Jabuticaba_FIM", 4, "Renda Fixa", "Crédito"), ("Jabuticaba_FIM", 4, "Renda Fixa", "Corporativo"),
        ("Jabuticaba_FIM", 5, "Commodities", "Commodities"), ("Jabuticaba_FIM", 6, "Alternativo", "Alternativo")],
}


def carregar_depara(xlsx):
    """Retorna ({nome: [linhas]}, [nomes_usando_padrão])."""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    achados = {}
    if "support" in wb.sheetnames:
        grade = [list(r) for r in wb["support"].iter_rows(values_only=True)]
        for i, r in enumerate(grade):
            for j, v in enumerate(r):
                if isinstance(v, str) and v.strip().startswith("[DEPARA]"):
                    nome = v.strip()[8:].strip().upper()
                    linhas, k = [], i + 2
                    n = len(PADRAO.get(nome, [[0, 0]])[0])
                    while k < len(grade) and grade[k][j] not in (None, ""):
                        linhas.append(tuple((grade[k][j + c] if j + c < len(grade[k]) else None) for c in range(n)))
                        k += 1
                    achados[nome] = [tuple(str(x).strip() if isinstance(x, str) else x for x in l) for l in linhas]
    usados_padrao = [n for n in PADRAO if n not in achados]
    return {**{n: PADRAO[n] for n in usados_padrao}, **achados}, usados_padrao
