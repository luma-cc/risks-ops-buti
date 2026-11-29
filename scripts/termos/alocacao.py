"""FASE 2 - Alocação dos termos (substitui a macro termo_click + a aba 'ordens' do cotas.xlsm).

Entradas  (em entrada/termos/):
  alocacao/AAAA-MM-DD.csv   Alocacao.csv do Prime (D0)                     -> a data do nome é a do pregão
  pl/AAAA-MM-DD.csv         PL por fundo (colunas: fundo,pl; 'fundo' = código do app)  -> o mais recente até a data da alocação
Saída: public/data/termos/alocacao.json  (linhas da boleta + alocação já calculada para as 31 combinações dos 5 fundos de termo, com os 3 checks)

Regras (idênticas às do cotas.xlsm):
  linhas  : operações do Alocacao.csv cuja (ativo-base[5 letras], corretora) tem uma perna TER no dia; ordem: corretora, ativo, lado (C antes de V)  [query 'Alocação TERMO']
  rateio  : peso = PL do fundo / soma dos PLs dos fundos marcados;  fundo de MAIOR peso = quantidade da linha - soma dos demais;  os outros = INT(quantidade x peso)
  checks  : 1 quantidades inteiras | 2 soma dos fundos = total da linha | 3 compra = venda: por ativo-base e fundo, (à vista + fracionário F) = termo (T)
  ajuste  : se o check 3 falha, a diferença (termo - à vista) é somada à linha de COMPRA do ativo puro com maior quantidade naquele fundo (1 passada, como a macro); depois o check 3 é refeito
  repasse : coluna REPASSE ESPECIAL = 100 - ((1 - r) / 1.1), com r = % digitado / 100 (feito na tela; não depende da combinação)"""
import argparse, csv, glob, itertools, json, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from comum import dparse, iso, ler_csv, data_do_arquivo

CFG = "config/termos/boleta_fundos.json"
TERMO = ["PLUS_CP_RF", "TOP_CP_RF", "TOP_PREV_FIFE", "Debentures_INFRA_RF", "Excellence_FIM"]


def linhas_da_boleta(csv_path):
    """Query 'Alocação TERMO': mantém as operações que batem (ativo-base, corretora) com alguma perna TER (venda a termo)."""
    rows = ler_csv(csv_path)
    chaves = {(r["Ativo"][:5], r["Corretora Exec"].strip()) for r in rows if r["Market Abbreviation"].strip() == "TER"}
    out = []
    for r in rows:
        if (r["Ativo"][:5], r["Corretora Exec"].strip()) not in chaves: continue
        lado = {"Compra": "C", "Venda": "V"}.get(r["Lado"].strip(), r["Lado"].strip())
        out.append(dict(ativo=r["Ativo"].strip(), lado=lado, qtd=int(float(r["Quantidade"])), preco=float(r["Preço"].replace(",", ".")), corretora=r["Corretora Exec"].strip(),
                        mercado=r["Market Abbreviation"].strip()))
    out.sort(key=lambda x: (x["corretora"], x["ativo"], x["lado"]))          # sort estável: empates mantêm a ordem do arquivo
    for i, x in enumerate(out, 1):
        a = x["ativo"]
        x["n"] = i
        x["tipo"] = "termo" if x["mercado"] == "TER" else ("fracionario" if a.endswith("F") else "vista")
        x["base"] = a[:-1] if x["tipo"] in ("termo", "fracionario") else a
    return out


def ler_pl(raiz, data_aloc):
    cands = sorted(p for p in glob.glob(os.path.join(raiz, "pl", "*.csv")) if data_do_arquivo(p) <= data_aloc)
    if not cands: return None, None
    p = cands[-1]; pl = {}
    for r in ler_csv(p): pl[r["fundo"].strip()] = float(str(r["pl"]).replace(",", "."))
    return pl, data_do_arquivo(p)


def ratear(linhas, pesos, ordem_fundos):
    """Retorna matriz qtd[linha][fundo] (dict fundo->int) e o fundo 'maior' (fica com o resto)."""
    maior = max((f for f in pesos), key=lambda f: (pesos[f], -ordem_fundos.index(f)))      # empate de PL: o primeiro da lista (a planilha daria o resto a todos os empatados)
    M = []
    for l in linhas:
        q = {f: (int(math.floor(l["qtd"] * pesos[f])) if f != maior else 0) for f in pesos}
        q[maior] = l["qtd"] - sum(v for f, v in q.items() if f != maior)
        M.append(q)
    return M, maior


def espelho(linhas, M, fundos):
    """Descasamentos (base, fundo, termo, vista) onde termo != vista(+F)."""
    bases = sorted({l["base"] for l in linhas if l["tipo"] == "termo"})
    bad = []
    for b in bases:
        for f in fundos:
            t = sum(M[i].get(f, 0) for i, l in enumerate(linhas) if l["tipo"] == "termo" and l["base"] == b)
            v = sum(M[i].get(f, 0) for i, l in enumerate(linhas) if l["base"] == b and l["tipo"] in ("vista", "fracionario"))
            if t != v: bad.append((b, f, t, v))
    return bad


def checar(linhas, M, fundos):
    inteiros = all(isinstance(v, int) for q in M for v in q.values())
    soma = all(sum(q.values()) == l["qtd"] for l, q in zip(linhas, M))
    return inteiros, soma, espelho(linhas, M, fundos)


def alocar(linhas, pesos, ordem_fundos):
    M, maior = ratear(linhas, pesos, ordem_fundos); fundos = list(pesos); ajustes = []
    for b, f, t, v in espelho(linhas, M, fundos):
        cand = [(M[i][f], -i, i) for i, l in enumerate(linhas) if l["base"] == b and l["tipo"] == "vista" and l["lado"] == "C" and f in M[i]]
        if not cand: continue
        i = max(cand)[2]; M[i][f] += t - v; ajustes.append(dict(base=b, fundo=f, linha=linhas[i]["n"], delta=t - v))
    inteiros, soma, bad = checar(linhas, M, fundos)
    return dict(pesos={f: round(w, 10) for f, w in pesos.items()}, maior=maior, qtd=[[q.get(f) for f in ordem_fundos] for q in M],
                checks=dict(inteiros=inteiros, soma=soma, espelho=not bad), ajustes=ajustes,
                descasamentos=[dict(base=b, fundo=f, termo=t, vista=v) for b, f, t, v in bad])


def gerar(raiz, saida, data_aloc=None, cfg=CFG):
    arqs = sorted(glob.glob(os.path.join(raiz, "alocacao", "*.csv")))
    if not arqs: print("alocação: sem arquivo em entrada/termos/alocacao/ (nada a fazer)"); return None
    p = arqs[-1] if data_aloc is None else os.path.join(raiz, "alocacao", f"{iso(data_aloc)}.csv")
    d = data_do_arquivo(p); linhas = linhas_da_boleta(p)
    if not any(l["tipo"] == "termo" for l in linhas): print(f"alocação {d:%d/%m/%Y}: nenhuma operação a termo no arquivo"); return None
    fundos_cfg = json.load(open(cfg, encoding="utf-8"))["fundos"]
    pl, pl_data = ler_pl(raiz, d)
    avisos = []
    if pl is None:
        print(f"alocação {d:%d/%m/%Y}: AVISO sem arquivo de PL em entrada/termos/pl/ — linhas geradas, alocação não calculada"); combos = {}
    else:
        falta = [f for f in TERMO if f not in pl]
        if falta: avisos.append("PL ausente para: " + ", ".join(falta))
        combos = {}
        for n in range(1, len(TERMO) + 1):
            for sub in itertools.combinations([f for f in TERMO if f in pl and pl[f] > 0], n):
                tot = sum(pl[f] for f in sub); pesos = {f: pl[f] / tot for f in sub}
                combos["+".join(sub)] = alocar(linhas, pesos, [f["fundo"] for f in fundos_cfg if f["fundo"] in TERMO])
    ord_termo = [f["fundo"] for f in fundos_cfg if f["fundo"] in TERMO]
    obj = dict(data_alocacao=iso(d), arquivo=os.path.basename(p), pl_data=iso(pl_data) if pl_data else None, fundos_termo=ord_termo,
               fundos_boleta=[dict(fundo=f["fundo"], nome_boleta=f["nome_boleta"], conta=f["conta"], termo=f["termo"]) for f in fundos_cfg],
               pl={f: pl.get(f) for f in ord_termo} if pl else None,
               repasse=dict(formula="100 - ((1 - r) / 1.1)", r="percentual digitado / 100 (de -100 a 100)"),
               linhas=[dict(n=l["n"], ativo=l["ativo"], lado=l["lado"], qtd=l["qtd"], preco=l["preco"], corretora=l["corretora"], tipo=l["tipo"], base=l["base"]) for l in linhas],
               resumo=dict(linhas=len(linhas), termos=sum(1 for l in linhas if l["tipo"] == "termo"), ativos=len({l["base"] for l in linhas})),
               combos=combos, avisos=avisos)
    os.makedirs(saida, exist_ok=True)
    novo = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    dest = os.path.join(saida, "alocacao.json"); ant = open(dest, encoding="utf-8").read() if os.path.exists(dest) else None
    if ant != novo: open(dest, "w", encoding="utf-8").write(novo)
    ok = sum(1 for c in combos.values() if all(c["checks"].values()))
    print(f"alocação {d:%d/%m/%Y}: {len(linhas)} linhas ({obj['resumo']['termos']} de termo, {obj['resumo']['ativos']} ativos) | PL de {pl_data:%d/%m/%Y}" if pl_data else f"alocação {d:%d/%m/%Y}: {len(linhas)} linhas", f"| combinações: {len(combos)}, com os 3 checks ok: {ok}", "| gravado" if ant != novo else "| sem mudanças")
    for a in avisos: print("AVISO:", a)
    for k, c in combos.items():
        if not all(c["checks"].values()): print(f"AVISO combinação {k}: checks {c['checks']} descasamentos {c['descasamentos'][:3]}")
    return obj


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--raiz", default="entrada/termos"); ap.add_argument("--saida", default="public/data/termos")
    a = ap.parse_args(); gerar(a.raiz, a.saida)
