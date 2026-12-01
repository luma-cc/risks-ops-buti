#!/usr/bin/env python3
"""Janelas de atribuição (Mês, Ano, 12m, 24m, Desde o início) a partir dos meses já processados.

Lê public/data/performance/AAAA-MM/atribuicao.json (todos os meses até o de referência) e grava
public/data/performance/AAAA-MM/janelas.json.
Método: ligação de Carino entre meses. Para a janela com retorno R = Π(1+R_m) − 1 e K = ln(1+R)/R,
a contribuição de cada categoria é Σ_m C_m · K_m / K  — a soma das categorias é IGUAL ao retorno da janela (sem "Outros").
Janela sem histórico suficiente é marcada completa=false (o app mostra "—").
"""
import argparse, json, math, sys
from pathlib import Path

def k(r): return 1.0 if abs(r) < 1e-12 else math.log1p(r) / r

def janela(meses):
    """meses: lista de (retorno_m, {cat: contrib_m}). Devolve (R, {cat: contrib})."""
    R = 1.0
    for r, _ in meses: R *= 1 + r
    R -= 1; K = k(R); out = {}
    for r, c in meses:
        f = k(r) / K
        for cat, v in c.items(): out[cat] = out.get(cat, 0.0) + v * f
    return R, out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--saida", default="public/data/performance"); ap.add_argument("--mes", required=True)
    a = ap.parse_args(); raiz = Path(a.saida)
    meses = sorted(p.parent.name for p in raiz.glob("*/atribuicao.json") if p.parent.name <= a.mes)
    brutos = {m: json.loads((raiz / m / "atribuicao.json").read_text(encoding="utf-8")) for m in meses}
    dados = {m: b["fundos"] for m, b in brutos.items()}
    ano = a.mes[:4]; out = {"mes": a.mes, "janelas": ["mes", "ano", "6m", "12m", "24m", "inicio"], "fundos": {}}
    fundos = sorted(dados[a.mes]) if a.mes in dados else []
    # meses consecutivos esperados
    def retro(n):
        y, m = map(int, a.mes.split("-")); r = []
        for _ in range(n):
            r.append(f"{y}-{m:02d}"); m -= 1
            if m == 0: y, m = y - 1, 12
        return list(reversed(r))
    for f in fundos:
        d = {}
        for nome, alvo in (("mes", [a.mes]), ("ano", [m for m in retro(12) if m.startswith(ano)]), ("6m", retro(6)), ("12m", retro(12)), ("24m", retro(24))):
            ok = [m for m in alvo if m in dados and f in dados[m]]
            completa = len(ok) == len(alvo)
            if ok:
                R, c = janela([(dados[m][f]["retorno_mes"], dados[m][f]["contribuicao_mes"]) for m in ok])
                d[nome] = {"retorno": R, "categorias": {k_: v for k_, v in sorted(c.items()) if abs(v) > 1e-12}, "completa": completa, "meses": len(ok), "meses_esperados": len(alvo)}
            else: d[nome] = {"retorno": None, "categorias": {}, "completa": False, "meses": 0, "meses_esperados": len(alvo)}
        ok = [m for m in meses if f in dados[m]]
        R, c = janela([(dados[m][f]["retorno_mes"], dados[m][f]["contribuicao_mes"]) for m in ok])
        # benchmark do fundo, composto na mesma janela
        for nome, alvo in (("mes", [a.mes]), ("ano", [m for m in retro(12) if m.startswith(ano)]), ("6m", retro(6)), ("12m", retro(12)), ("24m", retro(24))):
            bs = [dados[m][f]["benchmark"] for m in alvo if m in dados and f in dados[m] and dados[m][f].get("benchmark")]
            if bs and len(bs) == len([m for m in alvo if m in dados and f in dados[m]]) and d[nome]["retorno"] is not None:
                x = 1.0
                for u in bs: x *= 1 + u["retorno_mes"]
                d[nome]["benchmark"] = {"nome": bs[-1]["nome"], "retorno": x - 1}
        d["inicio"] = {"retorno": R, "categorias": {k_: v for k_, v in sorted(c.items()) if abs(v) > 1e-12}, "completa": True, "meses": len(ok), "desde": ok[0]}
        bs = [dados[m][f]["benchmark"] for m in ok if dados[m][f].get("benchmark")]
        if bs and len(bs) == len(ok):
            x = 1.0
            for u in bs: x *= 1 + u["retorno_mes"]
            d["inicio"]["benchmark"] = {"nome": bs[-1]["nome"], "retorno": x - 1}
        out["fundos"][f] = d
    (raiz / a.mes / "janelas.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("gravado", raiz / a.mes / "janelas.json")

if __name__ == "__main__": main()
