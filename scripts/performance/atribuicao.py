#!/usr/bin/env python3
"""Atribuição de performance — motor mensal (substitui as abas performance/hist_perf do cotas_mensal).

Lê os txts "HistoricalBookperformance" do Lote45 (um por fundo) + a base (support/hist) e gera
public/data/performance/AAAA-MM/atribuicao.json com, por fundo:
  - contribuição diária por categoria (fração do PL do dia anterior) — auditável
  - contribuição do mês por categoria, LIGADA dentro do mês (Carino), de modo que a soma = retorno da cota
  - linha "Taxas e provisões (fora do Lote45)": diferença entre a cota e o que o Lote45 explica (nunca escondida)
Uso:
  python scripts/performance/atribuicao.py --base entrada/2026-10/laminas/base_laminas_hist.xlsx \
      --txt-dir entrada/2026-10/performance --mes 2026-10 --saida public/data/performance
Premissas: ver docs/performance.md. Dependências: pandas, numpy, openpyxl.
"""
import argparse, datetime as dt, glob, json, math, os, re, sys, unicodedata
from pathlib import Path
import numpy as np, pandas as pd, openpyxl
from openpyxl.utils import column_index_from_string as ci

VERSAO = "0.1"
RESIDUO = "Taxas e provisões (fora do Lote45)"
DIF_CIC = "Diferença master → CIC (taxas do CIC)"
SEM_CARREGO = {"Debentures_INFRA_RF", "PLUS_CP_RF", "TOP_CP_RF", "TOP_PREV_FIFE"}   # T = J+L (sem desconto de carrego)
CAIXA_ADD = {"Excellence_FIM", "Excellence_PREV_FIM", "Jabuticaba_FIM"}              # carrego devolvido a Caixa
TATICO_ADD = {"Vila_FIM_CP"}                                                         # carrego devolvido a Bolsa tático
TOL_BOOK_RS = 1.00   # book sem categoria: abaixo de R$ 1,00 de PnL no mês é só aviso (arredondamento); acima, erro
TOL_DIA = 0.0010   # |resíduo diário| acima de 0,10% do PL gera alerta

def norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]", "", s)

# ----------------------------------------------------------------------------- base
def fundo_unico(single):
    """"single" = Sim é fundo único, mesmo com "feeder" marcado (ex.: Long Biased após a incorporação de 29/10/2026)."""
    return str(single).strip().casefold() == "sim"

OBRIGATORIOS = ("cod performance Lote45", "cod carteira", "Benchmark", "feeder", "excl.", "single")
# de-paras lidos por marcador. Enquanto o marcador não existir na support, usa a posição antiga SE as âncoras (títulos) ainda estiverem lá:
# nome -> (col. inicial, col. final, 1ª linha, última linha, (linha, coluna, texto esperado do título))
LEGADO = {"BOOK_CATEGORIA": ("H", "I", 51, 170, (49, "H", "BOOKS")),
          "BOOK_EXCELLENCE": ("H", "I", 172, 185, (171, "H", "Books Excellence")),
          "SETOR_TICKER": ("L", "M", 51, 400, (49, "L", "SETORES"))}

class Base:
    def _tabela(self, S, nome):
        """Linhas (col1, col2) do de-para [DEPARA] <nome>. Sem marcador: posição antiga validada pelo título; senão, erro claro."""
        ach = [(i, j) for i, r in enumerate(S) for j, v in enumerate(r) if isinstance(v, str) and v.strip().upper().replace("  ", " ") == f"[DEPARA] {nome}"]
        if len(ach) > 1: raise SystemExit(f"ERRO: o marcador '[DEPARA] {nome}' aparece {len(ach)} vezes na aba support; deixe só um.")
        if ach:
            i, j = ach[0]; out, k = [], i + 2
            while k < len(S) and S[k][j] not in (None, "") and not str(S[k][j]).strip().upper().startswith("[DEPARA]"):
                out.append((S[k][j], S[k][j + 1] if j + 1 < len(S[k]) else None)); k += 1
            return out
        c1, c2, r1, r2, (ra, ca, tit) = LEGADO[nome]
        achou = S[ra - 1][ci(ca) - 1] if len(S) >= ra else None
        if not (isinstance(achou, str) and achou.strip().casefold().startswith(tit.casefold())):
            raise SystemExit(f"ERRO: de-para '{nome}' não encontrado na aba support. Coloque o marcador '[DEPARA] {nome}' acima do cabeçalho da tabela "
                             f"(célula do marcador na 1ª coluna da tabela; cabeçalho na linha de baixo; dados em seguida, sem linhas em branco).")
        self.avisos.append(f"de-para '{nome}' lido pela posição antiga ({c1}{r1}:{c2}{r2}); coloque o marcador '[DEPARA] {nome}' na support para proteger contra inserção de linhas")
        return [(S[r - 1][ci(c1) - 1], S[r - 1][ci(c2) - 1]) for r in range(r1, r2 + 1) if S[r - 1][ci(c1) - 1] is not None]

    def __init__(self, path):
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_vba=False)
        S = list(wb["support"].iter_rows(min_row=1, max_row=3000, max_col=80, values_only=True))
        self.avisos = []
        # cadastro dos fundos: colunas pelo CABEÇALHO (linha 2 da support), como nas lâminas; sem cabeçalho não há como seguir
        hd = {str(v).strip().casefold(): c for c, v in enumerate(S[1]) if v}
        faltam = [n for n in OBRIGATORIOS if n.casefold() not in hd]
        if faltam:
            raise SystemExit("ERRO: cabeçalho(s) não encontrado(s) na linha 2 da aba support: " + ", ".join(f"'{n}'" for n in faltam)
                             + ". Se o nome da coluna mudou, volte ao nome original (o motor procura pelo texto do cabeçalho).")
        col = lambda n: hd[n.casefold()]
        cad = [r for r in S[2:] if r[col("cod carteira")]]      # todos os fundos do cadastro (feeders não têm txt próprio)
        self.fundos = {}                       # nome txt normalizado -> tag do fundo
        for r in cad:
            if r[col("cod performance Lote45")]:
                self.fundos[norm(r[col("cod performance Lote45")]).replace("HISTORICALBOOKPERFORMANCE", "")] = r[col("cod carteira")]
        # master de cada feeder, derivado da support: estrutura master-feeder = "single" Não e "excl." Não;
        # feeder = "feeder" Sim; o master é o outro fundo da estrutura, com o mesmo prefixo de "cod carteira" até o último "_".
        self.masters, grupos = {}, {}
        for r in cad:
            tag = r[col("cod carteira")]
            if tag == "DESTINO": continue
            if "encerramento" in hd and r[hd["encerramento"]]: continue
            if fundo_unico(r[col("single")]) or str(r[col("single")]).strip().casefold() != "não" or str(r[col("excl.")]).strip().casefold() != "não": continue
            grupos.setdefault(tag.rsplit("_", 1)[0], []).append((tag, str(r[col("feeder")]).strip().casefold() == "sim"))
        for pref, itens in grupos.items():
            masters = [t for t, fd in itens if not fd]; feeders = [t for t, fd in itens if fd]
            if len(masters) == 1:
                for t in feeders: self.masters[t] = masters[0]
        if "master" in hd:                                   # coluna opcional "master" sobrepõe a regra automática
            for r in cad:
                if r[hd["master"]] and not fundo_unico(r[col("single")]): self.masters[r[col("cod carteira")]] = str(r[hd["master"]]).strip()
        self.bench = {}                        # tag -> primeiro benchmark da support (separador ';')
        for r in cad:
            if r[col("Benchmark")] and str(r[col("Benchmark")]).strip(): self.bench[r[col("cod carteira")]] = str(r[col("Benchmark")]).split(";")[0].strip()
        # de-paras: por marcador "[DEPARA] NOME" (cabeçalho na linha seguinte; dados até a 1ª linha vazia ou o próximo marcador)
        self.book = {str(a).casefold(): b for a, b in reversed(self._tabela(S, "BOOK_CATEGORIA"))}
        self.exc = {str(a).casefold(): b for a, b in self._tabela(S, "BOOK_EXCELLENCE")}
        self.deb = {str(a).casefold(): b for a, b in reversed(self._tabela(S, "SETOR_TICKER"))}
        H = list(wb["hist"].iter_rows(min_row=1, max_row=7000, max_col=140, values_only=True))
        self.nomes, self.campos = H[1], H[2]
        self.linhas = [r for r in H[3:] if isinstance(r[0], dt.datetime)]
        self.idx = {r[0]: i for i, r in enumerate(self.linhas)}
        self.c_cdi = self.campos.index("CDI"); self.c_imab = self.campos.index("IMA-B 5")
        self.indices = {norm(v): (c, v) for c, v in enumerate(self.campos[:8]) if v and c > 0}   # CDI, Ibovespa, IDA..., IMA..., IPCA
    def _lin(self, d): return self.idx[d]
    def benchmark_de(self, tag):
        """(nome na hist, coluna) do primeiro benchmark da support; tag sem o 'x' final como alternativa; padrão CDI."""
        for t in (tag, tag[:-1] if tag.endswith("x") else None):
            if t and t in self.bench:
                k = norm(self.bench[t])
                if k in self.indices: c, v = self.indices[k]; return v, c
        return "CDI", self.c_cdi
    def pl_ant(self, f, d):
        c = self.nomes.index(f) + 2; return self.linhas[self._lin(d) - 1][c]
    def pl_dia(self, f, d):
        return self.linhas[self._lin(d)][self.nomes.index(f) + 2]
    def cota_ret(self, f, d):
        c = self.nomes.index(f) + 4; i = self._lin(d)
        return self.linhas[i][c] / self.linhas[i - 1][c] - 1
    def idx_ret(self, c, d):
        i = self._lin(d); return self.linhas[i][c] / self.linhas[i - 1][c] - 1
    def dias_uteis(self, mes):
        a, m = map(int, mes.split("-"))
        return [r[0] for r in self.linhas if r[0].year == a and r[0].month == m]

# ----------------------------------------------------------------------------- txt
COLS = ["desk", "date", "book", "prod", "pclass", "F", "G", "H", "I", "J", "K", "L", "M"]
def ler_txts(pasta, base):
    arqs = sorted(glob.glob(os.path.join(pasta, "*.txt")))
    if not arqs: raise SystemExit(f"nenhum txt em {pasta}")
    parts = []
    for a in arqs:
        d = pd.read_csv(a, sep="\t", dtype=str, encoding="utf-8-sig"); d.columns = COLS; d["arquivo"] = os.path.basename(a)
        parts.append(d)
    df = pd.concat(parts, ignore_index=True)
    for c in "FGHIJKLM": df[c] = pd.to_numeric(df[c])
    df["date"] = pd.to_datetime(df["date"], format="%m/%d/%Y")
    df["fund"] = df.desk.map(lambda x: base.fundos.get(norm(x)))
    return df

def categorizar(df, base):
    out = []
    for f, b, p, pc in zip(df.fund, df.book, df["prod"], df.pclass):
        k = str(b).casefold()
        if f == "Debentures_INFRA_RF" and str(pc).startswith(("Debenture", "Equity")): out.append(base.deb.get(str(p).casefold()))
        elif f == "Vila_FIM_CP" and b == "Sem Rating": out.append("Crédito")
        elif f in ("Excellence_FIM", "Excellence_PREV_FIM") and k in base.exc: out.append(base.exc[k])
        else: out.append(base.book.get(k))
    return out

def carrego(df, base):
    cdi = df.date.map(lambda d: base.idx_ret(base.c_cdi, d.to_pydatetime())); imab = df.date.map(lambda d: base.idx_ret(base.c_imab, d.to_pydatetime()))
    R, E, C, D = df.cat, df.pclass.astype(str), df.book, df["prod"].astype(str)
    i = lambda s: s.astype(int)
    a = i((R == "Bolsa Brasil") & E.str[:3].eq("Equ")) + i((C == "Alternativo") & E.str[:3].eq("ETF")) + i((R == "Multimercado") & (E == "Funds BR"))
    a = a + (R == "Crédito") * (i(E != "Provisions and Costs") + i(D == "Outras Despesas Administrativas_") + i(D == "Provision Funds BR BRL_") + i(D == "Ajuste Futuro BMF_"))
    a = a + i((R == "Dir. NTNB") & E.str[:3].eq("NTN"))
    s = cdi * a * df.H - cdi * np.where(E == "Equity Terms", df.H, 0)
    s = s + cdi * np.where(df.fund.isin(["PLUS_CP_RF", "TOP_CP_RF"]), df.F, 0)
    s = s + imab * np.where((df.fund == "Debentures_INFRA_RF") & (R != "Hedge"), df.F, 0)
    return s

# ----------------------------------------------------------------------------- ligação (Carino)
def k_carino(r):
    return 1.0 if abs(r) < 1e-12 else math.log1p(r) / r

def ligar(diario, retornos):
    """diario: {cat: [a_d]} ; retornos: [r_d] (soma das categorias em d = r_d). Devolve (R, {cat: contribuição ligada})."""
    R = float(np.prod([1 + r for r in retornos]) - 1); K = k_carino(R)
    out = {c: sum(a * k_carino(r) / K for a, r in zip(v, retornos)) for c, v in diario.items()}
    return R, out

# ----------------------------------------------------------------------------- principal
def processar(base, df_todos, mes, config=None):
    """base: Base já carregada; df_todos: txts já lidos (podem ter vários meses); processa só o mês pedido."""
    df = df_todos[df_todos.date.dt.strftime("%Y-%m") == mes].copy()
    erros, avisos = [], []
    for f in (config or {}).get("pendentes", {}):       # fundos fora do processamento (motivo no config)
        if (df.fund == f).any():
            avisos.append(f"{f}: PENDENTE — {config['pendentes'][f]} (não processado neste mês)"); df = df[df.fund != f]
    if df.empty: return None
    dup = df.groupby(["desk", "date"]).arquivo.nunique()
    for (desk, d), n in dup[dup > 1].items():
        erros.append(f"{desk}: {d:%d/%m/%Y} aparece em mais de um txt da mesma pasta (períodos sobrepostos geram contagem dupla)")
    for d in df[df.fund.isna()].desk.unique(): erros.append(f"fundo do txt sem cadastro na support (col. H): {d}")
    df = df[df.fund.notna()].copy(); df["cat"] = categorizar(df, base)
    esp = set(base.dias_uteis(mes))
    df["T0"] = df.J + df.L; df["S"] = carrego(df, base)
    df["T"] = np.where(df.fund.isin(SEM_CARREGO), df.T0, df.T0 - df.S)
    nm = df[df.cat.isna() | (df.cat == 0)]
    zeros = {}
    for (f, b, p), x in nm.groupby(["fund", "book", "prod"]):
        pnl = float(x["T"].sum())
        if abs(pnl) > TOL_BOOK_RS: erros.append(f"book sem categoria na support ({f}): {b} / {p} — PnL R$ {pnl:,.2f}")
        else: zeros.setdefault(f, []).append(str(p))
    for f, ps in zeros.items(): avisos.append(f"{f}: {len(ps)} produto(s) sem categoria na support, todos com PnL desprezível (< R$ 1,00; ignorados): {', '.join(sorted(ps))}")
    dpos = df.assign(cat=df.cat.where(df.cat.notna() & (df.cat != 0), "(sem categoria)"))   # posições do último dia (exposição); inclui books sem categoria
    df = df[df.cat.notna() & (df.cat != 0)]
    fundos = {}
    for f, xf in df.groupby("fund"):
        dias = sorted(xf.date.dt.to_pydatetime()); dias = sorted(set(dias))
        faltam = sorted(esp - set(dias))
        if faltam: erros.append(f"{f}: dias úteis sem dados no txt: {', '.join(d.strftime('%d/%m') for d in faltam)}")
        diario, rets, alertas, dlist = {}, [], [], []
        for d in dias:
            x = xf[xf.date == d]; pl = base.pl_ant(f, d)
            v = (x.groupby("cat")["T"].sum() / pl).to_dict(); ex = x.S.sum() / pl
            if f in TATICO_ADD: v["Bolsa tático"] = v.get("Bolsa tático", 0) + ex
            if f in CAIXA_ADD: v["Caixa"] = v.get("Caixa", 0) + ex
            r = base.cota_ret(f, d); res = r - sum(v.values())
            if abs(res) > TOL_DIA: alertas.append(f"{d:%d/%m}: resíduo diário {res:+.4%} acima da tolerância")
            v[RESIDUO] = res; rets.append(r); dlist.append(d.strftime("%Y-%m-%d"))
            for c in set(v) | set(diario): diario.setdefault(c, [0.0] * (len(dlist) - 1)).append(v.get(c, 0.0))
            for c in diario:
                if len(diario[c]) < len(dlist): diario[c].append(0.0)
        bn, bc = base.benchmark_de(f)
        bmes = float(np.prod([1 + base.idx_ret(bc, d) for d in dias]) - 1)
        R, mensal = ligar(diario, rets)
        res_m = mensal.get(RESIDUO, 0.0)
        if abs(res_m) > 0.0005: avisos.append(f"{f}: '{RESIDUO}' no mês = {res_m:+.4%} (taxas/provisões não vindas do Lote45)")
        fundos[f] = {"retorno_mes": R, "benchmark": {"nome": bn, "retorno_mes": bmes}, "contribuicao_mes": {c: v for c, v in sorted(mensal.items()) if abs(v) > 1e-12},
                     "residuo_mes": res_m, "dias": dlist, "contribuicao_diaria": {c: v for c, v in diario.items() if any(abs(x) > 1e-12 for x in v)},
                     "retorno_diario_cota": rets, "alertas": alertas,
                     # posição por categoria (R$) no último dia do mês e PL da hist na mesma data: base da "Exposição por classe" das lâminas
                     "exposicao_final": {"data": dlist[-1], "pl": float(base.pl_dia(f, dias[-1])),
                                         "posicao": {c: float(v) for c, v in dpos[(dpos.fund == f) & (dpos.date == dias[-1])].groupby("cat")["H"].sum().items() if abs(v) > 1e-9}}}
        feeders = [t for t, m in base.masters.items() if m == f] or (config or {}).get("feeders", {}).get(f, [])   # a support manda; config é reserva (só se a regra não achar nenhum)
        for ft in feeders:        # CIC/feeder: mesma atribuição do master + linha explícita da diferença
            try: rc = [base.cota_ret(ft, d) for d in dias]
            except Exception: avisos.append(f"{ft}: sem série de cota na hist (feeder de {f}) — não derivado"); continue
            dc = {c: list(v) for c, v in diario.items()}
            dc[DIF_CIC] = [x - y for x, y in zip(rc, rets)]
            Rc, mc = ligar(dc, rc); bn2, bc2 = base.benchmark_de(ft); bm2 = float(np.prod([1 + base.idx_ret(bc2, d) for d in dias]) - 1)
            fundos[ft] = {"retorno_mes": Rc, "benchmark": {"nome": bn2, "retorno_mes": bm2}, "master": f,
                          "contribuicao_mes": {c: v for c, v in sorted(mc.items()) if abs(v) > 1e-12}, "residuo_mes": mc.get(RESIDUO, 0.0),
                          "diferenca_master_mes": mc.get(DIF_CIC, 0.0), "dias": dlist,
                          "contribuicao_diaria": {c: v for c, v in dc.items() if any(abs(x) > 1e-12 for x in v)}, "retorno_diario_cota": rc, "alertas": []}
    ds = base.dias_uteis(mes)
    cdi_mes = float(np.prod([1 + base.idx_ret(base.c_cdi, d) for d in ds]) - 1) if ds else None
    return {"mes": mes, "versao": VERSAO, "cdi_mes": cdi_mes, "gerado_em": dt.datetime.now().isoformat(timespec="seconds"),
            "arquivos": sorted(df.arquivo.unique().tolist()), "fundos": fundos, "erros": erros, "avisos": avisos}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True); ap.add_argument("--txt-dir", required=True)
    ap.add_argument("--mes", default="auto", help="AAAA-MM, ou 'auto' = todos os meses presentes nos txts (txt pode ter vários meses)")
    ap.add_argument("--saida", default="public/data/performance")
    ap.add_argument("--exigir-sem-erros", action="store_true"); ap.add_argument("--config", default="config/performance/fundos.json")
    ap.add_argument("--regerar", action="store_true", help="refaz meses já existentes")
    a = ap.parse_args()
    cfg = json.loads(Path(a.config).read_text(encoding="utf-8")) if Path(a.config).exists() else {}
    base = Base(a.base); df = ler_txts(a.txt_dir, base)
    for w in base.avisos: print("AVISO:", w)
    presentes = sorted(df.date.dt.strftime("%Y-%m").unique())
    meses = presentes if a.mes == "auto" else [a.mes]
    falhou = False
    for mes in meses:
        dest = Path(a.saida) / mes / "atribuicao.json"
        if dest.exists() and not a.regerar: print(f"=== {mes}: já existe (congelado): pulado"); continue
        print(f"=== {mes}")
        out = processar(base, df, mes, cfg)
        if out is None: print("  sem dados no txt"); continue
        for e in out["erros"]: print("ERRO :", e)
        for w in out["avisos"]: print("AVISO:", w)
        for f, d in out["fundos"].items(): print(f"{f:22s} cota {d['retorno_mes']:+.4%}  Σcat {sum(d['contribuicao_mes'].values()):+.4%}  resíduo {d['residuo_mes']:+.4%}")
        if out["erros"] and a.exigir_sem_erros: print("há erros: JSON não gravado"); falhou = True; continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8"); print("gravado", dest)
    if falhou: sys.exit(1)

if __name__ == "__main__": main()
