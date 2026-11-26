#!/usr/bin/env python3
"""Gera public/data/performance/manifest.json: lista de meses disponíveis e fundos (o app lê só isto para montar os filtros)."""
import argparse, json
from pathlib import Path
ap = argparse.ArgumentParser(); ap.add_argument("--saida", default="public/data/performance"); a = ap.parse_args()
raiz = Path(a.saida); meses = []
for p in sorted(raiz.glob("*/atribuicao.json")):
    d = json.loads(p.read_text(encoding="utf-8"))
    meses.append({"mes": d["mes"], "fundos": sorted(d["fundos"]), "avisos": len(d["avisos"]), "erros": len(d["erros"])})
(raiz / "manifest.json").write_text(json.dumps({"meses": meses}, ensure_ascii=False, indent=1), encoding="utf-8")
print("gravado manifest com", len(meses), "mês(es)")
