"""Aplica o motor de cálculo (a partir da aba `hist`) aos JSON mensais já gerados por extrair_laminas.py.

Uso (na raiz do repositório):
  python scripts/aplicar_motor.py --hist entrada/2026-10/base_laminas_hist.xlsx --pasta public/data/2026-10 \
         --csv-dir entrada/2026-10 --exigir-sem-erros

Para cada fundo do mês substitui `perfil_risco_retorno` pelo bloco padronizado (o original do Excel é guardado em
`perfil_risco_retorno_excel`) e acrescenta `cascata` (cockpit), `indicadores_estruturais` (CSV) e `motor`.
Mês já processado pelo motor é congelado: só refaz com --regerar (o JSON anterior vai para _anteriores/).
"""
import argparse, datetime as dt, hashlib, json, re, shutil, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pandas as pd
from motor_lamina import EXTRAS, carregar, carregar_aux, carregar_ajustes, aplicar_ajustes, calcular, bloco_padrao
from cascata import carregar_cascata, BLOCOS
from indicadores_estruturais import ler_csv, slug as slug_csv

VERSAO_MOTOR = "1.1"
CSV_OBRIGATORIO = {"Fundamental_CIC", "Long_Biased_FIA"}      # fundos que exibem 'Indicadores estruturais da carteira'
NOTA = ("Volatilidade e VaR calculados sobre a série histórica de cotas do fundo e dos benchmarks, com volatilidade estimada por EWMA "
        "(λ = 0,97). VaR paramétrico (distribuição normal), 95% de confiança, horizonte de 1 dia útil (21 dias úteis "
        "para os fundos de crédito e os multimercados indicados na lâmina). Metodologia distinta do VaR monitorado "
        "pela Equipe de Risco sobre as posições da carteira. Não representa a perda máxima possível.")

NOTA_SHARPE = (" Índice de Sharpe: retorno em excesso ao CDI nos últimos 12 meses dividido pela volatilidade anualizada "
               "do mesmo período (desvio padrão amostral dos retornos diários), para fundo e benchmark.")


def digitos(v):
    d = re.sub(r"\D", "", str(v or ""))
    return d.zfill(14) if len(d) == 13 else d


def escrever(d, caminho):
    corpo = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'), default=float)}"
                       for k, v in d.items())
    caminho.write_text("{\n" + corpo + "\n}\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--hist", required=True); ap.add_argument("--pasta", required=True)
    ap.add_argument("--csv-dir"); ap.add_argument("--regerar", action="store_true")
    ap.add_argument("--exigir-sem-erros", action="store_true")
    a = ap.parse_args()
    pasta = Path(a.pasta)
    indice = json.loads((pasta / "index.json").read_text(encoding="utf-8"))
    docs = {i["slug"]: json.loads((pasta / f"{i['slug']}.json").read_text(encoding="utf-8")) for i in indice}
    # congelamento: só processa fundos que ainda não passaram pelo motor (ou todos, com --regerar)
    alvo = [s for s, d in docs.items() if a.regerar or "motor" not in d]
    if not alvo:
        print(f"{pasta} já foi processado pelo motor (congelado): pulado"); return
    corte = pd.Timestamp(sorted({d["competencia"] for d in docs.values()})[-1])
    bench, fundos, cad = carregar(a.hist)
    por_cnpj = {c["cnpj"]: c for c in cad if c["tem_lamina"]}
    aux = carregar_aux(a.hist, corte)
    cascatas = carregar_cascata(a.hist)
    ajustes = carregar_ajustes(a.hist)
    csvs = {}
    if a.csv_dir:
        for f in Path(a.csv_dir).glob("informacoes_relevantes_*.csv"):
            csvs[slug_csv(f.stem.replace("informacoes_relevantes_", ""))] = f
    sha = hashlib.sha256(Path(a.hist).read_bytes()).hexdigest()[:16]
    problemas, resultados = [], {}
    for slug in alvo:
        d = docs[slug]
        erros, avisos = [], []
        cnpj = digitos(d["fundo"]["cnpj"]); c = por_cnpj.get(cnpj)
        if not c or cnpj not in fundos:
            erros.append("fundo sem cadastro/série na hist (motor não calculou)")
            resultados[slug] = (d, erros, avisos, None); continue
        tag = c["tag"]
        # ajustes futuros (data_ini depois da competência) não valem para este mês; os anteriores e vigentes ficam (e a nota segue aparecendo)
        serie, regs = aplicar_ajustes(fundos[cnpj]["cota"], [x for x in ajustes.get(tag, []) if pd.Timestamp(x["data_ini"]) <= corte])
        calc = calcular(serie, fundos[cnpj]["pl"], bench, corte, c["benchs"] or ["CDI"])
        if "erro" in calc:
            erros.append(calc["erro"]); resultados[slug] = (d, erros, avisos, None); continue
        avisos += [f"série ajustada ({r['data_ini']} a {r['data_fim']}, fator {r['fator']:.6f}): {r['motivo']}" for r in regs]
        novo = {"perfil_risco_retorno": bloco_padrao(cnpj, calc, aux.get(tag), aux), "nota_metodologica": NOTA + (NOTA_SHARPE if "sharpe" in EXTRAS.get(cnpj, []) else ""), "nota_metodologica_marca": "*"}
        if regs:
            novo["ajustes_serie"] = regs
            novo["notas_evento"] = [r["nota_lamina"] for r in regs if r["nota_lamina"]]
        if tag in BLOCOS:
            if tag not in cascatas:
                erros.append("cascata esperada e não encontrada no cockpit")
            else:
                novo["cascata"] = cascatas[tag]
                for j, b in cascatas[tag].items():
                    if b["erro"]: erros.append(f"cascata {j}: {b['erro']}")
                    if b["aviso"]: avisos.append(f"cascata {j}: {b['aviso']}")
                    if abs(b["total"] - (calc["benchmarks"][0]["retornos"]["12"]["fundo"] if j == "12m" else calc["retorno_mes"])) > 0.0005:
                        avisos.append(f"cascata {j}: total ({b['total']*100:.2f}%) difere do retorno calculado pela cota")
        arq = csvs.get(slug_csv(tag))
        if arq:
            ind, e = ler_csv(arq); novo["indicadores_estruturais"] = ind; erros += [f"indicadores: {x}" for x in e]
        elif tag in CSV_OBRIGATORIO:
            erros.append(f"CSV de indicadores estruturais ausente (informacoes_relevantes_{tag}.csv)")
        resultados[slug] = (d, erros, avisos, novo)
    for slug, (d, e, av, n) in resultados.items():
        problemas += [f"[{slug}] {x}" for x in e]
    if a.exigir_sem_erros and problemas:
        print(f"ERROS ({len(problemas)}) - nada foi gravado:"); [print("  !", p) for p in problemas]; raise SystemExit(1)
    if a.regerar:
        bkp = pasta / "_anteriores" / dt.datetime.now().strftime("%Y%m%d-%H%M%S"); bkp.mkdir(parents=True, exist_ok=True)
        for f in list(pasta.glob("*.json")): shutil.copy2(f, bkp / f.name)
    por_slug = {i["slug"]: i for i in indice}
    for slug, (d, e, av, n) in resultados.items():
        if n:
            d.setdefault("perfil_risco_retorno_excel", d.get("perfil_risco_retorno"))
            d.update(n)
            d["motor"] = {"versao": VERSAO_MOTOR, "corte": str(corte.date()), "hist_sha256": sha,
                          "gerado_em": dt.datetime.now().isoformat(timespec="seconds")}
        v = d.setdefault("validacao", {"erros": [], "avisos": []})
        v["erros"] = [x for x in v["erros"] if not x.startswith("motor:")] + [f"motor: {x}" for x in e]
        v["avisos"] = [x for x in v["avisos"] if not x.startswith("motor:")] + [f"motor: {x}" for x in av]
        v["ok"] = not v["erros"]
        escrever(d, pasta / f"{slug}.json")
        por_slug[slug]["erros"], por_slug[slug]["avisos"] = v["erros"], v["avisos"]
    (pasta / "index.json").write_text(json.dumps(list(por_slug.values()), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(resultados)} fundos processados | erros={len(problemas)}")
    for p in problemas: print("  !", p)


if __name__ == "__main__":
    main()
