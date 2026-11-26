#!/usr/bin/env python3
"""Confere se os retornos mensais do fundo e do benchmark são EXATAMENTE os mesmos nos módulos Lâminas e Atribuição.
Para cada mês com os dois módulos gerados, compara rentabilidade_mensal (lâmina) com retorno_mes e benchmark (atribuição).
Grava public/data/performance/AAAA-MM/conferencia.json e imprime 'DIVERGÊNCIA' quando |diferença| > 1e-9. Sai com código 0 (informativo)."""
import argparse, json
from pathlib import Path
TOL = 1e-9
ap = argparse.ArgumentParser(); ap.add_argument("--laminas", default="public/data/laminas"); ap.add_argument("--performance", default="public/data/performance")
ap.add_argument("--config", default="config/performance/fundos.json"); a = ap.parse_args()
cfg = json.loads(Path(a.config).read_text(encoding="utf-8")); mapa = cfg.get("slug_laminas", {}); total = 0
for pm in sorted(Path(a.performance).glob("*/atribuicao.json")):
    mes = pm.parent.name; ano, mm = int(mes[:4]), int(mes[5:])
    at = json.loads(pm.read_text(encoding="utf-8"))["fundos"]; itens = []
    for slug, tag in mapa.items():
        pl = Path(a.laminas) / mes / f"{slug}.json"
        if not pl.exists() or tag not in at: continue
        L = json.loads(pl.read_text(encoding="utf-8"))
        bloco = next((x for x in L.get("rentabilidade_mensal", []) if x.get("ano") == ano), None)
        if not bloco: continue
        lf = bloco["linhas"].get("Fundo", {}).get("meses", [None] * 12)[mm - 1]
        if lf is None: continue
        d = {"slug": slug, "tag": tag, "fundo_lamina": lf, "fundo_atribuicao": at[tag]["retorno_mes"], "dif_fundo": lf - at[tag]["retorno_mes"]}
        bn = at[tag].get("benchmark", {}).get("nome")
        if bn and bn in bloco["linhas"]:
            lb = bloco["linhas"][bn]["meses"][mm - 1]
            if lb is not None: d.update({"benchmark": bn, "bench_lamina": lb, "bench_atribuicao": at[tag]["benchmark"]["retorno_mes"], "dif_bench": lb - at[tag]["benchmark"]["retorno_mes"]})
        d["ok"] = abs(d["dif_fundo"]) <= TOL and abs(d.get("dif_bench", 0)) <= TOL
        if not d["ok"]: total += 1; print(f"DIVERGÊNCIA {mes} {slug}: fundo {d['dif_fundo']:+.2e}  bench {d.get('dif_bench', 0):+.2e}")
        itens.append(d)
    (pm.parent / "conferencia.json").write_text(json.dumps({"mes": mes, "itens": itens, "divergencias": sum(1 for i in itens if not i["ok"])}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{mes}: {len(itens)} fundo(s) conferidos, {sum(1 for i in itens if not i['ok'])} divergência(s)")
