CREATE FUNCTION public.cadastro_recarregar(p_fundos jsonb, p_ultima timestamptz) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Recarga restrita a administradores.'; END IF;
  IF jsonb_typeof(p_fundos) IS DISTINCT FROM 'array' OR jsonb_array_length(p_fundos) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Support inválida.'; END IF;
  LOCK TABLE public.fundos IN SHARE ROW EXCLUSIVE MODE;
  IF (SELECT max(atualizado_em) FROM public.fundos) IS DISTINCT FROM p_ultima THEN RAISE EXCEPTION 'Cadastro alterado após a comparação. Compare novamente.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_fundos) f WHERE coalesce(f->>'cod_carteira','')='' OR length(regexp_replace(coalesce(f->>'cnpj',''),'[^0-9]','','g'))>14) THEN RAISE EXCEPTION 'Código ou CNPJ inválido.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_fundos) f GROUP BY f->>'cod_carteira' HAVING count(*)>1) THEN RAISE EXCEPTION 'Código de carteira repetido na support.'; END IF;
  INSERT INTO public.fundos (cod_carteira,cod_arquivo,cnpj,classificacao_cvm,excl,visao_butia,esperado_diario,nome,apelido,cod_quantum,administrador,cnpj_administrador,taxa_adm,benchmark,feeder,single,encerramento,atualizado_em)
  SELECT x.cod_carteira,x.cod_arquivo,CASE WHEN regexp_replace(coalesce(x.cnpj,''),'[^0-9]','','g')='' THEN '' ELSE lpad(regexp_replace(x.cnpj,'[^0-9]','','g'),14,'0') END,x.classificacao_cvm,x.excl,CASE WHEN x.excl THEN 'MFO' ELSE x.classificacao_cvm END,x.esperado_diario,x.nome,x.apelido,x.cod_quantum,x.administrador,x.cnpj_administrador,x.taxa_adm,x.benchmark,x.feeder,x.single,x.encerramento,now()
  FROM jsonb_to_recordset(p_fundos) AS x(cod_carteira text,cod_arquivo text,cnpj text,classificacao_cvm text,excl boolean,visao_butia text,esperado_diario boolean,nome text,apelido text,cod_quantum text,administrador text,cnpj_administrador text,taxa_adm numeric,benchmark text,feeder boolean,single boolean,encerramento date)
  ON CONFLICT(cod_carteira) DO UPDATE SET cod_arquivo=EXCLUDED.cod_arquivo,cnpj=EXCLUDED.cnpj,classificacao_cvm=EXCLUDED.classificacao_cvm,excl=EXCLUDED.excl,visao_butia=EXCLUDED.visao_butia,esperado_diario=EXCLUDED.esperado_diario,nome=EXCLUDED.nome,apelido=EXCLUDED.apelido,cod_quantum=EXCLUDED.cod_quantum,administrador=EXCLUDED.administrador,cnpj_administrador=EXCLUDED.cnpj_administrador,taxa_adm=EXCLUDED.taxa_adm,benchmark=EXCLUDED.benchmark,feeder=EXCLUDED.feeder,single=EXCLUDED.single,encerramento=EXCLUDED.encerramento,atualizado_em=EXCLUDED.atualizado_em;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.cadastro_recarregar(jsonb,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cadastro_recarregar(jsonb,timestamptz) TO authenticated, service_role;
COMMENT ON FUNCTION public.cadastro_recarregar(jsonb,timestamptz) IS 'Admin-only confirmed support upsert; no deletion; rejects stale comparison.';