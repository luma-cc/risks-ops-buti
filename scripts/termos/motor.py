"""Motor diário de Termos.

Entradas (todas em entrada/termos/):
  adm/AAAA-MM-DD.csv        'Contratos a Termo.csv' do ADM; a data no nome é a data de referência (cob). Um arquivo por dia; o motor compara cada dia com o anterior (não precisa do 'cob-1').
  alocacao/AAAA-MM-DD.csv   'Alocacao.csv' do carrying broker do pregão (opcional; entra as pernas TER e o preço à vista médio B_Eq)
  base/entradas.csv         histórico de entradas (carga histórica; não é apagado)
  base/eventos_legado.csv   vencimentos/antecipações anteriores aos snapshots do ADM
Saídas (public/data/termos/): em_aberto.json, eventos.json, entradas.json, manifest.json.

Regras:
 - contrato = número do ADM. Some do snapshot -> saída total (Vencimento se o vencimento <= data do snapshot; senão Antecipação total); quantidade menor -> Antecipação parcial
   (verificado em 11/11 parciais do histórico: o contrato mantém o número). Quantidade maior = erro.
 - ligação contrato -> entrada: (conta, corretora, ativo, vencimento, quantidade), 1 para 1, desempate por preço e data; entradas novas do Alocacao.csv ligam por (corretora, ativo, preço, vencimento)
   e o fundo vem da conta do contrato (o motor não precisa da planilha de rateio).
 - status do histórico sem contrato: evento legado (por TermoID ou conta+corretora+ativo+vcto+qtd); senão INFERIDO (vencimento <= último snapshot = Vencido; senão Antecipado, data n/d)."""
import argparse, collections, csv, datetime as dt, glob, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from comum import ler_cadastro, ler_corretoras, base_mais_recente, carregar_fundos, dparse, iso, num, ler_csv, data_do_arquivo, feriados, somar_uteis, dia_util

FAIXAS = [("ate30", "Até 30 dias", 30), ("d31_60", "31 a 60 dias", 60), ("d61_90", "61 a 90 dias", 90), ("d91_180", "91 a 180 dias", 180), ("acima180", "Acima de 180 dias", 10**9)]
LIMITE_COR = 60


def faixa(dias):
    for k, _, lim in FAIXAS:
        if dias <= lim: return k


def r2(x): return round(float(x), 2)


ORDEM_STATUS = ["Aberto", "Aberto (antecipação parcial)", "A liquidar", "Antecipado", "Vencido", "Encerrado (sem evento registrado)"]


class Motor:
    def __init__(self, raiz, base):
        self.raiz = raiz; self.avisos = []; self.erros = []
        self.conta2f, self.f2conta, _ = ler_cadastro(base)
        self.corretoras, av = ler_corretoras(base); self.avisos += av; self.corr_sem = set()
        self.fund_termos = carregar_fundos()
        self.fer = feriados()

    def cn(self, cod):
        """Nome da corretora pelo código (de-para [DEPARA] CORRETORAS da aba support); sem de-para, devolve o próprio código."""
        if cod in (None, ""): return None
        try: k = int(cod)
        except (TypeError, ValueError): return str(cod)
        z = self.corretoras.get(k)
        if z: return z["nome"]
        self.corr_sem.add(k); return str(k)

    def fundo(self, conta):
        f = self.conta2f.get(str(conta))
        if not f:
            f = f"conta:{conta}"; msg = f"conta {conta} sem fundo no cadastro (support)"
            if msg not in self.avisos: self.avisos.append(msg)
        return f

    # ---------- leitura ----------
    def ler_snapshots(self):
        snaps = []
        for p in sorted(glob.glob(os.path.join(self.raiz, "adm", "*.csv"))):
            d = data_do_arquivo(p); cs = {}
            for r in ler_csv(p):
                n = str(r["Número do Contrato"]).strip()
                if n in cs: self.erros.append(f"{os.path.basename(p)}: contrato {n} repetido")
                cs[n] = dict(contrato=n, conta=str(int(float(r["Conta"]))), ativo=r["Ativo"].strip(), lado=r.get("Lado", ""), vencimento=dparse(r["Dt Vencimento"]), preco=num(r["Preço"]),
                             valor=num(r["Valor"]), qtd=int(num(r["Qtd Atual"])), corretora=int(num(r["Corretora Executora"])))
            snaps.append((d, cs))
        snaps.sort(key=lambda x: x[0])
        for (d1, _), (d2, _) in zip(snaps, snaps[1:]):
            if d1 == d2: self.erros.append(f"dois arquivos para a mesma data {d1}")
        return snaps

    def ler_entradas(self):
        p = os.path.join(self.raiz, "base", "entradas.csv"); out = []
        if os.path.exists(p):
            for r in ler_csv(p):
                out.append(dict(id=r["id_entrada"], fonte=r["fonte"], data_op=dparse(r["data_operacao"]), vcto=dparse(r["vencimento"]), prazo=int(num(r["prazo"])), conta=r["conta"], fundo=r["fundo"],
                                corr=int(num(r["corretora"])), ativo=r["ativo"], qtd=int(num(r["qtd"])), preco=num(r["preco_termo"]), spot=num(r["preco_spot"], None) if r["preco_spot"] != "" else None,
                                id_ordem=r["id_ordem"], valor=num(r["valor_termo"], None) if r["valor_termo"] != "" else None,
                                carrego=r["carrego_hist"], resultado=r["resultado_hist"], repasse=r["repasse_corretora"], antecipou_hist=r["antecipou_hist"],
                                dt_antecipacao_hist=r["data_antecipacao_hist"], contratos=[], qtd_vinculada=0))
        return out

    def ler_alocacoes(self):
        """Pernas TER do Alocacao.csv + preço à vista médio (B_Eq) por (ativo-base, corretora), como na query 'Alocação TERMO'."""
        grupos = []
        for p in sorted(glob.glob(os.path.join(self.raiz, "alocacao", "*.csv"))):
            linhas = ler_csv(p)
            if not linhas: continue
            ter = [r for r in linhas if r["Market Abbreviation"].strip() == "TER" and r["Lado"].strip() == "Venda"]
            chaves = {(r["Ativo"][:5], r["Corretora Exec"].strip()) for r in ter}
            spot = collections.defaultdict(lambda: [0.0, 0.0])
            for r in linhas:
                k = (r["Ativo"][:5], r["Corretora Exec"].strip())
                if r["Market Abbreviation"].strip() != "TER" and k in chaves and r["Lado"].strip() == "Compra":
                    q = num(r["Quantidade"]); spot[k][0] += num(r["Preço"]) * q; spot[k][1] += q
            for r in ter:
                k = (r["Ativo"][:5], r["Corretora Exec"].strip()); dop = dparse(r["Pregão"]); dias = int(num(r["Dias p/venc. Termo"]))
                s = spot[k]
                grupos.append(dict(id=None, fonte="alocacao", data_op=dop, vcto=dop + dt.timedelta(days=dias), prazo=dias, ativo=r["Ativo"].strip(), corr=int(num(r["Corretora Exec"])),
                                   preco=num(r["Preço"]), qtd=int(num(r["Quantidade"])), restante=int(num(r["Quantidade"])), id_ordem=r["Id Ordem"].strip(),
                                   spot=(s[0] / s[1]) if s[1] else None, liq=dparse(r["Data de Liquidação"]), arquivo=os.path.basename(p)))
        return grupos

    def ler_legado(self):
        p = os.path.join(self.raiz, "base", "eventos_legado.csv")
        out = []
        if os.path.exists(p):
            for r in ler_csv(p):
                out.append(dict(data=dparse(r["data"]), tipo=r["tipo"], conta=r["conta"], fundo=r["fundo"], corr=int(num(r["corretora"])), ativo=r["ativo"], vcto=dparse(r["vencimento"]),
                                qtd=int(num(r["qtd"])), qtd_ant=r["qtd_anterior"], qtd_atual=r["qtd_atual"], valor=(num(r["valor"]) if r.get("valor", "") != "" else None), contrato=r["contrato"], id_entrada=r["id_entrada"], fonte=r["fonte"]))
        return out

    # ---------- núcleo ----------
    def rodar(self):
        snaps = self.ler_snapshots(); E = self.ler_entradas(); G = self.ler_alocacoes(); L = self.ler_legado()
        if not snaps: raise SystemExit("ERRO: nenhum arquivo em entrada/termos/adm/ (esperado AAAA-MM-DD.csv).")
        self.entradas = E; derivadas = []
        link = {}                       # contrato -> entrada
        eventos = []
        prim_vista = {}
        ult = None
        for i, (d, cs) in enumerate(snaps):
            if ult is not None:
                dprev, prev = ult
                # lacuna: dias úteis sem snapshot entre os dois arquivos
                x, faltam = dprev, []
                while True:
                    x += dt.timedelta(days=1)
                    if x >= d: break
                    if dia_util(x, self.fer): faltam.append(x)
                if faltam: self.avisos.append(f"sem snapshot em {', '.join(f.strftime('%d/%m') for f in faltam)}: eventos entre {dprev:%d/%m} e {d:%d/%m} saem datados de {d:%d/%m}")
                for n, c0 in prev.items():
                    c1 = cs.get(n)
                    base_ev = dict(data=d, data_anterior=dprev, contrato=n, conta=c0["conta"], fundo=self.fundo(c0["conta"]), corretora=c0["corretora"], ativo=c0["ativo"], vencimento=c0["vencimento"],
                                   preco=c0["preco"], aproximada=bool(faltam), fonte="snapshot_adm")
                    if c1 is None:
                        tipo = "Vencimento" if c0["vencimento"] <= d else "Antecipação total"
                        eventos.append(dict(base_ev, tipo=tipo, qtd=c0["qtd"], qtd_anterior=c0["qtd"], qtd_atual=0, valor=r2(c0["preco"] * c0["qtd"])))
                    else:
                        for k in ("conta", "ativo", "vencimento", "corretora"):
                            if c1[k] != c0[k]: self.erros.append(f"{d}: contrato {n} mudou de {k} ({c0[k]} -> {c1[k]}); número reutilizado?")
                        if c1["qtd"] < c0["qtd"]:
                            m = c0["qtd"] - c1["qtd"]
                            eventos.append(dict(base_ev, tipo="Antecipação parcial", qtd=m, qtd_anterior=c0["qtd"], qtd_atual=c1["qtd"], valor=r2(c0["preco"] * m)))
                        elif c1["qtd"] > c0["qtd"]:
                            self.erros.append(f"{d}: contrato {n} AUMENTOU a quantidade ({c0['qtd']} -> {c1['qtd']})")
            novos = [c for n, c in sorted(cs.items()) if n not in link and n not in prim_vista]
            for c in novos: prim_vista[c["contrato"]] = d
            for relax in ((False, True) if i == 0 else (False,)):       # 1º snapshot: 2ª passada aceita contrato já reduzido por antecipação parcial
                for c in novos:
                    if c["contrato"] in link: continue
                    e = self._ligar(c, d, E, G, derivadas, relax)
                    if e is not None: link[c["contrato"]] = e
            ult = (d, cs)
        data_ref, atual = ult
        self.snaps = snaps; self.link = link; self.eventos = eventos; self.derivadas = derivadas; self.G = G; self.L = L
        self.data_ref = data_ref; self.atual = atual; self.prim_vista = prim_vista
        self._status_entradas()
        return self

    def _ligar(self, c, d, E, G, derivadas, relax):
        """Liga um contrato novo a uma entrada. O código de corretora do ADM nem sempre é o da entrada (a corretora 120 aparece no ADM como 120, 186 ou 1026),
        então a chave é conta + ativo + vencimento + quantidade, com a corretora só como desempate.
        1) entrada do histórico; 2) perna do Alocacao.csv (por preço); senão o contrato fica 'sem entrada na base'."""
        cands = [e for e in E if e["fonte"] != "alocacao" and not e["contratos"] and e["conta"] == c["conta"] and e["ativo"] == c["ativo"] and e["vcto"] == c["vencimento"]]
        ex = [e for e in cands if (e["qtd"] > c["qtd"] if relax else e["qtd"] == c["qtd"])]
        if ex:
            e = min(ex, key=lambda e: (0 if e["corr"] == c["corretora"] else 1, abs(e["preco"] - c["preco"]) if e["preco"] else 9, e["data_op"]))
            e["contratos"].append(c["contrato"]); e["qtd_vinculada"] += c["qtd"]; e["corr_adm"] = c["corretora"]; return e
        if relax: return None
        gs = [g for g in G if g["ativo"] == c["ativo"] and g["vcto"] == c["vencimento"] and abs(g["preco"] - c["preco"]) < 0.005 and g["restante"] >= c["qtd"] and g["data_op"] < d]
        if gs:
            g = min(gs, key=lambda g: (0 if g["corr"] == c["corretora"] else 1, g["data_op"], g["id_ordem"])); g["restante"] -= c["qtd"]
            seq = sum(1 for x in derivadas if x["conta"] == c["conta"] and x["ativo"] == c["ativo"] and x["vcto"] == c["vencimento"] and x["data_op"] == g["data_op"]) + 1
            e = dict(id=f"T-{g['data_op']:%Y%m%d}-{c['conta']}-{c['ativo'][:-1]}-{c['vencimento']:%Y%m%d}-{g['corr']}-A{seq:02d}", fonte="alocacao", data_op=g["data_op"], vcto=g["vcto"], prazo=g["prazo"],
                     conta=c["conta"], fundo=self.fundo(c["conta"]), corr=g["corr"], corr_adm=c["corretora"], ativo=c["ativo"], qtd=c["qtd"], preco=c["preco"], spot=g["spot"], id_ordem=g["id_ordem"], valor=c["valor"],
                     carrego="", resultado="", repasse="", antecipou_hist="", dt_antecipacao_hist="", contratos=[c["contrato"]], qtd_vinculada=c["qtd"])
            derivadas.append(e); E.append(e); return e
        return None

    def _status_entradas(self):
        """Status final de cada entrada, nesta ordem de confiança: contrato nos snapshots > evento legado > inferido."""
        ult = self.data_ref; atual = self.atual
        ev_por_contrato = collections.defaultdict(list)
        for ev in self.eventos: ev_por_contrato[ev["contrato"]].append(ev)
        # eventos legados: 1) por TermoID; 2) por conta + ativo + vencimento (o código de corretora do ADM difere do da entrada), alocados às entradas sem contrato por ordem de data, até a quantidade
        leg_id = collections.defaultdict(list); leg_key = collections.defaultdict(list)
        for l in self.L:
            if l["id_entrada"]: leg_id[l["id_entrada"]].append(l)
            else: leg_key[(l["conta"], l["ativo"], l["vcto"])].append(l)
        sem = [e for e in self.entradas if not e["contratos"]]
        cap = {e["id"]: e["qtd"] for e in sem}; atrib = collections.defaultdict(list)
        for e in sem:
            for l in leg_id.get(e["id"], []):
                atrib[e["id"]].append((l, l["qtd"])); cap[e["id"]] = max(0, cap[e["id"]] - l["qtd"])
        grupos = collections.defaultdict(list)
        for e in sorted(sem, key=lambda x: (x["data_op"], x["id"])): grupos[(e["conta"], e["ativo"], e["vcto"])].append(e)
        for k, ents in grupos.items():
            for l in sorted(leg_key.get(k, []), key=lambda l: l["data"]):
                rest = l["qtd"]
                for e in ents:
                    if rest <= 0: break
                    if cap[e["id"]] <= 0: continue
                    t = min(rest, cap[e["id"]]); atrib[e["id"]].append((l, t)); cap[e["id"]] -= t; rest -= t
        for e in sorted(self.entradas, key=lambda x: (x["data_op"], x["id"])):
            e["eventos"] = []; e["qtd_aberta"] = 0; e["status_fonte"] = ""; e["data_evento"] = None
            if e["contratos"]:
                aberta = sum(atual[n]["qtd"] for n in e["contratos"] if n in atual)
                e["qtd_aberta"] = aberta; e["status_fonte"] = "contrato"
                for n in e["contratos"]: e["eventos"] += ev_por_contrato.get(n, [])
                if aberta > 0:
                    e["status"] = "Aberto" if aberta >= e["qtd"] else "Aberto (antecipação parcial)"
                    if e["status"] != "Aberto": e["data_evento"] = max((v["data"] for v in e["eventos"] if v["tipo"] == "Antecipação parcial"), default=None)
                else:
                    last = max(e["eventos"], key=lambda v: v["data"]) if e["eventos"] else None
                    if last: e["status"] = "Vencido" if last["tipo"] == "Vencimento" else "Antecipado"; e["data_evento"] = last["data"]
                    else: e["status"] = "Encerrado (sem evento registrado)"
                continue
            ls = atrib.get(e["id"], [])
            if ls:
                last = max((l for l, _ in ls), key=lambda l: l["data"]); e["status_fonte"] = "evento_legado"
                e["eventos"] = [dict(data=l["data"], tipo=l["tipo"], qtd=t, fonte=l["fonte"]) for l, t in ls]
                tot = sum(t for _, t in ls)
                if tot >= e["qtd"] or last["tipo"] != "Antecipação parcial":
                    e["status"] = "Vencido" if last["tipo"] == "Vencimento" else "Antecipado"; e["data_evento"] = last["data"]
                else:
                    e["status"] = "Aberto (antecipação parcial)"; e["data_evento"] = last["data"]; e["qtd_aberta"] = e["qtd"] - tot
                continue
            if e["antecipou_hist"] == "Sim" and e["dt_antecipacao_hist"]:
                e["status"] = "Antecipado"; e["data_evento"] = dparse(e["dt_antecipacao_hist"]); e["status_fonte"] = "historico"; continue
            e["status_fonte"] = "inferido"
            if somar_uteis(e["data_op"], 2, self.fer) > ult and e["fonte"] != "alocacao": e["status"] = "A liquidar"
            elif e["vcto"] <= ult: e["status"] = "Vencido"; e["data_evento"] = e["vcto"]
            else: e["status"] = "Antecipado"
        # pernas do Alocacao.csv ainda sem contrato no ADM = a liquidar
        self.a_liquidar = [g for g in self.G if g["restante"] > 0]

    # ---------- saídas ----------
    def json_em_aberto(self):
        d0 = self.data_ref; cs = []
        # contratos mais antigos que qualquer contrato ligado a entradas da base do cotas (a partir de 24/07) são "anterior à base"; os mais novos sem entrada precisam ser investigados
        nums_cotas = [int(n) for e in self.entradas if e["fonte"] == "cotas" for n in e["contratos"] if str(n).isdigit()]
        corte_num = min(nums_cotas) if nums_cotas else 0
        ent_por_contrato = {n: e for n, e in self.link.items()}
        for n, c in sorted(self.atual.items(), key=lambda kv: (kv[1]["vencimento"], kv[1]["fundo"] if "fundo" in kv[1] else "", kv[1]["ativo"], kv[0])):
            e = ent_por_contrato.get(n); dias = (c["vencimento"] - d0).days
            cs.append(dict(contrato=n, conta=c["conta"], fundo=self.fundo(c["conta"]), corretora=c["corretora"], corretora_nome=self.cn(c["corretora"]), ativo=c["ativo"], ativo_base=c["ativo"][:-1], vencimento=iso(c["vencimento"]),
                           dias=dias, faixa=faixa(dias), cor="curto" if dias <= LIMITE_COR else "longo", qtd=c["qtd"], preco=c["preco"], valor=r2(c["valor"]),
                           primeira_vez=(iso(self.prim_vista[n]) if self.prim_vista.get(n) and self.prim_vista[n] != self.snaps[0][0] else None),
                           entrada=(dict(id=e["id"], data_operacao=iso(e["data_op"]), preco_spot=e["spot"], id_ordem=e["id_ordem"], fonte=e["fonte"], corretora_entrada=e["corr"], corretora_entrada_nome=self.cn(e["corr"])) if e else None),
                           origem="entrada" if e else ("anterior_a_base" if str(n).isdigit() and int(n) < corte_num else "sem_entrada")))
        funds = [f for f in self.fund_termos] + sorted({c["fundo"] for c in cs} - set(self.fund_termos))
        por_faixa = {f: {k: dict(valor=0.0, contratos=0) for k, _, _ in FAIXAS} for f in funds + ["TOTAL"]}
        for c in cs:
            for f in (c["fundo"], "TOTAL"):
                z = por_faixa[f][c["faixa"]]; z["valor"] = r2(z["valor"] + c["valor"]); z["contratos"] += 1
        por_venc = collections.OrderedDict()
        for c in cs:
            z = por_venc.setdefault(c["vencimento"], dict(vencimento=c["vencimento"], dias=c["dias"], valor=0.0, contratos=0, por_fundo={}))
            z["valor"] = r2(z["valor"] + c["valor"]); z["contratos"] += 1; z["por_fundo"][c["fundo"]] = r2(z["por_fundo"].get(c["fundo"], 0) + c["valor"])
        liq = [dict(data_operacao=iso(g["data_op"]), id_ordem=g["id_ordem"], ativo=g["ativo"], corretora=g["corr"], corretora_nome=self.cn(g["corr"]), preco=g["preco"], qtd_restante=g["restante"], vencimento=iso(g["vcto"]), preco_spot=g["spot"],
                    liquidacao=iso(g["liq"])) for g in self.a_liquidar]
        usados = sorted({c["corretora"] for c in cs} | {g["corr"] for g in self.a_liquidar})
        return dict(data_ref=iso(d0), limite_cor_dias=LIMITE_COR, faixas=[dict(id=k, rotulo=r, ate_dias=(None if lim > 10**8 else lim)) for k, r, lim in FAIXAS], fundos=funds,
                    contratos=cs, corretoras=[dict(codigo=k, nome=self.cn(k)) for k in usados], por_faixa=por_faixa, por_vencimento=list(por_venc.values()), a_liquidar=liq,
                    totais=dict(valor=r2(sum(c["valor"] for c in cs)), contratos=len(cs), sem_entrada=sum(1 for c in cs if not c["entrada"]), a_investigar=sum(1 for c in cs if c["origem"] == "sem_entrada")))

    def json_eventos(self):
        def det(ev):
            return dict(data=iso(ev["data"]), data_anterior=iso(ev.get("data_anterior")), tipo=ev["tipo"], contrato=ev["contrato"], conta=ev["conta"], fundo=ev["fundo"], corretora=ev["corretora"], corretora_nome=self.cn(ev["corretora"]),
                        ativo=ev["ativo"], vencimento=iso(ev["vencimento"]), qtd=ev["qtd"], qtd_anterior=ev["qtd_anterior"], qtd_atual=ev["qtd_atual"], preco=ev.get("preco"), valor=ev.get("valor"),
                        aproximada=ev.get("aproximada", False), fonte=ev["fonte"])
        det_snap = [det(e) for e in sorted(self.eventos, key=lambda x: (x["data"], x["fundo"], x["ativo"], x["contrato"]))]
        legado = [dict(data=iso(l["data"]), data_anterior="", tipo=l["tipo"], contrato=l["contrato"], conta=l["conta"], fundo=l["fundo"], corretora=l["corr"], corretora_nome=self.cn(l["corr"]), ativo=l["ativo"], vencimento=iso(l["vcto"]),
                       qtd=l["qtd"], qtd_anterior=(int(l["qtd_ant"]) if str(l["qtd_ant"]).strip() != "" else None), qtd_atual=(int(l["qtd_atual"]) if str(l["qtd_atual"]).strip() != "" else None),
                       preco=None, valor=l["valor"], aproximada=False, fonte=l["fonte"]) for l in sorted(self.L, key=lambda x: (x["data"], x["ativo"]))]
        todos = legado + det_snap
        cons = collections.OrderedDict()
        for e in sorted(todos, key=lambda x: (x["data"], x["fundo"], x["ativo"]), reverse=False):
            k = (e["data"], e["tipo"], e["fundo"], e["corretora"], e["ativo"], e["vencimento"])
            z = cons.setdefault(k, dict(data=e["data"], tipo=e["tipo"], fundo=e["fundo"], corretora=e["corretora"], corretora_nome=e["corretora_nome"], ativo=e["ativo"], vencimento=e["vencimento"], qtd=0, valor=0.0, contratos=0, fonte=e["fonte"], aproximada=e["aproximada"]))
            z["qtd"] += e["qtd"]; z["contratos"] += 1
            if e["valor"] is not None: z["valor"] = r2(z["valor"] + e["valor"])
        consolidado = sorted(cons.values(), key=lambda x: (x["data"], x["fundo"], x["ativo"]), reverse=True)
        ultimo = max((e["data"] for e in todos), default="")
        return dict(consolidado=consolidado, detalhe=sorted(todos, key=lambda x: (x["data"], x["fundo"], x["ativo"]), reverse=True),
                    datas_snapshot=[iso(d) for d, _ in self.snaps], ultimo_evento=ultimo)

    def json_entradas(self):
        out = []
        for e in sorted(self.entradas, key=lambda x: (x["data_op"], x["id"]), reverse=True):
            out.append(dict(id=e["id"], fonte=e["fonte"], data_operacao=iso(e["data_op"]), vencimento=iso(e["vcto"]), prazo=e["prazo"], conta=e["conta"], fundo=e["fundo"], corretora=e["corr"], corretora_nome=self.cn(e["corr"]), ativo=e["ativo"],
                            corretora_adm=e.get("corr_adm"), corretora_adm_nome=self.cn(e.get("corr_adm")), qtd=e["qtd"], qtd_aberta=e["qtd_aberta"], preco_termo=e["preco"], preco_spot=e["spot"], id_ordem=e["id_ordem"], valor_termo=e["valor"],
                            status=e["status"], status_fonte=e["status_fonte"], data_evento=iso(e.get("data_evento")), contratos=e["contratos"],
                            carrego=(float(e["carrego"]) if e["carrego"] not in ("", None) else None), resultado=(float(e["resultado"]) if e["resultado"] not in ("", None) else None),
                            repasse_corretora=(float(e["repasse"]) if e["repasse"] not in ("", None) else None)))
        cont = collections.Counter(x["status"] for x in out)
        ordem = [x for x in ORDEM_STATUS if x in cont] + sorted(set(cont) - set(ORDEM_STATUS))
        return dict(data_ref=iso(self.data_ref), ordem_status=ordem, entradas=out, por_status={k: cont[k] for k in ordem})

    def json_manifest(self):
        if self.corr_sem:
            msg = "corretora(s) sem de-para na aba support ([DEPARA] CORRETORAS): " + ", ".join(map(str, sorted(self.corr_sem)))
            if msg not in self.avisos: self.avisos.append(msg)
        return dict(data_ref=iso(self.data_ref), snapshots=[iso(d) for d, _ in self.snaps], fundos_termos=self.fund_termos, avisos=self.avisos[:50], erros=self.erros[:50])


def gravar(path, obj):
    novo = json.dumps(obj, ensure_ascii=False, indent=1, sort_keys=False, default=str)
    if os.path.exists(path) and open(path, encoding="utf-8").read() == novo: return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f: f.write(novo)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", default="entrada/termos"); ap.add_argument("--base", default=None); ap.add_argument("--saida", default="public/data/termos")
    ap.add_argument("--permitir-erros", action="store_true")
    a = ap.parse_args()
    m = Motor(a.raiz, a.base or base_mais_recente()).rodar()
    ab = m.json_em_aberto(); en = m.json_entradas(); ev = m.json_eventos()
    mf = m.json_manifest()
    print(f"data de referência: {m.data_ref:%d/%m/%Y} | snapshots: {len(m.snaps)} | contratos abertos: {ab['totais']['contratos']} (R$ {ab['totais']['valor']:,.2f}) | sem entrada na base: {ab['totais']['sem_entrada']}")
    print("entradas por status:", en["por_status"], "| por fonte do status:", dict(collections.Counter(e["status_fonte"] for e in en["entradas"])))
    n_ev = collections.Counter(e["tipo"] for e in m.eventos); print("eventos nos snapshots:", dict(n_ev))
    for x in m.avisos: print("AVISO:", x)
    for x in m.erros: print("ERRO:", x)
    if m.erros and not a.permitir_erros:
        print("nada gravado: corrija os erros acima (ou rode com permitir_erros)"); sys.exit(1)
    alt = [gravar(os.path.join(a.saida, "em_aberto.json"), ab), gravar(os.path.join(a.saida, "entradas.json"), en),
           gravar(os.path.join(a.saida, "eventos.json"), ev), gravar(os.path.join(a.saida, "manifest.json"), mf)]
    print("gravado em", a.saida, "(" + ("com mudanças" if any(alt) else "sem mudanças") + ")")

if __name__ == "__main__": main()
