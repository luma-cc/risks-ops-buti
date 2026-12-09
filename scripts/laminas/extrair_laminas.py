#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
extrair_laminas.py - Excel "valor" das lâminas -> JSON (um arquivo por fundo, por competência).

Uso:
    python extrair_laminas.py laminas_excel.xlsx --saida laminas_json [--meta meta_fundos.json]

Dependências: openpyxl (todo o resto é biblioteca padrão).

Premissas:
  * Cada aba = uma lâmina. Os blocos são localizados por RÓTULOS (não por endereço de célula),
    porque o layout varia de fundo para fundo (CDI, IPCA, IBOV; janelas de retorno diferentes).
  * Percentuais ficam em FRAÇÃO (0.0119 = 1,19%); a formatação é responsabilidade do front-end.
  * Os gráficos do Excel perderam as referências (#REF!) ao virar "valor"; usamos os valores em
    cache gravados dentro de cada gráfico (xl/charts/*.xml). Ver "validacao" no JSON de saída.
  * Linhas ocultas na aba (ex.: anos antigos da tabela mensal) são EXTRAÍDAS e marcadas com
    exibir_na_lamina = false.
"""
import argparse
import shutil
import datetime as dt
import json
import posixpath
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import openpyxl
from openpyxl.utils import column_index_from_string as _col

SCHEMA = "1.0"
MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"]
MESES_PT = {"janeiro": 1, "fevereiro": 2, "março": 3, "marco": 3, "abril": 4, "maio": 5, "junho": 6,
            "julho": 7, "agosto": 8, "setembro": 9, "outubro": 10, "novembro": 11, "dezembro": 12}

NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = {
    "c": "http://schemas.openxmlformats.org/drawingml/2006/chart",
    "xdr": "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing",
    "cx": "http://schemas.microsoft.com/office/drawing/2014/chartex",
}


# ----------------------------------------------------------------------------- utilidades
def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def num(v):
    """Número ou None ('-', vazio e texto viram None)."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return round(float(v), 12)
    return None


def txt(v):
    return v.strip() if isinstance(v, str) else None


def serial_para_data(v):
    return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(v)))).isoformat()


def eh_titulo(t):
    letras = re.sub(r"[^A-Za-zÀ-ÿ]", "", t)
    return (t == t.upper() and len(letras) >= 3 and not re.search(r"\d", t)
            and ":" not in t and len(t) <= 60)


# ----------------------------------------------------------------------------- gráficos (cache)
def _rels(z, path):
    d, f = posixpath.split(path)
    rp = posixpath.join(d, "_rels", f + ".rels")
    if rp not in z.namelist():
        return {}
    out = {}
    for r in ET.fromstring(z.read(rp)):
        tgt = r.get("Target")
        full = tgt.lstrip("/") if tgt.startswith("/") else posixpath.normpath(posixpath.join(d, tgt))
        out[r.get("Id")] = (r.get("Type", ""), full)
    return out


def _pts(cache):
    n = int(cache.find("c:ptCount", NS).get("val"))
    arr = [None] * n
    for p in cache.findall("c:pt", NS):
        arr[int(p.get("idx"))] = p.find("c:v", NS).text
    return arr


def _eh_data(fmt):
    return bool(fmt) and bool(re.search(r"[dy]", fmt.lower())) and bool(re.search(r"m", fmt.lower()))


def parse_grafico_classico(root):
    saida = []
    tit = root.find("c:chart/c:title", NS)
    titulo = ("".join(t.text or "" for t in tit.iter(
        "{http://schemas.openxmlformats.org/drawingml/2006/main}t")).strip() or None) if tit is not None else None
    plot = root.find(".//c:plotArea", NS)
    for tipo_el in plot:
        tag = tipo_el.tag.split("}")[1]
        if not tag.endswith("Chart"):
            continue
        series = []
        for ser in tipo_el.findall("c:ser", NS):
            nome_el = ser.find("c:tx", NS)
            nome = None
            if nome_el is not None:
                v = nome_el.find(".//c:v", NS)
                nome = v.text if v is not None else None
            cat = ser.find("c:cat", NS)
            categorias, eh_dt = [], False
            if cat is not None:
                cache = cat.find(".//c:strCache", NS)
                if cache is None:
                    cache = cat.find(".//c:numCache", NS)
                    fmt = cache.find("c:formatCode", NS) if cache is not None else None
                    eh_dt = fmt is not None and _eh_data(fmt.text)
                if cache is not None:
                    categorias = _pts(cache)
            val = ser.find("c:val", NS)
            valores = []
            if val is not None:
                cache = val.find(".//c:numCache", NS)
                if cache is not None:
                    valores = [None if x is None else float(x) for x in _pts(cache)]
            if eh_dt:
                categorias = [None if x is None else serial_para_data(x) for x in categorias]
            series.append({"nome": nome, "categorias": categorias, "valores": valores,
                           "categorias_sao_datas": eh_dt})
        saida.append({"motor": "classico", "tipo": tag, "titulo": titulo, "series": series})
    return saida


def parse_grafico_chartex(root):
    cx = NS["cx"]
    layout = None
    for s in root.iter("{%s}series" % cx):
        layout = s.get("layoutId")
    dims = []
    for data in root.iter("{%s}data" % cx):
        for dim in list(data):
            lvl = dim.find("{%s}lvl" % cx)
            if lvl is None:
                continue
            arr = [None] * int(lvl.get("ptCount"))
            for pt in lvl.findall("{%s}pt" % cx):
                arr[int(pt.get("idx"))] = pt.text
            dims.append({"tipo_dim": dim.get("type"), "valores": arr})
    return [{"motor": "chartex", "tipo": layout, "titulo": None, "dimensoes": dims,
             "sem_cache": not dims}]


def mapa_graficos(xlsx):
    """aba -> lista de gráficos (valores em cache) com âncora (linha, coluna)."""
    z = zipfile.ZipFile(xlsx)
    wbx = ET.fromstring(z.read("xl/workbook.xml"))
    wrels = _rels(z, "xl/workbook.xml")
    resultado = {}
    for sh in wbx.find("{%s}sheets" % NS_MAIN):
        nome, rid = sh.get("name"), sh.get("{%s}id" % NS_R)
        sheet_path = wrels[rid][1]
        drawing = next((p for t, p in _rels(z, sheet_path).values() if t.endswith("/drawing")), None)
        graficos = []
        if drawing:
            drels = _rels(z, drawing)
            for anc in ET.fromstring(z.read(drawing)).iter():
                if not anc.tag.endswith("Anchor"):
                    continue
                ref = next((e.get("{%s}id" % NS_R) for e in anc.iter()
                            if e.tag.endswith("}chart") and e.get("{%s}id" % NS_R)), None)
                if not ref or ref not in drels:
                    continue
                fr = anc.find("xdr:from", NS)
                linha = int(fr.find("xdr:row", NS).text) + 1 if fr is not None else None
                col = int(fr.find("xdr:col", NS).text) + 1 if fr is not None else None
                root = ET.fromstring(z.read(drels[ref][1]))
                partes = (parse_grafico_chartex(root) if "chartex" in drels[ref][1].lower()
                          else parse_grafico_classico(root))
                graficos.append({"arquivo": posixpath.basename(drels[ref][1]),
                                 "ancora": {"linha": linha, "coluna": col}, "partes": partes})
        graficos.sort(key=lambda g: (g["ancora"]["linha"] or 0, g["ancora"]["coluna"] or 0))
        resultado[nome] = graficos
    return resultado


def _para_retorno(valores):
    """Séries em índice (cota base 1, 100...) viram retorno acumulado em fração."""
    primeiro = next((v for v in valores if v is not None), None)
    if primeiro is None:
        return valores, "vazia"
    if abs(primeiro) < 0.05:
        return valores, "retorno_acumulado"
    return [None if v is None else round(v / primeiro - 1, 12) for v in valores], \
        f"indice_base_{round(primeiro, 4)}_convertido_para_retorno_acumulado"


def papel_do_grafico(g):
    partes = g["partes"]
    if partes and partes[0]["motor"] == "chartex":
        return "atribuicao_performance" if partes[0]["tipo"] == "waterfall" else "chartex"
    tipos = [p["tipo"] for p in partes]
    series = [s for p in partes for s in p.get("series", [])]
    nomes = " ".join((s["nome"] or "") for s in series).lower()
    cats = series[0]["categorias"] if series else []
    if any(s["categorias_sao_datas"] and len(s["categorias"]) > 100 for s in series):
        return "volatilidade_historica" if "volatil" in nomes else "performance"
    if any(t in ("doughnutChart", "pieChart") for t in tipos):
        return "composicao"
    if "barChart" in tipos:
        if any(re.search(r"AAA|SOBERANO", str(c)) for c in cats):
            return "concentracao_faixa_risco"
        if len(series) >= 3:
            return "concentracao_barras_empilhadas"
    return "outro"


def titulo_proximo(ws, ancora):
    """Melhor esforço: cabeçalho em caixa-alta logo acima/ao lado do gráfico na aba."""
    if not ancora["linha"]:
        return None
    for r in range(ancora["linha"], max(ancora["linha"] - 5, 0), -1):
        for c in range(max(ancora["coluna"], 1), min(ancora["coluna"] + 7, 21)):
            t = txt(ws.cell(r, c).value)
            if (t and t == t.upper() and len(t) > 4 and ":" not in t
                    and len(re.sub(r"[^A-Za-zÀ-ÿ]", "", t)) >= 4):
                return t
    return None


_TIPO_SERIE = {"lineChart": "linha", "areaChart": "area", "barChart": "barra"}


def empacotar_grafico(ws, papel, g):
    partes = g["partes"]
    titulo = (titulo_proximo(ws, g["ancora"])
              or next((p.get("titulo") for p in partes if p.get("titulo")), None))
    out = {"papel": papel, "titulo_na_aba": titulo, "arquivo": g["arquivo"], "ancora": g["ancora"],
           "tipo_excel": partes[0]["tipo"] if partes else None, "origem": "cache_do_grafico_excel"}
    if partes and partes[0]["motor"] == "chartex":
        out.update({"dados": None, "perdido_na_versao_valor": partes[0]["sem_cache"],
                    "observacao": "gráfico do tipo cascata sem valores em cache; "
                                  "reextrair da planilha original (abas de apoio)"})
        return out
    todas = [(p["tipo"], s) for p in partes for s in p["series"]]
    if papel in ("performance", "volatilidade_historica"):
        datas = max((s["categorias"] for _, s in todas), key=len)
        out["datas"] = datas
        out["series"] = []
        for tipo, s in todas:
            v = s["valores"] + [None] * (len(datas) - len(s["valores"]))
            serie = {"nome": (s["nome"] or "").strip() or None, "tipo_serie": _TIPO_SERIE.get(tipo, tipo)}
            if papel == "performance" and tipo == "lineChart":
                v, serie["escala"] = _para_retorno(v)
            elif tipo == "areaChart":
                serie["escala"] = "reais"
            else:
                serie["escala"] = "fracao"
            serie["valores"] = v
            out["series"].append(serie)
        out["observacao"] = "null = sem cota/dado no dia"
    elif papel == "concentracao_faixa_risco":
        barra = next(s for t, s in todas if t == "barChart")
        out["faixas"] = barra["categorias"]
        out["participacao"] = barra["valores"]
        linha = next((s for t, s in todas if t == "lineChart"), None)
        if linha:
            out["participacao_acumulada"] = linha["valores"]
    elif papel == "composicao":
        s = todas[0][1]
        out["itens"] = [{"nome": c, "participacao": v} for c, v in zip(s["categorias"], s["valores"])]
    elif papel == "concentracao_barras_empilhadas":
        out["categorias"] = todas[0][1]["categorias"]
        out["series"] = [{"nome": (s["nome"] or "").strip(), "valores": s["valores"]} for _, s in todas]
    else:
        out["partes"] = partes
    return out


def montar_graficos(ws, graficos_aba):
    return [empacotar_grafico(ws, papel_do_grafico(g), g) for g in graficos_aba]


# ----------------------------------------------------------------------------- aba -> dict
def achar(ws, pred, max_row=None, max_col=20):
    for row in ws.iter_rows(min_row=1, max_row=max_row or ws.max_row, max_col=max_col):
        for c in row:
            if isinstance(c.value, str) and pred(c.value.strip()):
                yield c


def competencia(ws):
    for c in achar(ws, lambda t: " de " in t, max_row=15):
        m = re.search(r"(\d{1,2})\s+de\s+([A-Za-zçÇ]+)\s+de\s+(\d{4})", c.value)
        if m and m.group(2).lower() in MESES_PT:
            d = dt.date(int(m.group(3)), MESES_PT[m.group(2).lower()], int(m.group(1)))
            return d.isoformat(), c.value.strip(" |").strip()
    return None, None


def tabela_anual(ws):
    for r in range(1, 40):
        anos = {}
        for c in ws[r][3:20]:
            if isinstance(c.value, int) and 1990 < c.value < 2100:
                anos[c.column] = c.value
        if len(anos) >= 3 and txt(ws.cell(r, 3).value) is None:
            linhas = []
            for i in range(1, 8):  # Fundo, benchmark(s), relativo - a quantidade varia por fundo
                rot = txt(ws.cell(r + i, 3).value)
                if not rot or rot.upper() == "ANO":
                    break
                linhas.append({"rotulo": rot,
                               "valores": {str(ano): num(ws.cell(r + i, col).value)
                                           for col, ano in anos.items()}})
            return {"anos": list(anos.values()), "linhas": linhas}
    return None


def tabela_mensal(ws):
    cab = next((c for c in achar(ws, lambda t: t.upper() == "ANO", max_row=40, max_col=3)
                if txt(ws.cell(c.row, c.column + 1).value) == "JAN"), None)
    if cab is None:
        return None
    colmes, col_ano, col_acum = {}, None, None
    for c in ws[cab.row]:
        t = (txt(c.value) or "").upper()
        if t in MESES:
            colmes[t] = c.column
        elif t == "ANO" and c.column > cab.column:
            col_ano = c.column
        elif t.startswith("ACUM"):
            col_acum = c.column
    anos, ano_atual, vazias = {}, None, 0
    for r in range(cab.row + 1, cab.row + 250):
        b, rot = ws.cell(r, 2).value, txt(ws.cell(r, 3).value)
        if isinstance(b, str) and b.strip().startswith("("):
            break
        if isinstance(b, int):
            ano_atual = b
        if (not rot and isinstance(b, int)
                and any(num(ws.cell(r, colmes[m]).value) is not None for m in MESES)):
            rot = "Fundo"  # layouts simplificados (ex.: Campeche) não rotulam a linha
        if not rot or ano_atual is None:
            vazias += 1
            if vazias > 6:
                break
            continue
        vazias = 0
        reg = anos.setdefault(ano_atual, {"ano": ano_atual, "exibir_na_lamina": True, "linhas": {}})
        if ws.row_dimensions[r].hidden:
            reg["exibir_na_lamina"] = False
        reg["linhas"][rot] = {"meses": [num(ws.cell(r, colmes[m]).value) for m in MESES],
                              "ano": num(ws.cell(r, col_ano).value) if col_ano else None,
                              "acumulado": num(ws.cell(r, col_acum).value) if col_acum else None}
    return list(anos.values())


def perfil_e_patrimonio(ws):
    ini = next(achar(ws, lambda t: t.upper().startswith("PERFIL RISCO"), max_col=20), None)
    if ini is None:
        return None, [], None
    cols = {}
    for c in ws[ini.row + 1][11:19]:
        if txt(c.value):
            cols[c.column] = txt(c.value)
    if not cols:
        cols = {15: "Fundo", 16: "Benchmark", 17: "% Benchmark"}
    linhas, patr, fim = [], [], ini.row
    for r in range(ini.row + 2, ini.row + 45):
        rot = txt(ws.cell(r, ini.column).value)
        if not rot:
            continue
        if re.match(r"(CONCENTRA|COMPOSI|CARACTER)", rot.upper()):
            fim = r
            break
        valores = {nome: num(ws.cell(r, col).value) for col, nome in cols.items()}
        brutos = {nome: ws.cell(r, col).value for col, nome in cols.items()}
        if re.match(r"patrim", rot, re.I):
            v = next((num(ws.cell(r, c).value) for c in range(ini.column + 1, 19)
                      if num(ws.cell(r, c).value) is not None), None)
            if v is not None:
                patr.append({"rotulo": rot.rstrip(":"), "valor": v})
            continue
        if all(v is None for v in brutos.values()):
            continue
        linhas.append({"rotulo": rot, "valores": valores})
        fim = r
    return {"colunas": list(cols.values()), "linhas": linhas}, patr, ini.row


def textos_estaticos(ws):
    """Seções de texto da página 2 (características, público-alvo, taxas, IR, risco...)."""
    ini = None
    for c in achar(ws, lambda t: t.upper() in ("CARACTERÍSTICAS PRINCIPAIS", "PÚBLICO ALVO")):
        ini = c.row if ini is None else min(ini, c.row)
    if ini is None:
        return [], [], []
    grupos = {"esquerda": [], "direita": []}
    avisos = []
    for row in ws.iter_rows(min_row=ini, max_row=ws.max_row, max_col=20):
        for c in row:
            t = txt(c.value)
            if not t or len(t) <= 2:
                continue
            if t.startswith("Rentabilidade obtida"):
                avisos.append(t)
                continue
            grupos["esquerda" if c.column <= 9 else "direita"].append(t)
    secoes = []
    for lado, linhas in grupos.items():
        atual = None
        for t in linhas:
            m = re.match(r"^RISCO:\s*(.*)$", t, re.S)
            if m:
                atual = {"lado": lado, "titulo": "RISCO", "linhas": [m.group(1)]}
                secoes.append(atual)
            elif eh_titulo(t):
                atual = {"lado": lado, "titulo": t, "linhas": []}
                secoes.append(atual)
            else:
                if atual is None:
                    atual = {"lado": lado, "titulo": None, "linhas": []}
                    secoes.append(atual)
                atual["linhas"].append(t)
    vistos, saida = set(), []
    for s in secoes:
        chave = (s["lado"], s["titulo"], "\n".join(s["linhas"]))
        if chave in vistos:
            continue
        vistos.add(chave)
        saida.append({"lado": s["lado"], "titulo": s["titulo"], "texto": "\n".join(s["linhas"])})
    return saida, list(dict.fromkeys(avisos)), [ini]


def notas_de_rodape(ws, linha_max):
    notas = []
    for row in ws.iter_rows(min_row=1, max_row=linha_max, max_col=3):
        for c in row:
            t = txt(c.value)
            if t and len(t) > 30 and re.match(r"^(\(|¹|²|\d\s)", t):
                notas.append(t)
    return notas


def numericos_soltos(ws, ini, fim):
    out = []
    for row in ws.iter_rows(min_row=ini, max_row=fim, max_col=11):
        for c in row:
            if isinstance(c.value, (int, float)) and not isinstance(c.value, bool):
                out.append({"celula": c.coordinate, "valor": c.value})
    return out


def extrair_aba(ws, graficos_aba):
    comp, comp_txt = competencia(ws)
    anual, mensal = tabela_anual(ws), tabela_mensal(ws)
    perfil, patr, linha_perfil = perfil_e_patrimonio(ws)
    secoes, avisos, ini_estatico = textos_estaticos(ws)
    cnpj = next((re.search(r"[\d./-]{14,}", c.value).group(0)
                 for c in achar(ws, lambda t: t.upper().startswith("CNPJ:"))), None)
    graficos = montar_graficos(ws, graficos_aba)
    bench = anual["linhas"][1]["rotulo"] if anual and len(anual["linhas"]) > 1 else None
    notas = notas_de_rodape(ws, ini_estatico[0] if ini_estatico else ws.max_row)
    soltos = (numericos_soltos(ws, linha_perfil or 1, (ini_estatico or [ws.max_row])[0])
              if linha_perfil else [])
    return {
        "versao_schema": SCHEMA,
        "fundo": {"slug": slug(ws.title), "aba": ws.title, "cnpj": cnpj,
                  "benchmark": bench,
                  "nome_oficial": None, "nivel_risco_1_a_5": None, "morningstar_estrelas": None,
                  "premios": []},
        "competencia": comp, "competencia_texto": comp_txt,
        "rentabilidade_anual": anual, "rentabilidade_mensal": mensal,
        "perfil_risco_retorno": perfil, "patrimonio": patr,
        "graficos": graficos, "secoes_texto": secoes, "notas": notas, "avisos": avisos,
        "numericos_soltos_a_confirmar": soltos,
    }


# ----------------------------------------------------------------------------- validação
def _primeiro_numero(d):
    return next((x for x in d.values() if x is not None), None)


def validar(d):
    """erros = números que deveriam bater e não batem; avisos = itens a conferir/completar."""
    erros, avisos = [], []
    anual, mensal = d["rentabilidade_anual"], d["rentabilidade_mensal"]
    if not anual:
        avisos.append("tabela anual não encontrada (layout sem tabela anual?)")
    else:
        rots = [x["rotulo"] for x in anual["linhas"]]
        if len(rots) >= 3 and rots[2].startswith("%"):
            for ano in map(str, anual["anos"]):
                f, b, p = (anual["linhas"][i]["valores"][ano] for i in range(3))
                if None not in (f, b, p) and b and abs(f / b - p) > 1e-6:
                    erros.append(f"anual {ano}: '{rots[2]}' ({p:.4%}) difere de fundo/benchmark "
                                 f"({f / b:.4%})")
    if not mensal:
        avisos.append("tabela mensal não encontrada")
    else:
        for y in mensal:
            for rot, l in y["linhas"].items():
                ms = [m for m in l["meses"] if m is not None]
                if (rot.startswith("%") or "p.p" in rot or rot.lower().startswith("vs")
                        or not ms or l["ano"] is None or not y["exibir_na_lamina"]):
                    continue
                comp = 1.0
                for m in ms:
                    comp *= 1 + m
                if abs((comp - 1) - l["ano"]) > 5e-4:
                    avisos.append(f"mensal {y['ano']} '{rot}': composição dos meses ({comp - 1:.4%}) "
                                  f"difere do 'ANO' ({l['ano']:.4%})")
    por_papel = {}
    for g in d["graficos"]:
        por_papel.setdefault(g["papel"], g)
        if g.get("perdido_na_versao_valor"):
            avisos.append(f"gráfico '{g['papel']}' ({g.get('titulo_na_aba')}): dados perdidos na "
                          f"versão valor - reextrair da planilha original")
    perf = por_papel.get("performance")
    if not perf:
        avisos.append("sem gráfico de performance nesta aba")
    else:
        alvo = next((s for s in perf["series"] if s["tipo_serie"] == "linha"
                     and (s["nome"] or "").lower().startswith(("fundo", "cota"))), None)
        ref = next((l for l in (d["perfil_risco_retorno"] or {}).get("linhas", [])
                    if re.search(r"in[ií]cio", l["rotulo"].lower())), None)
        if alvo and ref:
            ult = next((v for v in reversed(alvo["valores"]) if v is not None), None)
            v = _primeiro_numero(ref["valores"])
            if ult is not None and v is not None and abs(v - ult) > 1e-6:
                erros.append(f"série '{alvo['nome']}' do gráfico termina em {ult:.4%} mas "
                             f"'{ref['rotulo']}' = {v:.4%}")
        if d["competencia"] and perf["datas"]:
            ultima = max(x for x in perf["datas"] if x)
            dias = (dt.date.fromisoformat(d["competencia"]) - dt.date.fromisoformat(ultima)).days
            if dias < 0 or dias > 5:
                erros.append(f"última data do gráfico ({ultima}) distante da competência "
                             f"({d['competencia']})")
    conc = por_papel.get("concentracao_faixa_risco")
    if conc:
        s = sum(v for v in conc["participacao"] if v is not None)
        if abs(s - 1) > 1e-3:
            erros.append(f"concentração por faixa de risco soma {s:.4%} (esperado 100%)")
    comp_g = por_papel.get("composicao")
    if comp_g:
        s = sum(i["participacao"] for i in comp_g["itens"] if i["participacao"] is not None)
        if abs(s - 1) > 1e-3:
            avisos.append(f"composição soma {s:.4%} (pode ser normal se houver posições vendidas/"
                          f"derivativos; conferir)")
    return {"ok": not erros, "erros": erros, "avisos": avisos}


def escrever(d, caminho):
    corpo = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:"
                       f"{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}"
                       for k, v in d.items())
    caminho.write_text("{\n" + corpo + "\n}\n", encoding="utf-8")


# ----------------------------------------------------------------------------- cadastro
# Aba estática de cadastro (todos os fundos da casa, inclusive masters). Colunas por letra,
# a partir da linha CAD["linha_ini"]. Ajuste aqui se a planilha mudar de layout.
CAD = {"linha_ini": 3, "cnpj": "S", "classe": "AE", "nome": "BI",
       "fic_ou_unico": "AJ", "exclusivo": "AK", "fife_master": "AR",
       "risco": "BN", "morningstar": "BO", "premios": "BP"}


def _sn(v):
    """Sim/Não tolerante: True, False ou None (valor vazio ou irreconhecível)."""
    t = unicodedata.normalize("NFKD", str(v or "")).encode("ascii", "ignore").decode().strip().lower()
    if t in ("sim", "s", "true", "1", "x"):
        return True
    if t in ("nao", "n", "false", "0"):
        return False
    return None


def _cnpj_digitos(v):
    """CNPJ só com dígitos (14). Aceita texto ou número: se a célula é numérica (o Excel perde o zero
    à esquerda, mesmo com formato 00000000000000), completa com zeros à esquerda."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        d = str(int(v))
        return d.zfill(14) if 8 <= len(d) <= 14 else None
    d = re.sub(r"\D", "", str(v))
    if len(d) == 13 and re.fullmatch(r"\d+", str(v).strip()):
        d = d.zfill(14)                  # texto numérico sem o zero inicial
    return d if len(d) == 14 else None


def _inteiro(v):
    if isinstance(v, bool) or v is None or str(v).strip() in ("", "-"):
        return None
    try:
        f = float(str(v).replace(",", "."))
    except ValueError:
        return "invalido"
    return int(f) if f == int(f) else "invalido"


def _premios(v):
    """'Prêmio | Quem deu | Data' ; vários prêmios separados por quebra de linha ou ';'."""
    if v is None or str(v).strip() in ("", "-"):
        return [], []
    out, av = [], []
    for parte in re.split(r"[\n;]+", str(v)):
        if not parte.strip():
            continue
        campos = [c.strip() for c in parte.split("|")]
        if len(campos) != 3 or not campos[0]:
            av.append(f"prêmio fora do formato 'Prêmio | Quem deu | Data': '{parte.strip()}'")
            out.append({"premio": parte.strip(), "concedido_por": None, "data": None})
            continue
        out.append({"premio": campos[0], "concedido_por": campos[1] or None, "data": campos[2] or None})
    return out, av


def _formata_cnpj(d):
    return f"{d[:2]}.{d[2:5]}.{d[5:8]}/{d[8:12]}-{d[12:]}"


def achar_aba_cadastro(wb, nome=None):
    if nome:
        return wb[nome]
    for ws in wb.worksheets:
        c = _col(CAD["cnpj"])
        n = sum(1 for r in range(CAD["linha_ini"], min(ws.max_row, CAD["linha_ini"] + 60) + 1)
                if _cnpj_digitos(ws.cell(r, c).value))
        if n >= 10:
            return ws
    return None


def ler_cadastro(ws):
    """Devolve {cnpj: registro} apenas dos fundos que geram lâmina, na ordem da planilha,
    mais a lista de problemas do cadastro (duplicidade, formato)."""
    g = lambda r, k: ws.cell(r, _col(CAD[k])).value
    regs, problemas, vistos, todos = {}, [], {}, {}
    for r in range(CAD["linha_ini"], ws.max_row + 1):
        cnpj = _cnpj_digitos(g(r, "cnpj"))
        if not cnpj:
            continue
        if str(g(r, "encerramento") or "").strip():
            continue
        x, y, af = _sn(g(r, "fic_ou_unico")), _sn(g(r, "exclusivo")), _sn(g(r, "fife_master"))
        todos.setdefault(cnpj, {"linha": r, "nome": txt(g(r, "nome")),
                                "flags": {k: g(r, k) for k in ("fic_ou_unico", "exclusivo", "fife_master")}})
        if x and y is False:
            estrutura = "fic_ou_unico"
        elif y:
            estrutura = "exclusivo"
        elif af and x is False:
            estrutura = "fife_master"
        else:
            continue                                   # master/feeder interno: sem lâmina
        if cnpj in vistos:
            problemas.append(f"CNPJ {cnpj} duplicado entre as linhas {vistos[cnpj]} e {r} do cadastro")
            continue
        vistos[cnpj] = r
        avs, erros = [], []
        risco, estr = _inteiro(g(r, "risco")), _inteiro(g(r, "morningstar"))
        if risco == "invalido" or (risco is not None and not 0 <= risco <= 5):
            erros.append(f"risco inválido no cadastro (linha {r}): {g(r, 'risco')!r} (esperado 0 a 5 ou vazio)")
            risco = None
        if estr == "invalido" or (estr is not None and not 1 <= estr <= 5):
            erros.append(f"estrelas Morningstar inválidas no cadastro (linha {r}): "
                         f"{g(r, 'morningstar')!r} (esperado 1 a 5 ou vazio)")
            estr = None
        premios, av_p = _premios(g(r, "premios"))
        avs += [f"{a} (linha {r})" for a in av_p]
        nome, classe = txt(g(r, "nome")), txt(g(r, "classe"))
        for rot, val in (("nome oficial (coluna " + CAD["nome"] + ")", nome),
                         ("classe (coluna " + CAD["classe"] + ")", classe)):
            if not val:
                avs.append(f"{rot} vazio no cadastro (linha {r})")
        regs[cnpj] = {"linha": r, "ordem": len(regs) + 1, "estrutura": estrutura,
                      "nome_oficial": nome, "classe": classe, "mfo_exclusivo": bool(y),
                      "nivel_risco_1_a_5": risco, "morningstar_estrelas": estr, "premios": premios,
                      "_erros": erros, "_avisos": avs}
    regs["__todos__"] = todos
    return regs, problemas


# ----------------------------------------------------------------------------- saída
def gerar_manifest(raiz):
    """manifest.json na raiz da saída: alimenta menu lateral, seletor de fundo/classe e de mês.
    Reconstruído a cada execução a partir de todas as pastas AAAA-MM com index.json (nunca apaga mês)."""
    comps = []
    for idx in sorted(raiz.glob("[0-9][0-9][0-9][0-9]-[0-9][0-9]/index.json"), reverse=True):
        itens = json.loads(idx.read_text(encoding="utf-8"))
        itens.sort(key=lambda i: (i.get("ordem") is None, i.get("ordem") or 0, i["slug"]))
        comps.append({"id": idx.parent.name,
                      "competencia": next((i["competencia"] for i in itens if i["competencia"]), None),
                      "fundos": [{"slug": i["slug"], "ordem": i.get("ordem"),
                                  "nome_oficial": i.get("nome_oficial"),
                                  "classe": i.get("classe"), "mfo_exclusivo": i.get("mfo_exclusivo", False),
                                  "benchmark": i.get("benchmark"),
                                  "nome_interno": i.get("nome_interno"), "classificacao_anbima": i.get("classificacao_anbima"), "grupo_anbima": i.get("grupo_anbima"),
                                  "erros": len(i.get("erros", []))} for i in itens]})
    manifest = {"versao_schema": SCHEMA,
                "gerado_em": dt.datetime.now().isoformat(timespec="seconds"),
                "competencia_mais_recente": comps[0]["id"] if comps else None,
                "competencias": comps}
    (raiz / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1),
                                        encoding="utf-8")
    return manifest


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("xlsx")
    ap.add_argument("--saida", default="laminas_json")
    ap.add_argument("--cadastro-arquivo", help="xlsx separado com a aba de cadastro "
                                                "(padrão: aba de cadastro dentro do próprio xlsx)")
    ap.add_argument("--aba-cadastro", help="nome da aba de cadastro (padrão: detecta pela coluna de CNPJ)")
    ap.add_argument("--meta", help="JSON {slug: {campo: valor}} - só para campos que o cadastro não traz")
    ap.add_argument("--pular-existentes", action="store_true",
                    help="se o mês já existir (congelado) e não houver --regerar, não faz nada e sai sem erro")
    ap.add_argument("--exigir-sem-erros", action="store_true",
                    help="se houver qualquer erro (fundos ou cadastro), não grava nada e sai com código 1")
    ap.add_argument("--regerar", nargs="?", const="todos", metavar="SLUGS",
                    help="permite refazer um mês que já existe: 'todos' ou slugs separados por vírgula. "
                         "O JSON anterior é guardado em <mês>/_anteriores/<data-hora>/")
    a = ap.parse_args()
    meta = json.loads(Path(a.meta).read_text(encoding="utf-8")) if a.meta else {}
    wb = openpyxl.load_workbook(a.xlsx, data_only=True)
    graficos = mapa_graficos(a.xlsx)

    wb_cad = openpyxl.load_workbook(a.cadastro_arquivo, data_only=True) if a.cadastro_arquivo else wb
    ws_cad = achar_aba_cadastro(wb_cad, a.aba_cadastro)
    cadastro, prob_cad, todos_cad = ({}, [], {})
    if ws_cad is None:
        print("ATENÇÃO: aba de cadastro não encontrada; usando só --meta")
    else:
        cadastro, prob_cad = ler_cadastro(ws_cad)
        todos_cad = cadastro.pop("__todos__")
        print(f"cadastro: aba '{ws_cad.title}' -> {len(cadastro)} fundos com lâmina")
        print("  colunas lidas (cabeçalho na linha acima dos dados - confira se são as esperadas):")
        for k, col in CAD.items():
            if k == "linha_ini":
                continue
            cab = " / ".join(str(ws_cad.cell(r, _col(col)).value) for r in range(1, CAD["linha_ini"])
                             if ws_cad.cell(r, _col(col)).value)
            print(f"    {k:<13} {col:<3} {cab or '(sem cabeçalho)'}")

    docs, comps, usados = [], set(), set()
    for ws in wb.worksheets:
        if ws.sheet_state != "visible" or ws is ws_cad:
            continue
        d = extrair_aba(ws, graficos.get(ws.title, []))
        f = d["fundo"]
        cnpj_d = _cnpj_digitos(f["cnpj"])
        extra_erros, extra_avisos = [], []
        if not cnpj_d:
            extra_erros.append(f"aba '{ws.title}' sem CNPJ (esperado uma célula 'CNPJ: 00.000.000/0000-00')")
        reg = cadastro.get(cnpj_d) if cadastro and cnpj_d else None
        if reg:
            usados.add(cnpj_d)
            for k in ("nome_oficial", "classe", "mfo_exclusivo", "nivel_risco_1_a_5",
                      "morningstar_estrelas", "premios", "ordem"):
                f[k] = reg[k]
            f["estrutura"] = reg["estrutura"]
            extra_erros += reg["_erros"]
            extra_avisos += reg["_avisos"]
        elif cadastro and cnpj_d:
            t = todos_cad.get(cnpj_d)
            if t:
                fl = ", ".join(f"{CAD[k]}={'(vazio)' if v in (None, '') else v}" for k, v in t["flags"].items())
                extra_erros.append(f"CNPJ {f['cnpj']} da aba '{ws.title}' está no cadastro (linha {t['linha']}, "
                                   f"'{t['nome']}') mas as colunas de regra não dão lâmina: {fl}")
            else:
                extra_erros.append(f"CNPJ {f['cnpj']} da aba '{ws.title}' não consta na coluna "
                                   f"{CAD['cnpj']} do cadastro")
        f.update(meta.get(f["slug"], {}))               # meta só complementa/sobrepõe se pedido
        f.setdefault("classe", None)
        f.setdefault("mfo_exclusivo", False)
        f.setdefault("ordem", None)
        d["campos_manuais_pendentes"] = [k for k in ("nome_oficial", "classe")
                                         if not f.get(k)]
        d["validacao"] = validar(d)
        d["validacao"]["erros"] += extra_erros
        d["validacao"]["avisos"] += extra_avisos
        d["validacao"]["ok"] = not d["validacao"]["erros"]
        docs.append(d)
        comps.add(d["competencia"])
    comp = sorted(c for c in comps if c)[-1] if comps else "sem-competencia"
    if len(comps) > 1:
        print(f"ATENÇÃO: abas com competências diferentes: {sorted(map(str, comps))}")

    conferencia = list(prob_cad) + [
        f"cadastro (linha {r['linha']}, CNPJ {c}, '{r['nome_oficial']}') tem lâmina pela regra, "
        f"mas não há aba correspondente no Excel" for c, r in cadastro.items() if c not in usados]

    # ---- congelamento: mês existente só é refeito com --regerar
    pasta = Path(a.saida) / comp[:7]
    existe = (pasta / "index.json").exists()
    alvo = None
    if existe and not a.regerar and a.pular_existentes:
        print(f"{pasta} já existe (congelado): pulado")
        gerar_manifest(Path(a.saida))
        return
    if a.exigir_sem_erros:
        problemas = [f"[{d['fundo']['slug']}] {e}" for d in docs for e in d["validacao"]["erros"]] + conferencia
        if problemas:
            print(f"ERROS ({len(problemas)}) - nada foi gravado em {pasta}:")
            for x in problemas:
                print("  !", x)
            raise SystemExit(1)
    if existe:
        if not a.regerar:
            raise SystemExit(f"{pasta} já existe e é congelado. Para refazer use --regerar todos "
                             f"ou --regerar slug1,slug2 (o JSON anterior é guardado).")
        alvo = None if a.regerar == "todos" else {x.strip() for x in a.regerar.split(",")}
        docs = [d for d in docs if alvo is None or d["fundo"]["slug"] in alvo]
        if alvo and not docs:
            raise SystemExit(f"nenhum slug de {sorted(alvo)} encontrado nas abas")
        carimbo = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
        bkp = pasta / "_anteriores" / carimbo
        bkp.mkdir(parents=True, exist_ok=True)
        for d in docs:
            old = pasta / f"{d['fundo']['slug']}.json"
            if old.exists():
                shutil.copy2(old, bkp / old.name)
        shutil.copy2(pasta / "index.json", bkp / "index.json")
    pasta.mkdir(parents=True, exist_ok=True)

    indice = json.loads((pasta / "index.json").read_text(encoding="utf-8")) if existe else []
    indice = {i["slug"]: i for i in indice}
    for d in docs:
        escrever(d, pasta / f"{d['fundo']['slug']}.json")
        indice[d["fundo"]["slug"]] = {
            "slug": d["fundo"]["slug"], "aba": d["fundo"]["aba"], "ordem": d["fundo"].get("ordem"),
            "nome_oficial": d["fundo"].get("nome_oficial"), "classe": d["fundo"].get("classe"),
            "mfo_exclusivo": d["fundo"].get("mfo_exclusivo", False),
            "cnpj": d["fundo"]["cnpj"], "competencia": d["competencia"],
            "benchmark": d["fundo"]["benchmark"],
            "graficos": [g["papel"] for g in d["graficos"]],
            "campos_manuais_pendentes": d["campos_manuais_pendentes"],
            "erros": d["validacao"]["erros"], "avisos": d["validacao"]["avisos"]}
    lista = sorted(indice.values(), key=lambda i: (i.get("ordem") is None, i.get("ordem") or 0, i["slug"]))
    (pasta / "index.json").write_text(json.dumps(lista, ensure_ascii=False, indent=1), encoding="utf-8")
    (pasta / "_conferencia_cadastro.json").write_text(
        json.dumps({"problemas": conferencia}, ensure_ascii=False, indent=1), encoding="utf-8")
    manifest = gerar_manifest(Path(a.saida))
    print(f"{len(docs)} fundos -> {pasta}  |  manifest: {len(manifest['competencias'])} competência(s)")
    for i in lista:
        print(f"- {i['slug']:<22} {i['competencia']}  erros={len(i['erros'])}  "
              f"avisos={len(i['avisos'])}  classe={i['classe']}  mfo={i['mfo_exclusivo']}")
    if cadastro:
        print(f"conferência: {len(usados)} de {len(cadastro)} fundos do cadastro com aba; "
              f"{len(conferencia)} problema(s)")
        for c in conferencia:
            print("  !", c)


if __name__ == "__main__":
    main()
