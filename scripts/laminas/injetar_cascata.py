#!/usr/bin/env python3
"""Fase 2: grava `cascata` e a rosca "Exposição por classe" (Vila e Jabuticaba) nas lâminas a partir da atribuição de performance,
no lugar das abas cockpit e performance da base.

Para cada fundo de `cascata_laminas` (config/performance/fundos.json), troca o campo `cascata` do JSON da lâmina do mês:
  {"mensal": {itens, total, benchmark, aviso, erro}, "12m": {...}}   (mesmo formato que a lâmina já lê)
- itens: categorias do Lote45 da maior para a menor contribuição (zeros fora), depois "Taxas e provisões (fora do Lote45)"
  (ou "Diferença master → CIC (taxas do CIC)") e "Despesas ADM." por último. Nunca há "Outros".
- total = retorno do fundo na janela; benchmark = o do fundo (o mesmo número do resto da lâmina).
- janela incompleta (12m sem os 12 meses): a janela não é gravada e sai um aviso.
Conferência: o total da cascata deve ser igual ao retorno do fundo e o benchmark igual ao da lâmina (séries mensais da própria lâmina).
Exposição por classe: posição por categoria no último dia do mês (txt do Lote45) ÷ PL da hist, agrupada pelo de-para [DEPARA] EXPOSICAO_CLASSE da support
(regras e fundos que a mostram vêm da própria support). Itens negativos ficam fora da rosca e o resto é reescalado a 100%, como antes.
Idempotente: pode rodar várias vezes e em qualquer ordem em relação aos outros passos. Se a atribuição do mês ainda não existe, não mexe
(a lâmina mantém a cascata que já tinha) e avisa. Sai com código 1 se houver divergência de fechamento."""
import argparse, json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "comum"))   # depara.py compartilhado
import pandas as pd
from depara import carregar_depara
from exposicao_performance import exposicao

TOL = 1e-6
TAXAS = ("Taxas e provisões (fora do Lote45)", "Diferença master → CIC (taxas do CIC)")
ADM = "Despesas ADM."
JANELAS = (("mensal", "mes"), ("12m", "12m"))


def itens_da_janela(cats, rotulos=None):
    fixas = {k: cats[k] for k in (*TAXAS, ADM) if k in cats and abs(cats[k]) > 1e-12}
    livres = sorted(((k, v) for k, v in cats.items() if k not in (*TAXAS, ADM) and abs(v) > 1e-12), key=lambda kv: kv[1], reverse=True)
    rot = lambda k: (rotulos or {}).get(k, k)      # rótulos curtos só nas lâminas (a coluna de nomes é estreita)
    itens = [{"categoria": rot(k), "valor": v} for k, v in livres]
    itens += [{"categoria": rot(k), "valor": fixas[k]} for k in TAXAS if k in fixas]
    if ADM in fixas:
        itens.append({"categoria": rot(ADM), "valor": fixas[ADM]})
    return itens


def serie_lamina(lam, linha):
    """{(ano, mes): retorno} da linha ('Fundo' ou nome do benchmark) em rentabilidade_mensal da lâmina."""
    out = {}
    for b in lam.get("rentabilidade_mensal", []) or []:
        ms = (b.get("linhas", {}).get(linha) or {}).get("meses") or []
        for i, v in enumerate(ms):
            if v is not None:
                out[(b["ano"], i + 1)] = v
    return out


def composto(serie, ano, mes, n):
    x, a, m = 1.0, ano, mes
    for _ in range(n):
        if (a, m) not in serie:
            return None
        x *= 1 + serie[(a, m)]
        m -= 1
        if m == 0:
            a, m = a - 1, 12
    return x - 1


def montar(tag, jan, lam, ano, mes, rotulos=None):
    """Retorna (cascata, avisos, erros)."""
    out, avisos, erros = {}, [], []
    for chave, nome_jan in JANELAS:
        j = jan.get(nome_jan)
        if not j or j.get("retorno") is None:
            avisos.append(f"{chave}: sem dados na atribuição")
            continue
        if not j.get("completa"):
            avisos.append(f"{chave}: janela incompleta na atribuição ({j.get('meses')} de {j.get('meses_esperados')} meses); não gravada")
            continue
        itens = itens_da_janela(j["categorias"], rotulos)
        bloco = {"itens": itens, "total": j["retorno"], "benchmark": None, "aviso": None, "erro": None}
        n = 1 if chave == "mensal" else 12
        # total = retorno do fundo nas séries da própria lâmina
        ref = composto(serie_lamina(lam, "Fundo"), ano, mes, n)
        if ref is not None and abs(ref - j["retorno"]) > TOL:
            erros.append(f"{chave}: total da cascata ({j['retorno']*100:.4f}%) difere do retorno do fundo na lâmina ({ref*100:.4f}%)")
        soma = sum(i["valor"] for i in itens)
        if abs(soma - j["retorno"]) > TOL:
            erros.append(f"{chave}: soma das categorias ({soma*100:.4f}%) não fecha com o total ({j['retorno']*100:.4f}%)")
        b = j.get("benchmark")
        if b:
            bench = {"nome": b["nome"], "valor": b["retorno"]}
            rb = composto(serie_lamina(lam, b["nome"]), ano, mes, n)
            if rb is not None:
                if abs(rb - b["retorno"]) > TOL:
                    avisos.append(f"{chave}: benchmark {b['nome']} da atribuição ({b['retorno']*100:.4f}%) difere da lâmina ({rb*100:.4f}%); usei o da lâmina")
                bench["valor"] = rb
            bloco["benchmark"] = bench
        out[chave] = bloco
    return out, avisos, erros


def achar_base(mes, raiz="entrada"):
    """base_laminas_hist.xlsx do próprio mês; senão, a mais recente."""
    p = Path(raiz) / mes / "laminas" / "base_laminas_hist.xlsx"
    if p.exists():
        return p
    todas = sorted(Path(raiz).glob("*/laminas/base_laminas_hist.xlsx"))
    return todas[-1] if todas else None


def montar_exposicao(tag, ef, regras):
    """Retorna (composicao, avisos) ou (None, avisos). ef = fundos[tag]['exposicao_final'] da atribuição."""
    avisos = []
    df = pd.DataFrame([(tag, c, v) for c, v in ef["posicao"].items()], columns=["fundo", "cat", "pos"])
    r = exposicao(df, tag, regras, ef["pl"])
    if r is None:
        return None, ["exposição por classe: sem posições do fundo na atribuição"]
    itens, soma, fora = r
    if soma > 1.05:
        return None, [f"exposição por classe soma {soma*100:.1f}% do PL (posições acima do PL); gráfico não gerado, revisar os txts/de-para"]
    neg = sum(i["participacao"] for i in itens if i["participacao"] < 0)
    pos = [dict(i) for i in itens if i["participacao"] > 1e-9]
    resid = 1 - soma
    if resid > 1e-9:
        pos.append({"nome": "Outros", "participacao": resid, "residuo": True})
    base = sum(i["participacao"] for i in pos)
    for i in pos:
        i["participacao_bruta"] = i["participacao"]
        i["participacao"] = i["participacao"] / base
    if neg < -1e-9:
        avisos.append(f"exposição por classe: posições negativas ({neg*100:.1f}% do PL) fora do gráfico; fatias reescaladas sobre {base*100:.1f}%")
    if abs(resid) > 0.01:
        avisos.append(f"exposição por classe: 'Outros' = {resid*100:.1f}% do PL (categorias fora do de-para: {fora})")
    return {"titulo": "Exposição por classe", "itens": pos, "base_positivos": base, "negativos_omitidos": neg, "sem_legenda": True}, avisos


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--laminas", default="public/data/laminas")
    ap.add_argument("--performance", default="public/data/performance")
    ap.add_argument("--config", default="config/performance/fundos.json")
    ap.add_argument("--mes", default="auto", help="AAAA-MM ou 'auto' (todos os meses que têm lâmina e atribuição)")
    a = ap.parse_args()
    cfg = json.loads(Path(a.config).read_text(encoding="utf-8"))
    alvo = cfg.get("cascata_laminas", [])
    tag_slug = {t: s for s, t in cfg.get("slug_laminas", {}).items()}
    meses = [a.mes] if a.mes != "auto" else sorted(p.name for p in Path(a.laminas).iterdir() if p.is_dir() and len(p.name) == 7 and p.name[:4].isdigit())
    problemas = 0
    for mes in meses:
        ano, mm = int(mes[:4]), int(mes[5:])
        pj = Path(a.performance) / mes / "janelas.json"
        if not pj.exists():
            print(f"{mes}: atribuição de performance ainda não gerada; cascatas das lâminas mantidas como estão")
            continue
        jan = json.loads(pj.read_text(encoding="utf-8"))["fundos"]
        atr = json.loads((Path(a.performance) / mes / "atribuicao.json").read_text(encoding="utf-8"))["fundos"]
        # --- exposição por classe (Vila, Jabuticaba): vem dos txts, não mais da aba performance
        base_x = achar_base(mes)
        if base_x:
            regras = carregar_depara(base_x)[0]["EXPOSICAO_CLASSE"]
            for tag in sorted({r[0] for r in regras}):
                slug = tag_slug.get(tag); pl = Path(a.laminas) / mes / f"{slug}.json" if slug else None
                if not pl or not pl.exists():
                    continue
                if tag not in atr or "exposicao_final" not in atr[tag]:
                    print(f"{mes} {tag}: sem posição na atribuição do mês; exposição por classe mantida como estava"); continue
                lam = json.loads(pl.read_text(encoding="utf-8")); ef = atr[tag]["exposicao_final"]
                if str(lam.get("competencia"))[:10] != ef["data"]:
                    print(f"AVISO {mes} {tag}: data da posição nos txts ({ef['data']}) difere da competência da lâmina ({lam.get('competencia')}); exposição não alterada"); continue
                comp, av = montar_exposicao(tag, ef, regras)
                for x in av: print(f"AVISO {mes} {tag}: {x}")
                if comp and comp != lam.get("composicao"):
                    ant = {i["nome"]: i.get("participacao_bruta", 0) for i in (lam.get("composicao") or {}).get("itens", [])}
                    dmax = max([abs(i["participacao_bruta"] - ant.get(i["nome"], 0)) for i in comp["itens"]] + [abs(v) for k, v in ant.items() if k not in {i["nome"] for i in comp["itens"]}])
                    if ant and dmax > 1e-4:
                        print(f"AVISO {mes} {tag}: exposição por classe mudou em relação à anterior (maior diferença {dmax*100:.2f} p.p. do PL); conferir")
                    lam["composicao"] = comp
                    lam.setdefault("motor", {})["exposicao_fonte"] = "atribuição de performance"
                    pl.write_text(json.dumps(lam, ensure_ascii=False, indent=1), encoding="utf-8")
                    print(f"{mes} {tag}: exposição por classe gravada em {pl.name}")
        for tag in alvo:
            slug = tag_slug.get(tag)
            pl = Path(a.laminas) / mes / f"{slug}.json" if slug else None
            if not pl or not pl.exists():
                continue
            if tag not in jan:
                print(f"{mes} {tag}: fundo não está na atribuição do mês; cascata mantida como estava")
                continue
            lam = json.loads(pl.read_text(encoding="utf-8"))
            casc, av, er = montar(tag, jan[tag], lam, ano, mm, cfg.get("rotulos_laminas"))
            for x in av: print(f"AVISO {mes} {tag}: {x}")
            for x in er: print(f"ERRO  {mes} {tag}: {x}"); problemas += 1
            if er or not casc:
                continue
            # janela que não pôde ser gravada: preserva o que a lâmina já tinha para ela (legado), sem inventar
            antiga = lam.get("cascata") or {}
            for k, v in antiga.items():
                casc.setdefault(k, v)
            if casc == antiga:
                continue
            lam["cascata"] = casc
            lam.setdefault("motor", {})["cascata_fonte"] = "atribuição de performance"
            pl.write_text(json.dumps(lam, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"{mes} {tag}: cascata gravada em {pl.name} (janelas: {', '.join(casc)})")
    if problemas:
        print(f"{problemas} problema(s) de fechamento: revisar")
        sys.exit(1)


if __name__ == "__main__":
    main()
