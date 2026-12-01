CREATE TABLE public.cotas_apelidos (
  apelido text PRIMARY KEY CHECK (apelido = upper(apelido) AND length(apelido) BETWEEN 1 AND 200),
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('indice','fundo')),
  alvo text NOT NULL,
  confirmado_em timestamptz NOT NULL DEFAULT now(),
  confirmado_por text NOT NULL DEFAULT lower(COALESCE((auth.jwt() ->> 'email'), '')),
  CHECK (tipo <> 'indice' OR alvo IN ('cdi','ibovespa','ida_ipca_infra','ima_geral','ima_b_5','ipca'))
);
REVOKE ALL ON public.cotas_apelidos FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cotas_apelidos TO authenticated;
GRANT ALL ON public.cotas_apelidos TO service_role;
ALTER TABLE public.cotas_apelidos ENABLE ROW LEVEL SECURITY;
CREATE POLICY apelidos_read ON public.cotas_apelidos FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY apelidos_insert ON public.cotas_apelidos FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY apelidos_update ON public.cotas_apelidos FOR UPDATE TO authenticated USING ((SELECT public.cotas_admin())) WITH CHECK ((SELECT public.cotas_admin()));

CREATE OR REPLACE FUNCTION public.cotas_apelido_valido() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.tipo = 'fundo' AND NOT EXISTS (SELECT 1 FROM public.fundos WHERE cod_carteira = NEW.alvo) THEN
    RAISE EXCEPTION 'Fundo % não existe no cadastro.', NEW.alvo USING ERRCODE = 'P0001';
  END IF;
  NEW.confirmado_em := now();
  NEW.confirmado_por := lower(COALESCE((auth.jwt() ->> 'email'), NEW.confirmado_por, ''));
  RETURN NEW;
END $$;
CREATE TRIGGER cotas_apelido_valido BEFORE INSERT OR UPDATE ON public.cotas_apelidos FOR EACH ROW EXECUTE FUNCTION public.cotas_apelido_valido();

INSERT INTO public.cotas_apelidos(apelido,nome,tipo,alvo,confirmado_por) VALUES
 ('CDI','CDI','indice','cdi','carga inicial'),
 ('IBOVESPA','Ibovespa','indice','ibovespa','carga inicial'),
 ('IDA-IPCA INFRAESTRUTURA','IDA-IPCA Infraestrutura','indice','ida_ipca_infra','carga inicial'),
 ('IMA GERAL','IMA Geral','indice','ima_geral','carga inicial'),
 ('IMA-B 5','IMA-B 5','indice','ima_b_5','carga inicial'),
 ('IPCA','IPCA','indice','ipca','carga inicial');

CREATE TABLE public.cotas_mrd_leituras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pasta date NOT NULL,
  arquivo text NOT NULL,
  referencia timestamptz NOT NULL,
  hash text NOT NULL,
  resumo jsonb NOT NULL DEFAULT '{}'::jsonb,
  lido_em timestamptz NOT NULL DEFAULT now(),
  lido_por text NOT NULL DEFAULT lower(COALESCE((auth.jwt() ->> 'email'), ''))
);
REVOKE ALL ON public.cotas_mrd_leituras FROM anon, authenticated;
GRANT SELECT ON public.cotas_mrd_leituras TO authenticated;
GRANT ALL ON public.cotas_mrd_leituras TO service_role;
ALTER TABLE public.cotas_mrd_leituras ENABLE ROW LEVEL SECURITY;
CREATE POLICY mrd_leituras_read ON public.cotas_mrd_leituras FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));

CREATE TABLE public.indices_origem (
  data date NOT NULL, serie text NOT NULL, referencia timestamptz NOT NULL, arquivo text NOT NULL,
  PRIMARY KEY (data, serie)
);
REVOKE ALL ON public.indices_origem FROM anon, authenticated;
GRANT SELECT ON public.indices_origem TO authenticated;
GRANT ALL ON public.indices_origem TO service_role;
ALTER TABLE public.indices_origem ENABLE ROW LEVEL SECURITY;
CREATE POLICY indices_origem_read ON public.indices_origem FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));

CREATE TABLE public.indices_revisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data date NOT NULL, serie text NOT NULL,
  valor_antigo numeric NOT NULL, valor_novo numeric NOT NULL,
  arquivo text NOT NULL, pasta date NOT NULL,
  revisado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.indices_revisoes FROM anon, authenticated;
GRANT SELECT ON public.indices_revisoes TO authenticated;
GRANT ALL ON public.indices_revisoes TO service_role;
ALTER TABLE public.indices_revisoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY indices_revisoes_read ON public.indices_revisoes FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));

CREATE TABLE public.cotas_referencia (
  data date NOT NULL, cod_carteira text NOT NULL REFERENCES public.fundos(cod_carteira),
  cota numeric NOT NULL, arquivo text NOT NULL, referencia timestamptz NOT NULL,
  PRIMARY KEY (data, cod_carteira)
);
REVOKE ALL ON public.cotas_referencia FROM anon, authenticated;
GRANT SELECT ON public.cotas_referencia TO authenticated;
GRANT ALL ON public.cotas_referencia TO service_role;
ALTER TABLE public.cotas_referencia ENABLE ROW LEVEL SECURITY;
CREATE POLICY cotas_referencia_read ON public.cotas_referencia FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));

CREATE TABLE public.selic (
  data date PRIMARY KEY, taxa numeric NOT NULL CHECK (taxa > -1 AND taxa < 1),
  arquivo text NOT NULL, referencia timestamptz NOT NULL
);
REVOKE ALL ON public.selic FROM anon, authenticated;
GRANT SELECT ON public.selic TO authenticated;
GRANT ALL ON public.selic TO service_role;
ALTER TABLE public.selic ENABLE ROW LEVEL SECURITY;
CREATE POLICY selic_read ON public.selic FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));

CREATE TABLE public.cotas_alerta_limites (
  serie text PRIMARY KEY CHECK (serie IN ('cdi','ibovespa','ida_ipca_infra','ima_geral','ima_b_5','ipca')),
  limite numeric NOT NULL CHECK (limite > 0 AND limite < 1),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por text NOT NULL DEFAULT lower(COALESCE((auth.jwt() ->> 'email'), ''))
);
REVOKE ALL ON public.cotas_alerta_limites FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cotas_alerta_limites TO authenticated;
GRANT ALL ON public.cotas_alerta_limites TO service_role;
ALTER TABLE public.cotas_alerta_limites ENABLE ROW LEVEL SECURITY;
CREATE POLICY limites_read ON public.cotas_alerta_limites FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY limites_insert ON public.cotas_alerta_limites FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY limites_update ON public.cotas_alerta_limites FOR UPDATE TO authenticated USING ((SELECT public.cotas_admin())) WITH CHECK ((SELECT public.cotas_admin()));
INSERT INTO public.cotas_alerta_limites(serie,limite,atualizado_por) VALUES
 ('ibovespa',0.05,'carga inicial'),('ida_ipca_infra',0.015,'carga inicial'),('ima_geral',0.015,'carga inicial'),('ima_b_5',0.015,'carga inicial');

CREATE OR REPLACE FUNCTION public.cotas_mrd_registrar(p_pasta date, p_arquivo text, p_referencia timestamptz, p_hash text, p_indices jsonb, p_cotas jsonb, p_selic jsonb, p_resumo jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r jsonb; v_data date; v_serie text; v_valor numeric; v_antigo numeric; v_ref timestamptz;
  n_ind int := 0; n_rev int := 0; n_ign int := 0; n_cot int := 0; n_sel int := 0;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Acesso exclusivo de administradores de Cotas.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cotas_mrd'));
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_indices,'[]'::jsonb)) LOOP
    v_data := (r->>'data')::date; v_serie := r->>'serie'; v_valor := (r->>'valor')::numeric;
    IF v_valor IS NULL THEN CONTINUE; END IF;
    IF v_serie NOT IN ('cdi','ibovespa','ida_ipca_infra','ima_geral','ima_b_5','ipca') THEN RAISE EXCEPTION 'Série inválida: %', v_serie; END IF;
    SELECT referencia INTO v_ref FROM public.indices_origem WHERE data = v_data AND serie = v_serie;
    IF v_ref IS NOT NULL AND v_ref > p_referencia THEN n_ign := n_ign + 1; CONTINUE; END IF;
    INSERT INTO public.indices(data) VALUES (v_data) ON CONFLICT (data) DO NOTHING;
    EXECUTE format('SELECT %I FROM public.indices WHERE data = $1', v_serie) INTO v_antigo USING v_data;
    IF v_antigo IS NOT NULL AND round(v_valor, scale(v_antigo)) <> v_antigo THEN
      INSERT INTO public.indices_revisoes(data,serie,valor_antigo,valor_novo,arquivo,pasta) VALUES (v_data,v_serie,v_antigo,v_valor,p_arquivo,p_pasta);
      n_rev := n_rev + 1;
    END IF;
    IF v_antigo IS DISTINCT FROM v_valor THEN
      EXECUTE format('UPDATE public.indices SET %I = $1 WHERE data = $2', v_serie) USING v_valor, v_data;
    END IF;
    INSERT INTO public.indices_origem(data,serie,referencia,arquivo) VALUES (v_data,v_serie,p_referencia,p_arquivo)
      ON CONFLICT (data,serie) DO UPDATE SET referencia = EXCLUDED.referencia, arquivo = EXCLUDED.arquivo;
    n_ind := n_ind + 1;
  END LOOP;
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_cotas,'[]'::jsonb)) LOOP
    IF (r->>'cota') IS NULL THEN CONTINUE; END IF;
    INSERT INTO public.cotas_referencia(data,cod_carteira,cota,arquivo,referencia)
      VALUES ((r->>'data')::date, r->>'cod_carteira', (r->>'cota')::numeric, p_arquivo, p_referencia)
      ON CONFLICT (data,cod_carteira) DO UPDATE SET cota = EXCLUDED.cota, arquivo = EXCLUDED.arquivo, referencia = EXCLUDED.referencia
      WHERE public.cotas_referencia.referencia <= EXCLUDED.referencia;
    n_cot := n_cot + 1;
  END LOOP;
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_selic,'[]'::jsonb)) LOOP
    IF (r->>'taxa') IS NULL THEN CONTINUE; END IF;
    INSERT INTO public.selic(data,taxa,arquivo,referencia) VALUES ((r->>'data')::date, (r->>'taxa')::numeric, p_arquivo, p_referencia)
      ON CONFLICT (data) DO UPDATE SET taxa = EXCLUDED.taxa, arquivo = EXCLUDED.arquivo, referencia = EXCLUDED.referencia
      WHERE public.selic.referencia <= EXCLUDED.referencia;
    n_sel := n_sel + 1;
  END LOOP;
  INSERT INTO public.cotas_mrd_leituras(pasta,arquivo,referencia,hash,resumo)
    VALUES (p_pasta,p_arquivo,p_referencia,p_hash, COALESCE(p_resumo,'{}'::jsonb) || jsonb_build_object('indices',n_ind,'revisoes',n_rev,'ignorados_mais_antigos',n_ign,'cotas',n_cot,'selic',n_sel));
  RETURN jsonb_build_object('indices',n_ind,'revisoes',n_rev,'ignorados',n_ign,'cotas',n_cot,'selic',n_sel);
END $$;
REVOKE ALL ON FUNCTION public.cotas_mrd_registrar(date,text,timestamptz,text,jsonb,jsonb,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cotas_mrd_registrar(date,text,timestamptz,text,jsonb,jsonb,jsonb,jsonb) TO authenticated, service_role;