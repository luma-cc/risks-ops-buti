"""Tabelas de rentabilidade (anual e mensal) calculadas a partir da aba `hist` (cotas diárias fundo e benchmarks).

Regras (aprovadas):
- mês = última cota do mês / última cota do mês anterior - 1; 1º mês do fundo é parcial (da 1ª cota ao fim do mês),
  e só aparece se houver ao menos 2 cotas nele; meses anteriores à abertura ficam em branco;
- no ano de abertura, fundo e benchmark são medidos sobre o mesmo período (da 1ª cota do fundo);
- 'ano' = retorno no ano até o último mês; 'acumulado' = desde o início até o fim do ano;
- mensal: exibido nos 2 últimos anos (ano da competência e o anterior); anual: anos anteriores a esses.
"""
import pandas as pd


def _ultimo_por_mes(s):
    return s.groupby([s.index.year, s.index.month]).last()


def calcular_tabelas(cota, benchs, corte, nomes):
    """benchs: {nome: Series nível}; nomes: ordem dos benchmarks. Retorna (rentabilidade_anual, rentabilidade_mensal, meta)."""
    corte = pd.Timestamp(corte)
    f = cota.dropna(); f = f[f.index <= corte]
    ini = f.index[0]
    series = {"Fundo": f}
    for n in nomes:
        series[n] = benchs[n].reindex(f.index).ffill()
    fm = {k: _ultimo_por_mes(s) for k, s in series.items()}
    cont = f.groupby([f.index.year, f.index.month]).size()
    chaves = [k for k in fm["Fundo"].index]
    # 1º mês só vale se tiver >= 2 cotas (senão não há retorno); a base do mês seguinte é a última cota desse mês
    validas = [k for k in chaves if not (k == chaves[0] and cont[k] < 2)]
    mens = {r: {} for r in series}
    for i, k in enumerate(chaves):
        if k not in validas:
            continue
        for r, s in series.items():
            base = s.iloc[0] if i == 0 else fm[r].iloc[i - 1]
            mens[r][k] = float(fm[r].iloc[i] / base - 1)
    anos = sorted({k[0] for k in chaves})
    ult_ano = corte.year
    parciais = {}
    anual_val, mensal = {r: {} for r in series}, []
    for ano in anos:
        ks = [k for k in chaves if k[0] == ano]
        ult = ks[-1]
        # base do ano: último valor de dez/ano-1; no ano de abertura, a 1ª cota
        abre = ano == ini.year
        if abre:
            parciais[ano] = ini.strftime("%d/%m/%Y")
        linhas = {}
        for r, s in series.items():
            base = s.iloc[0] if abre else fm[r][(ano - 1, 12)] if (ano - 1, 12) in fm[r].index else s.iloc[0]
            fim_ano = fm[r][ult]
            ano_ret = float(fim_ano / base - 1)
            acum = float(fim_ano / s.iloc[0] - 1)
            meses = [mens[r].get((ano, m)) for m in range(1, 13)]
            linhas[r] = {"meses": meses, "ano": ano_ret, "acumulado": acum}
            anual_val[r][ano] = ano_ret
        mensal.append({"ano": ano, "exibir_na_lamina": ano >= ult_ano - 1, "linhas": linhas})
    anos_anual = [a for a in anos if a < ult_ano - 1]
    anual = {"anos": anos_anual, "linhas": [{"rotulo": r, "valores": {str(a): anual_val[r][a] for a in anos_anual}} for r in series]}
    return anual, mensal, {"anos_parciais": {str(a): d for a, d in parciais.items()}, "inicio_serie": str(ini.date())}
