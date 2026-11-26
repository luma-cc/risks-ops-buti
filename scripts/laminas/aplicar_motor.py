"""Aplica o motor de cálculo (a partir da aba `hist`) aos JSON mensais já gerados por extrair_laminas.py.

Uso (na raiz do repositório):
  python scripts/laminas/aplicar_motor.py --hist entrada/2026-10/laminas/base_laminas_hist.xlsx --pasta public/data/laminas/2026-10 \
         --csv-dir entrada/2026-10/laminas --exigir-sem-erros

Para cada fundo do mês substitui `perfil_risco_retorno` pelo bloco padronizado (o original do Excel é guardado em
`perfil_risco_retorno_excel`) e acrescenta `cascata` (cockpit), `indicadores_estruturais` (CSV) e `motor`.
Mês já processado pelo motor é congelado: só refaz com --regerar (o JSON anterior vai para _anteriores/).
"""
import re, argparse, datetime as dt, hashlib, json, re, shutil, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "comum"))   # motor_lamina.py e depara.py (compartilhados entre módulos)
import pandas as pd
from tabelas_hist import calcular_tabelas
from composicao_aux import carregar_composicao_aux, montar_graficos, definir_mapas, carregar_exposicao_setor
from depara import carregar_depara
from series_graficos import gerar as gerar_serie
from exposicao_performance import carregar_performance, exposicao
from motor_lamina import EXTRAS, carregar, carregar_aux, carregar_ajustes, aplicar_ajustes, calcular, bloco_padrao
from cascata import carregar_cascata, BLOCOS
from indicadores_estruturais import ler_csv, slug as slug_csv

VERSAO_MOTOR = "3.9"
CSV_OBRIGATORIO = {"Fundamental_CIC", "Long_Biased_FIA"}      # fundos que exibem 'Indicadores estruturais da carteira'
def nota_metodologica(extras):
    """Nota de rodapé específica de cada fundo: só fala de VaR se a lâmina mostra VaR, e só no horizonte daquele fundo."""
    var21, var1 = "var_21du" in extras, "var_1du" in extras
    t = ("Volatilidade e VaR calculados" if (var21 or var1) else "Volatilidade calculada")
    t += (" sobre a série histórica de cotas do fundo e dos benchmarks, com volatilidade estimada por EWMA (λ = 0,97), "
          "calculada em desvio da média móvel exponencial dos retornos diários e anualizada por √252.")
    if var21 or var1:
        t += f" VaR paramétrico (distribuição normal), 95% de confiança, horizonte de {'21 dias úteis' if var21 else '1 dia útil'}."
    return t


NOTA_SHARPE = (" Índice de Sharpe: retorno em excesso ao CDI nos últimos 12 meses dividido pela volatilidade anualizada "
               "do mesmo período (desvio padrão amostral dos retornos diários), para fundo e benchmark.")


K_SALTO = 8.0                                  # múltiplos do desvio robusto (MAD) da própria série que disparam o aviso
PISO_SALTO = {"padrao": 0.0025, "acoes": 0.05}  # piso do limite (0,25% fundos de renda fixa/crédito/multi; 5% fundos de ações)


def avisos_saltos(serie, corte, acoes, bench_series=(), janela=252):
    """Avisos (nunca erros) para saltos diários anormais de cota na janela recente: indicam possível erro de dado na hist.
    Limite = max(piso, K x desvio robusto da série). Ignora o salto que o benchmark acompanha (movimento de mercado).
    Marca 'revertido' quando o salto é desfeito no dia seguinte (assinatura típica de cota colada de outro fundo)."""
    x = serie.dropna(); x = x[x.index <= corte]
    r = x.pct_change().dropna()
    rec = r.iloc[-janela:]
    if len(rec) < 30:
        return []
    sig = 1.4826 * float((rec - rec.median()).abs().median())
    lim = max(PISO_SALTO["acoes" if acoes else "padrao"], K_SALTO * sig)
    rb = [b.dropna().pct_change() for b in bench_series]
    out = []
    for d, v in rec[rec.abs() > lim].items():
        if any(d in q.index and q[d] * v > 0 and abs(q[d]) >= abs(v) * 0.5 for q in rb):
            continue
        i = r.index.get_loc(d)
        rev = i + 1 < len(r) and abs(r.iloc[i + 1] + v) < abs(v) * 0.3 and abs(r.iloc[i + 1]) > lim * 0.5
        out.append(f"cota com variação diária de {v:+.2%} em {d:%d/%m/%Y}" + (" (desfeita no dia seguinte: provável erro na hist)" if rev else "") +
                   " - confira a série; a lâmina foi gerada normalmente")
    return out[:5]


GRUPOS_ANBIMA = [("previdencia", "Previdência", "PREVIDENCIA"), ("renda-fixa", "Renda Fixa", "RF"), ("multimercado", "Multimercado", "MULTIMERCADO"),
                 ("acoes", "Ações", "ACOES")]


def grupo_anbima(txt):
    """Grupo da visão ANBIMA a partir do texto de 'Classificação ANBIMA' da support (ex.: 'Rf duração livre...', 'Previdência - ...',
    'Multimercado livre', 'Ações livre'). Previdência vence as demais (o texto começa por 'Previdência - ...')."""
    n = re.sub(r"[^A-Z0-9 ]", "", __import__("unicodedata").normalize("NFKD", str(txt or "")).encode("ascii", "ignore").decode().upper()).strip()
    for gid, nome, pref in GRUPOS_ANBIMA:
        if n.startswith(pref):
            return gid, nome
    return None, None


TEXTO_ESCALA_RISCO = ("A Butiá Gestão de Investimentos Ltda classifica os fundos sob sua gestão numa escala de 1 a 5 de acordo com o risco "
                      "envolvido na estratégia de investimento de cada um deles. Nessa escala, a classificação do fundo é:")
ERROS_GRAFIA = [("analises fundamentalistas", "análises fundamentalistas"), ("juros doméstico.", "juros domésticos."), ("União Fedral", "União Federal"),
                ("estratégica de investimento", "estratégia de investimento"),
                ("EXCLLFF  <<BZ EQUITY>>", "EXCLLFF BZ Equity"), ("<<BZ EQUITY>>", "BZ Equity"),
                # resgates conferidos com os regulamentos (prazos em dias úteis/corridos explícitos)
                ("Cotização em D+30 e pagamento em D+1 após cotização.", "Cotização em D+30 dias corridos e pagamento em D+1 dia útil após a cotização."),
                ("Cotização em D+0 e pagamento em D+3 após cotização.", "Cotização em D+0 e pagamento em D+3 dias úteis após a cotização.")]


def corrigir_grafia(txt, titulo=""):
    """Correções ortográficas conhecidas dos textos herdados do Excel (aplicadas a todos os fundos, depois dos textos fixos)."""
    for a, b in ERROS_GRAFIA:
        txt = txt.replace(a, b)
    if str(titulo).strip().upper() == "RISCO" and txt.startswith("a Butiá"):
        txt = "A" + txt[1:]
    return txt


def aplicar_inicio(txt, inicio, titulo=""):
    """Linha 'INÍCIO DO FUNDO:' (vazia ou não) passa a vir da coluna W da support. Devolve (texto, data anterior se diferente)."""
    if inicio is None or not hasattr(inicio, "strftime"):
        return txt, None
    novo, ant, achou = [], None, False
    v = inicio.strftime("%d/%m/%Y")
    for ln in str(txt).split("\n"):
        m = re.match(r"^(\s*IN[ÍI]CIO DO FUNDO\s*:)\s*(.*)$", ln, re.I)
        if m:
            achou = True
            if m.group(2).strip() and m.group(2).strip() != v:
                ant = m.group(2).strip()
            ln = f"{m.group(1)} {v}"
        novo.append(ln)
    if not achou and titulo and str(titulo).strip().upper() == "CARACTERÍSTICAS PRINCIPAIS":
        novo.insert(0, f"INÍCIO DO FUNDO: {v}")   # padrão: Início, Código ANBIMA, CNPJ, Bloomberg
    return "\n".join(novo), ant


def aplicar_codigo(txt, cod, titulo=""):
    """Linha 'CÓDIGO ANBIMA:' vem da coluna BC da support (sem o 'C' e os zeros à esquerda)."""
    n = re.sub(r"\D", "", str(cod or "")).lstrip("0")
    if not n:
        return txt, None
    novo, ant, achou = [], None, False
    for ln in str(txt).split("\n"):
        m = re.match(r"^(\s*C[ÓO]DIGO ANBIMA\s*:)\s*(.*)$", ln, re.I)
        if m:
            if m.group(2).strip() and m.group(2).strip() != n:
                ant = m.group(2).strip()
            ln = f"{m.group(1)} {n}"
            achou = True
        novo.append(ln)
    if not achou and titulo and str(titulo).strip().upper() == "CARACTERÍSTICAS PRINCIPAIS":
        # linha ausente: entra antes do CNPJ (ordem padrão das lâminas)
        k = next((i for i, l in enumerate(novo) if re.match(r"^\s*CNPJ", l, re.I)), len(novo))
        novo.insert(k, f"CÓDIGO ANBIMA: {n}")
    return "\n".join(novo), ant


def digitos(v):
    d = re.sub(r"\D", "", str(v or ""))
    return d.zfill(14) if len(d) == 13 else d


def _sobrescritos(txt):
    """Marcadores de nota viram sobrescritos: '1 A composição…' -> '¹ A composição…'; '; e 2 Rating' -> '; e ² Rating'."""
    t = re.sub(r"^(\s*)1(?=\s+[A-ZÀ-Ú])", r"\1¹", txt)
    t = re.sub(r"^(\s*)2(?=\s+[A-ZÀ-Ú])", r"\1²", t)
    return re.sub(r"(;\s*e\s+)2(?=\s+[A-ZÀ-Ú])", r"\1²", t)


def escrever(d, caminho):
    corpo = ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'), default=float)}"
                       for k, v in d.items())
    caminho.write_text("{\n" + corpo + "\n}\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--hist", required=True); ap.add_argument("--pasta", required=True)
    ap.add_argument("--csv-dir"); ap.add_argument("--regerar", action="store_true")
    ap.add_argument("--exigir-sem-erros", action="store_true")
    ap.add_argument("--textos", default=str(Path(__file__).resolve().parents[2] / "config" / "laminas" / "textos_fixos.json"),
                    help="arquivo com os textos fixos da página 2 (editável pela Lu)")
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
    textos = {}
    if Path(a.textos).exists():
        tj = json.loads(Path(a.textos).read_text(encoding="utf-8"))
        textos = tj.get("fundos", {})
        print(f"textos fixos: {len(textos)} fundo(s) em {a.textos} (versão {tj.get('versao')})")
    sha = hashlib.sha256(Path(a.hist).read_bytes()).hexdigest()[:16]
    depara, padrao = carregar_depara(a.hist)
    definir_mapas(depara["FAIXA_RISCO"], depara["COMPOSICAO_CREDITO"])
    fonte_aux = dict(depara["FONTE_AUX"])
    comp_aux = carregar_composicao_aux(a.hist)
    setores = carregar_exposicao_setor(a.hist, dict(depara["EXPOSICAO_SETOR_AUX"]), [c["tag"] for c in cad])
    graf = {r[0]: r for r in depara["GRAFICO_LINHA"]}
    exp_tags = {r[0] for r in depara["EXPOSICAO_CLASSE"]}
    perf = carregar_performance(a.hist, corte) if any(c["tag"] in exp_tags for c in cad) else None
    if padrao:
        print("AVISO: de-para(s) não encontrados na aba support (usando padrão do motor):", ", ".join(padrao))
    problemas, resultados = [], {}
    c_anbima, c_tag, c_bench, c_inicio, c_cod, c_risco = {}, {}, {}, {}, {}, {}
    for slug in alvo:
        d = docs[slug]
        erros, avisos = [], []
        cnpj = digitos(d["fundo"]["cnpj"]); c = por_cnpj.get(cnpj)
        if not c or cnpj not in fundos:
            erros.append("fundo sem cadastro/série na hist (motor não calculou)")
            resultados[slug] = (d, erros, avisos, None); continue
        tag = c["tag"]
        c_anbima[slug] = c.get("anbima"); c_tag[slug] = tag; c_inicio[slug] = c.get("inicio"); c_cod[slug] = c.get("codanbima"); c_risco[slug] = c.get("risco"); c_bench[slug] = (c.get("benchs") or [None])[0]
        if grupo_anbima(c.get("anbima"))[0] is None:
            avisos.append(f"classificação ANBIMA não reconhecida na support ('{c.get('anbima')}'): o fundo ficará sem grupo na visão ANBIMA")
        # ajustes futuros (data_ini depois da competência) não valem para este mês; os anteriores e vigentes ficam (e a nota segue aparecendo)
        serie, regs = aplicar_ajustes(fundos[cnpj]["cota"], [x for x in ajustes.get(tag, []) if pd.Timestamp(x["data_ini"]) <= corte])
        avisos += avisos_saltos(serie, corte, "Ibovespa" in (c["benchs"] or []), [bench[b] for b in (c["benchs"] or []) if b in bench])
        calc = calcular(serie, fundos[cnpj]["pl"], bench, corte, c["benchs"] or ["CDI"])
        if "erro" in calc:
            erros.append(calc["erro"]); resultados[slug] = (d, erros, avisos, None); continue
        avisos += [f"série ajustada ({r['data_ini']} a {r['data_fim']}, fator {r['fator']:.6f}): {r['motivo']}" for r in regs]
        novo = {"perfil_risco_retorno": bloco_padrao(cnpj, calc, aux.get(tag), aux), "nota_metodologica": nota_metodologica(EXTRAS.get(cnpj, [])) + (NOTA_SHARPE if "sharpe" in EXTRAS.get(cnpj, []) else ""), "nota_metodologica_marca": "*"}
        nomes = c["benchs"] or ["CDI"]
        t_anual, t_mensal, t_meta = calcular_tabelas(serie, bench, corte, nomes)
        novo.update({"rentabilidade_anual": t_anual, "rentabilidade_mensal": t_mensal, "rentabilidade_meta": t_meta})
        orig = d.get("rentabilidade_mensal_excel") or d.get("rentabilidade_mensal") or []
        a_exc = min([y["ano"] for y in orig], default=None)
        if a_exc and a_exc < pd.Timestamp(t_meta["inicio_serie"]).year:
            avisos.append(f"hist começa em {t_meta['inicio_serie']} e o Excel tinha dados desde {a_exc}: tabelas perdem histórico")
        if tag in fonte_aux:
            ct = comp_aux.get(fonte_aux[tag])
            if not ct:
                erros.append(f"composição/concentração: sem dados de {fonte_aux[tag]} no bloco RATING/CLASSE da aba aux")
            else:
                g = montar_graficos(ct)
                novo["concentracao_faixa_risco"], novo["composicao"] = g["concentracao_faixa_risco"], g["composicao"]
                for nome, s in (("composição", sum(i["participacao"] for i in g["composicao"]["itens"])), ("faixas", g["concentracao_faixa_risco"]["participacao_acumulada"][-1])):
                    if abs(s - 1) > 0.005:
                        avisos.append(f"{nome} soma {s*100:.1f}% (esperado 100%)")
        if tag in graf:
            _, gtipo, gbench, gpl = graf[tag]
            nb = [b.strip() for b in str(gbench or "").split(";") if b.strip()]
            falta = [b for b in nb if b not in bench]
            if falta:
                erros.append(f"gráfico de performance: benchmark(s) {falta} não existem na aba hist")
            else:
                novo["grafico_performance"] = gerar_serie(gtipo, {**fundos[cnpj], "cota": serie}, bench, nb, corte, com_pl=bool(gpl))
        if tag in setores:
            st = setores[tag]
            if not st["itens"]:
                erros.append("exposição por setor: bloco da aux sem setores")
            else:
                novo["composicao"] = {"titulo": "Exposição por setor", "itens": st["itens"], "total_exposicao": st["total"]}
                s = sum(i["participacao"] for i in st["itens"])
                if abs(s - (st["total"] or s)) > 0.015:
                    avisos.append(f"exposição por setor: setores somam {s*100:.1f}% e o total informado é {st['total']*100:.1f}%")
        if perf is not None and tag in exp_tags:
            r = exposicao(perf, tag, depara["EXPOSICAO_CLASSE"], float(fundos[cnpj]["pl"].loc[corte]))
            if r is None:
                avisos.append("exposição por classe: sem posições do fundo na aba performance na data da competência")
            else:
                itens, soma, fora = r
                if soma > 1.05:
                    avisos.append(f"exposição por classe soma {soma*100:.1f}% do PL (posições acima do PL); gráfico não gerado, revisar a aba performance")
                else:
                    # rosca só com valores positivos; negativos (posições vendidas) ficam fora do gráfico e o conjunto é reescalado a 100%
                    neg = sum(i["participacao"] for i in itens if i["participacao"] < 0)
                    pos = [dict(i) for i in itens if i["participacao"] > 1e-9]
                    resid = 1 - soma
                    if resid > 1e-9:
                        pos.append({"nome": "Outros", "participacao": resid, "residuo": True})
                    base = sum(i["participacao"] for i in pos)
                    for i in pos:
                        i["participacao_bruta"] = i["participacao"]
                        i["participacao"] = i["participacao"] / base
                    novo["composicao"] = {"titulo": "Exposição por classe", "itens": pos, "base_positivos": base, "negativos_omitidos": neg, "sem_legenda": True}
                    if neg < -1e-9:
                        avisos.append(f"exposição por classe: posições negativas ({neg*100:.1f}% do PL) fora do gráfico; fatias reescaladas sobre {base*100:.1f}%")
                    if abs(resid) > 0.01:
                        avisos.append(f"exposição por classe: 'Outros' = {resid*100:.1f}% do PL (categorias fora do de-para: {fora})")
        # patrimônio (campo legado, mesmos rótulos do esqueleto) vem da hist, não do Excel mensal
        if isinstance(d.get("patrimonio"), list):
            novo["patrimonio"] = [dict(x, valor=(calc["pl_medio_12m"] if "méd" in str(x.get("rotulo")).lower() else calc["patrimonio"]))
                                  for x in d["patrimonio"]]
        if regs:
            novo["ajustes_serie"] = regs
            novo["notas_evento"] = [r["nota_lamina"] for r in regs if r["nota_lamina"]]
        if tag in BLOCOS:
            if tag not in cascatas:
                erros.append("cascata esperada e não encontrada no cockpit")
            else:
                novo["cascata"] = cascatas[tag]
                for j, b in cascatas[tag].items():
                    # benchmark da cascata = o MESMO número do resto da lâmina (série da hist), nunca o do cockpit
                    b0 = calc["benchmarks"][0]
                    ref = b0["retorno_mes_bench"] if j == "mensal" else (b0["retornos"]["12"] or {}).get("bench")
                    if ref is not None:
                        if b.get("benchmark") and abs(b["benchmark"]["valor"] - ref) > 0.0005:
                            avisos.append(f"cascata {j}: {b['benchmark']['nome']} do cockpit ({b['benchmark']['valor']*100:.2f}%) difere da hist ({ref*100:.2f}%); usei a hist")
                        b["benchmark"] = {"nome": b0["nome"], "valor": ref}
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
            for k in ("rentabilidade_anual", "rentabilidade_mensal"):
                d.setdefault(k + "_excel", d.get(k))
            d.update(n)
            if isinstance(d.get("notas"), list):
                d["notas"] = [_sobrescritos(x) if isinstance(x, str) else x for x in d["notas"]]
                ini = c_inicio.get(slug)
                if ini is not None and hasattr(ini, "strftime"):
                    # data de abertura da nota (i) = coluna W da support (mesma fonte da página 2)
                    d["notas"] = [re.sub(r"(abertura do fundo:\s*)\d{2}/\d{2}/\d{4}", lambda m: m.group(1) + ini.strftime("%d/%m/%Y"), x, flags=re.I)
                                  if isinstance(x, str) else x for x in d["notas"]]
            if slug in textos:   # texto fixo da página 2 vem do arquivo textos_fixos.json (congela junto com o mês)
                d["secoes_texto"] = textos[slug]["secoes_texto"]
                if textos[slug].get("destaque"): d["destaque"] = textos[slug]["destaque"]
                else: d.pop("destaque", None)
            try:   # nível de risco: a coluna Risco da support manda (1 a 5)
                nr = int(float(str(c_risco.get(slug)).replace(",", ".")))
                if 1 <= nr <= 5:
                    d["fundo"]["nivel_risco_1_a_5"] = nr
            except (TypeError, ValueError):
                pass
            if (d.get("fundo") or {}).get("nivel_risco_1_a_5") is not None:
                # padrão: seção "RISCO" com o texto da escala (o app desenha a escala 1-5 nela). Substitui o antigo "PERFIL DE RISCO: <rótulo>"
                for sec in d.get("secoes_texto") or []:
                    if str(sec.get("titulo")).strip().upper() == "PERFIL DE RISCO":
                        resto = [l for l in str(sec.get("texto") or "").split("\n")[1:] if l.strip()]
                        sec["titulo"] = "RISCO"
                        sec["texto"] = TEXTO_ESCALA_RISCO + ("\n" + "\n".join(resto) if resto else "")
            else:
                # sem nível na support a escala fica oculta; então o texto da escala ("...a classificação do fundo é:") ficaria sem conclusão. Omite a seção RISCO.
                d["secoes_texto"] = [s for s in (d.get("secoes_texto") or [])
                                     if not (str(s.get("titulo")).strip().upper() in ("RISCO", "PERFIL DE RISCO")
                                             and "classificação do fundo é" in str(s.get("texto") or ""))]
            for sec in d.get("secoes_texto") or []:
                sec["texto"] = corrigir_grafia(sec.get("texto") or "", sec.get("titulo"))
                sec["texto"], ant = aplicar_inicio(sec["texto"], c_inicio.get(slug), sec.get("titulo"))
                sec["texto"], ant2 = aplicar_codigo(sec["texto"], c_cod.get(slug), sec.get("titulo"))
                if ant2:
                    print(f"AVISO [{slug}] Código ANBIMA no texto ({ant2}) diferia da support col. BC; usei a support")
                if ant:
                    print(f"AVISO [{slug}] Início do Fundo no texto ({ant}) diferia da support col. W; usei a support")
            if isinstance(d.get("destaque"), str):
                d["destaque"] = corrigir_grafia(d["destaque"])
            gid, gnome = grupo_anbima(c_anbima.get(slug))
            d["fundo"]["classificacao_anbima"] = c_anbima.get(slug)
            d["fundo"]["nome_interno"] = c_tag.get(slug)
            if not d["fundo"].get("benchmark") and c_bench.get(slug):   # a extração só lê o rótulo da aba da lâmina; a support é a fonte
                d["fundo"]["benchmark"] = c_bench[slug]
            d["fundo"]["grupo_anbima"] = gid
            d["motor"] = {"versao": VERSAO_MOTOR, "corte": str(corte.date()), "hist_sha256": sha,
                          "gerado_em": dt.datetime.now().isoformat(timespec="seconds")}
        v = d.setdefault("validacao", {"erros": [], "avisos": []})
        v["erros"] = [x for x in v["erros"] if not x.startswith("motor:")] + [f"motor: {x}" for x in e]
        v["avisos"] = [x for x in v["avisos"] if not x.startswith("motor:")] + [f"motor: {x}" for x in av]
        v["ok"] = not v["erros"]
        escrever(d, pasta / f"{slug}.json")
        por_slug[slug]["erros"], por_slug[slug]["avisos"] = v["erros"], v["avisos"]
        if slug in c_anbima:
            if d["fundo"].get("benchmark"): por_slug[slug]["benchmark"] = d["fundo"]["benchmark"]
            por_slug[slug]["nome_interno"] = c_tag.get(slug); por_slug[slug]["classificacao_anbima"] = c_anbima[slug]; por_slug[slug]["grupo_anbima"] = grupo_anbima(c_anbima[slug])[0]
    (pasta / "index.json").write_text(json.dumps(list(por_slug.values()), ensure_ascii=False, indent=1), encoding="utf-8")
    # manifest.json (um nível acima da pasta do mês): acrescenta a classificação ANBIMA aos fundos desta competência
    mf = pasta.parent / "manifest.json"
    if mf.exists():
        man = json.loads(mf.read_text(encoding="utf-8"))
        for comp in man.get("competencias", []):
            if comp.get("id") == pasta.name:
                for f in comp.get("fundos", []):
                    if f["slug"] in c_anbima:
                        if not f.get("benchmark") and c_bench.get(f["slug"]): f["benchmark"] = c_bench[f["slug"]]
                        f["nome_interno"] = c_tag.get(f["slug"]); f["classificacao_anbima"] = c_anbima[f["slug"]]; f["grupo_anbima"] = grupo_anbima(c_anbima[f["slug"]])[0]
        mf.write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(resultados)} fundos processados | erros={len(problemas)}")
    for p in problemas: print("  !", p)
    for slug, (d, e, av, n) in resultados.items():
        for x in av:
            if x.startswith("cota com variação"): print(f"  AVISO [{slug}] {x}")


if __name__ == "__main__":
    main()
