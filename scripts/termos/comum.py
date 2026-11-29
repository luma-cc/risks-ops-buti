"""Utilidades do módulo Termos: cadastro (support, lido pelo texto do cabeçalho), datas úteis e leitura dos CSVs."""
import csv, datetime as dt, glob, json, os, re
import openpyxl

FUNDOS_PADRAO = ["PLUS_CP_RF", "TOP_CP_RF", "TOP_PREV_FIFE", "Debentures_INFRA_RF", "Excellence_FIM"]
OBRIGATORIOS = ("cod carteira", "Conta BTG", "cod boleta")


def ler_cadastro(base_xlsx):
    """Lê a aba support (cabeçalhos na linha 2). Retorna (conta->fundo, fundo->conta, fundo->cod boleta)."""
    wb = openpyxl.load_workbook(base_xlsx, read_only=True, data_only=True, keep_vba=False)
    S = list(wb["support"].iter_rows(min_row=1, max_row=200, max_col=80, values_only=True))
    hd = {str(v).strip().casefold(): c for c, v in enumerate(S[1]) if v}
    faltam = [n for n in OBRIGATORIOS if n.casefold() not in hd]
    if faltam:
        raise SystemExit("ERRO: cabeçalho(s) não encontrado(s) na linha 2 da aba support: " + ", ".join(f"'{n}'" for n in faltam)
                         + ". O motor procura pelo texto do cabeçalho; se o nome mudou, volte ao original.")
    c_cod, c_conta, c_bol = hd["cod carteira"], hd["conta btg"], hd["cod boleta"]
    conta2f, f2conta, f2bol = {}, {}, {}
    for r in S[2:]:
        if not r[c_cod]: break          # o cadastro é o bloco contíguo logo abaixo do cabeçalho; tabelas auxiliares abaixo dele não entram
        f = str(r[c_cod]).strip()
        f2bol[f] = r[c_bol]
        if r[c_conta] not in (None, ""):
            try: k = str(int(float(str(r[c_conta]).strip())))
            except ValueError: continue
            conta2f[k] = f; f2conta[f] = k
    return conta2f, f2conta, f2bol


def ler_corretoras(base_xlsx, marcador="[DEPARA] CORRETORAS"):
    """Lê o de-para de corretoras da aba support pelo marcador '[DEPARA] CORRETORAS' (a célula do marcador pode estar em qualquer lugar).
    Layout: linha do marcador; cabeçalho na linha seguinte (linhas em branco entre os dois são toleradas); dados até a primeira célula vazia da 1ª coluna. Colunas por posição, a partir da coluna do marcador:
      +0 Corretora (nome curto)  +1 cadastro (e-mail/site: NÃO é lido nem publicado)  +2 cod Prime (código que aparece no ADM/Alocação)  +3 nome oficial (opcional).
    Linhas sem código são ignoradas (corretora sem código ainda). Retorna (dict código(int) -> dict(nome, razao_social), lista de avisos)."""
    wb = openpyxl.load_workbook(base_xlsx, read_only=True, data_only=True, keep_vba=False)
    S = list(wb["support"].iter_rows(min_row=1, max_row=400, max_col=120, values_only=True))
    pos = [(i, j) for i, row in enumerate(S) for j, v in enumerate(row) if isinstance(v, str) and v.strip().casefold() == marcador.casefold()]
    if not pos: return {}, [f"de-para '{marcador}' não encontrado na aba support: corretoras aparecem só pelo código"]
    avisos = []
    if len(pos) > 1: avisos.append(f"marcador '{marcador}' aparece {len(pos)} vezes na aba support; usando o primeiro")
    i0, j0 = pos[0]; out = {}
    k0 = i0 + 1
    while k0 < len(S) - 1 and k0 <= i0 + 3 and (len(S[k0]) <= j0 or S[k0][j0] in (None, "")): k0 += 1      # tolera até 2 linhas em branco entre o marcador e o cabeçalho
    for row in S[k0 + 1:]:
        nome = row[j0] if len(row) > j0 else None
        if nome in (None, ""): break
        cod = row[j0 + 2] if len(row) > j0 + 2 else None
        if cod in (None, ""): continue
        try: k = int(float(str(cod).strip()))
        except ValueError: avisos.append(f"código de corretora inválido em '{nome}': {cod!r} (linha ignorada)"); continue
        raz = row[j0 + 3] if len(row) > j0 + 3 and row[j0 + 3] not in (None, "") else ""
        if k in out and out[k]["nome"] != str(nome).strip(): avisos.append(f"código {k} repetido no de-para de corretoras ({out[k]['nome']} e {nome}); vale o último")
        out[k] = dict(nome=str(nome).strip(), razao_social=str(raz).strip())
    return out, avisos


def base_mais_recente(raiz="entrada"):
    achados = sorted(glob.glob(os.path.join(raiz, "*", "laminas", "base_laminas_hist.xlsx")))
    if not achados: raise SystemExit("ERRO: nenhuma base_laminas_hist.xlsx encontrada em entrada/*/laminas/ (precisa da aba support).")
    return achados[-1]


def carregar_fundos(cfg="config/termos/fundos.json"):
    if os.path.exists(cfg):
        return json.load(open(cfg, encoding="utf-8")).get("fundos", FUNDOS_PADRAO)
    return FUNDOS_PADRAO


def dparse(s):
    """'27/11/2026' | '2026-11-27' | date/datetime -> date"""
    if s in (None, ""): return None
    if isinstance(s, dt.datetime): return s.date()
    if isinstance(s, dt.date): return s
    s = str(s).strip()[:10]
    for f in ("%d/%m/%Y", "%Y-%m-%d"):
        try: return dt.datetime.strptime(s, f).date()
        except ValueError: pass
    raise ValueError(f"data inválida: {s!r}")


def iso(d): return d.isoformat() if d else ""


def feriados(raiz="config/termos/feriados.csv"):
    if not os.path.exists(raiz): return set()
    return {dparse(l.strip().split(",")[0]) for l in open(raiz, encoding="utf-8") if l.strip() and l[0].isdigit()}


def dia_util(d, fer=frozenset()): return d.weekday() < 5 and d not in fer


def somar_uteis(d, n, fer=frozenset()):
    while n > 0:
        d += dt.timedelta(days=1)
        if dia_util(d, fer): n -= 1
    return d


def num(x, default=0.0):
    if x in (None, ""): return default
    return float(str(x).replace(",", ".")) if isinstance(x, str) else float(x)


def ler_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def data_do_arquivo(path):
    """Data de referência = AAAA-MM-DD no início do nome do arquivo."""
    m = re.match(r"(\d{4}-\d{2}-\d{2})", os.path.basename(path))
    if not m: raise SystemExit(f"ERRO: o nome do arquivo precisa começar com a data de referência AAAA-MM-DD: {path}")
    return dt.date.fromisoformat(m.group(1))
