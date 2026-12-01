CREATE OR REPLACE FUNCTION public.cotas_mrd_registrar(p_pasta date, p_arquivo text, p_referencia timestamp with time zone, p_hash text, p_indices jsonb, p_cotas jsonb, p_selic jsonb, p_resumo jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r jsonb; v_data date; v_serie text; v_valor numeric; v_antigo numeric; v_ref timestamptz; ix public.indices%ROWTYPE;
  n_ind int := 0; n_rev int := 0; n_ign int := 0; n_cot int := 0; n_sel int := 0;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Acesso exclusivo de administradores de Cotas.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cotas_mrd'));
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_indices,'[]'::jsonb)) LOOP
    v_data := (r->>'data')::date; v_serie := r->>'serie'; v_valor := (r->>'valor')::numeric;
    IF v_valor IS NULL THEN CONTINUE; END IF;
    IF v_serie IS NULL OR v_serie NOT IN ('cdi','ibovespa','ida_ipca_infra','ima_geral','ima_b_5','ipca') THEN RAISE EXCEPTION 'Série inválida: %', v_serie; END IF;
    SELECT referencia INTO v_ref FROM public.indices_origem WHERE data = v_data AND serie = v_serie;
    IF v_ref IS NOT NULL AND v_ref > p_referencia THEN n_ign := n_ign + 1; CONTINUE; END IF;
    INSERT INTO public.indices(data) VALUES (v_data) ON CONFLICT (data) DO NOTHING;
    SELECT * INTO ix FROM public.indices WHERE data = v_data;
    v_antigo := CASE v_serie WHEN 'cdi' THEN ix.cdi WHEN 'ibovespa' THEN ix.ibovespa WHEN 'ida_ipca_infra' THEN ix.ida_ipca_infra
      WHEN 'ima_geral' THEN ix.ima_geral WHEN 'ima_b_5' THEN ix.ima_b_5 WHEN 'ipca' THEN ix.ipca END;
    IF v_antigo IS NOT NULL AND round(v_valor, scale(v_antigo)) <> v_antigo THEN
      INSERT INTO public.indices_revisoes(data,serie,valor_antigo,valor_novo,arquivo,pasta) VALUES (v_data,v_serie,v_antigo,v_valor,p_arquivo,p_pasta);
      n_rev := n_rev + 1;
    END IF;
    IF v_antigo IS DISTINCT FROM v_valor THEN
      UPDATE public.indices SET
        cdi = CASE WHEN v_serie='cdi' THEN v_valor ELSE cdi END,
        ibovespa = CASE WHEN v_serie='ibovespa' THEN v_valor ELSE ibovespa END,
        ida_ipca_infra = CASE WHEN v_serie='ida_ipca_infra' THEN v_valor ELSE ida_ipca_infra END,
        ima_geral = CASE WHEN v_serie='ima_geral' THEN v_valor ELSE ima_geral END,
        ima_b_5 = CASE WHEN v_serie='ima_b_5' THEN v_valor ELSE ima_b_5 END,
        ipca = CASE WHEN v_serie='ipca' THEN v_valor ELSE ipca END
      WHERE data = v_data;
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
END $function$;
REVOKE EXECUTE ON FUNCTION public.cotas_mrd_registrar(date,text,timestamptz,text,jsonb,jsonb,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cotas_mrd_registrar(date,text,timestamptz,text,jsonb,jsonb,jsonb,jsonb) TO authenticated;