#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
criar_mes_base.py - cria o ESQUELETO dos JSONs de um mês SEM o Excel mensal (AAAA-MM.xlsx).

O Excel mensal só fornecia a "casca" de cada lâmina (identificação do fundo, textos da página 2, notas de
rodapé, aviso legal). Tudo o que muda mês a mês já vem da base_laminas_hist.xlsx (cotas, PL, benchmarks,
support, aux, cockpit). Este script copia a casca do mês anterior e atualiza, a partir da hist:
  - competência (último dia útil do mês com dados na hist);
  - cadastro de cada fundo (support): nome oficial, classe, risco, Morningstar, prêmios, estrutura, benchmark, ordem.
Depois o aplicar_motor.py calcula tudo o mais (tabelas, perfil, gráficos, cascata, composição, patrimônio).

Uso:
    python scripts/laminas/criar_mes_base.py --hist entrada/2026-11/laminas/base_laminas_hist.xlsx --mes 2026-11 --saida public/data/laminas

Se o fundo não existia no mês anterior (fundo NOVO), não há casca para copiar: o script avisa e sai com erro;
nesse caso suba o Excel do mês (AAAA-MM.xlsx), como antes.
"""
import argparse
import copy
import datetime as dt
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "comum"))
from motor_lamina import carregar
from aplicar_motor import escrever
from extrair_laminas import _premios, _inteiro, _formata_cnpj, gerar_manifest

MESES_PT = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]
# campos que o motor (ou o cadastro) recalcula: não podem herdar o valor do mês anterior
DESCARTAR = ("motor", "perfil_risco_retorno", "rentabilidade_anual", "rentabilidade_mensal", "rentabilidade_meta", "grafico_performance",
             "cascata", "concentracao_faixa_risco", "composicao", "indicadores_estruturais", "ajustes_serie", "notas_evento",
             "nota_metodologica", "nota_metodologica_marca")


def mes_anterior(raiz, mes):
    pastas = sorted(p.parent.name for p in raiz.glob("[0-9][0-9][0-9][0-9]-[0-9][0-9]/index.json") if p.parent.name < mes)
    return raiz / pastas[-1] if pastas else None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--hist", required=True)
    ap.add_argument("--mes", required=True, help="AAAA-MM")
    ap.add_argument("--saida", default="public/data/laminas")
    ap.add_argument("--anterior", help="pasta do mês-base (padrão: o mês mais recente anterior em --saida)")
    a = ap.parse_args()
    raiz = Path(a.saida); pasta = raiz / a.mes
    base = Path(a.anterior) if a.anterior else mes_anterior(raiz, a.mes)
    if base is None or not (base / "index.json").exists():
        raise SystemExit(f"não há mês anterior em {raiz} para servir de base; suba o Excel do mês (AAAA-MM.xlsx)")
    if (pasta / "index.json").exists():
        raise SystemExit(f"{pasta} já existe (congelado)")
    indice_base = json.loads((base / "index.json").read_text(encoding="utf-8"))
    prev = {}
    for i in indice_base:
        d = json.loads((base / f"{i['slug']}.json").read_text(encoding="utf-8"))
        prev["".join(ch for ch in d["fundo"]["cnpj"] if ch.isdigit())] = d
    bench, fundos, cad = carregar(a.hist)
    ano, m = map(int, a.mes.split("-"))
    fim = pd.Timestamp(ano, m, 1) + pd.offsets.MonthEnd(0)
    datas = [d for d in next(iter(bench.values())).dropna().index if d <= fim]
    if not datas or datas[-1].to_period("M") != fim.to_period("M"):
        raise SystemExit(f"a hist não tem dados em {a.mes} (última data até o fim do mês: {datas[-1].date() if datas else 'nenhuma'})")
    corte = datas[-1]
    texto_comp = f"{corte.day} de {MESES_PT[corte.month]} de {corte.year}"
    problemas, avisos_geral, docs, indice = [], [], [], []
    lamina = [c for c in cad if c["tem_lamina"]]
    usados = set()
    for ordem, c in enumerate(lamina, 1):
        cnpj = c["cnpj"]
        d0 = prev.get(cnpj)
        if d0 is None:
            problemas.append(f"fundo novo na hist ({c['nome']}, CNPJ {cnpj}): sem casca no mês anterior; suba o Excel do mês (AAAA-MM.xlsx)")
            continue
        usados.add(cnpj)
        d = copy.deepcopy(d0)
        for k in list(d):
            if k in DESCARTAR or k.endswith("_excel"):
                d.pop(k)
        f = d["fundo"]
        f["ordem"] = ordem
        f["nome_oficial"] = str(c["nome"]).strip() if c.get("nome") else f.get("nome_oficial")
        f["classe"] = c.get("classe") or f.get("classe")
        f["mfo_exclusivo"] = bool(c.get("excl"))
        f["estrutura"] = "fic_ou_unico" if (c.get("fic") and c.get("excl") is False) else "exclusivo" if c.get("excl") else "fife_master"
        r = _inteiro(c.get("risco")); f["nivel_risco_1_a_5"] = r if isinstance(r, int) and 0 <= r <= 5 else None
        e = _inteiro(c.get("estrelas")); f["morningstar_estrelas"] = e if isinstance(e, int) and 1 <= e <= 5 else None
        f["premios"], av_p = _premios(c.get("premios"))
        norm = lambda t: "".join(ch for ch in str(t or "").upper() if ch.isalnum())
        if c.get("benchs") and norm(c["benchs"][0]) != norm(f.get("benchmark")):   # só troca se o benchmark mudou de fato (mantém o rótulo, ex.: 'IMA-B 5')
            f["benchmark"] = c["benchs"][0]
        d["competencia"], d["competencia_texto"] = str(corte.date()), texto_comp
        d["graficos"] = []
        d["numericos_soltos_a_confirmar"] = []
        d["campos_manuais_pendentes"] = [k for k in ("nome_oficial", "classe") if not f.get(k)]
        d["validacao"] = {"ok": True, "erros": [], "avisos": [f"{x} ({c['nome']})" for x in av_p]}
        docs.append(d)
        indice.append({"slug": f["slug"], "aba": f.get("aba"), "ordem": ordem, "nome_oficial": f["nome_oficial"], "classe": f["classe"],
                       "mfo_exclusivo": f["mfo_exclusivo"], "cnpj": f["cnpj"], "competencia": d["competencia"], "benchmark": f.get("benchmark"),
                       "graficos": [], "campos_manuais_pendentes": d["campos_manuais_pendentes"], "erros": [], "avisos": d["validacao"]["avisos"]})
    for cnpj, d0 in prev.items():
        if cnpj not in usados:
            avisos_geral.append(f"o fundo {d0['fundo']['slug']} existia em {base.name} e não tem mais lâmina pela support: ficou de fora de {a.mes}")
    if problemas:
        print(f"ERROS ({len(problemas)}) - nada foi gravado:"); [print("  !", p) for p in problemas]; raise SystemExit(1)
    pasta.mkdir(parents=True, exist_ok=True)
    for d in docs:
        escrever(d, pasta / f"{d['fundo']['slug']}.json")
    (pasta / "index.json").write_text(json.dumps(indice, ensure_ascii=False, indent=1), encoding="utf-8")
    (pasta / "_conferencia_cadastro.json").write_text(json.dumps({"problemas": avisos_geral}, ensure_ascii=False, indent=1), encoding="utf-8")
    gerar_manifest(raiz)
    print(f"{len(docs)} fundos -> {pasta} (casca de {base.name}; competência {corte.date()})")
    for x in avisos_geral:
        print("  AVISO", x)


if __name__ == "__main__":
    main()
