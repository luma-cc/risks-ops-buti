CREATE TABLE public.fundos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cod_carteira text NOT NULL UNIQUE, cod_arquivo text NOT NULL DEFAULT '', cnpj text NOT NULL, classificacao_cvm text NOT NULL, excl boolean NOT NULL DEFAULT false, visao_butia text NOT NULL, esperado_diario boolean NOT NULL DEFAULT true,
 CONSTRAINT fundos_visao CHECK (visao_butia IN ('MFO','Renda fixa','Multimercado','Ações'))
);
GRANT SELECT ON public.fundos TO authenticated;
GRANT UPDATE (visao_butia, esperado_diario) ON public.fundos TO authenticated;
GRANT ALL ON public.fundos TO service_role;
ALTER TABLE public.fundos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Cotas autorizados consultam fundos" ON public.fundos FOR SELECT TO authenticated USING (public.cotas_autorizado());
CREATE POLICY "Cotas admin edita fundos" ON public.fundos FOR UPDATE TO authenticated USING (public.cotas_admin()) WITH CHECK (public.cotas_admin());
INSERT INTO public.fundos (cod_carteira,cod_arquivo,cnpj,classificacao_cvm,excl,visao_butia,esperado_diario) VALUES
('PLUS_CP_RF','BUTIA_PLUS_CP_FI_RF','40897658000162','Renda fixa',false,'Renda fixa',true),
('TOP_CP_RF','BUTIA_TOP_CP_FIRF_M','23225888000166','Renda fixa',false,'Renda fixa',true),
('TOP_CP_CIC','BUTIA_TOP_FIQ_RF_CP','22344843000148','Renda fixa',false,'Renda fixa',true),
('TOP_PREV_FIFE','BUTIA_TOP_PREV_RF','33520988000179','Renda fixa',false,'Renda fixa',true),
('TOP_PREV_ICATU','BUTIA TOP ICATU SEG PREV FIRF CP','30507510000110','Renda fixa',false,'Renda fixa',true),
('Debentures_INFRA_RF','BUTIA_DEB_RF','23186354000178','Renda fixa',false,'Renda fixa',true),
('Excellence_FIM','BUTIA_EX_MASTER_FIM','19805188000173','Multimercado',false,'Multimercado',true),
('Excellence_CIC','BUTIA_EXCELLENCE_FIQ','22632296000104','Multimercado',false,'Multimercado',true),
('Excellence_PREV_FIM','BUTIA_EXCEL_PREV_FIM','29056024000144','Multimercado',false,'Multimercado',true),
('Excellence_PREV_CIC','BUTIA_PREV_FIC_FIM','28819628000132','Multimercado',false,'Multimercado',true),
('Fundamental_FIA','BUTIA_FUNDAM_FIA_MAS','22662147000180','Ações',false,'Ações',true),
('Fundamental_CIC','BUTIA_FIQ_FIA_FUNDAM','22344837000190','Ações',false,'Ações',true),
('Long_Biased_FIAx','','36499040000177','Ações',false,'Ações',false),
('Long_Biased_FIA','BUTIA_FUND_LB_FIA','36436823000101','Ações',false,'Ações',true),
('Alpha_8_FIA','ALPHA_8_FIA','38048663000159','Ações',true,'MFO',true),
('Campeche_FIA','CAMPECHE_FIA_IE','29055980000101','Ações',true,'MFO',true),
('Jabuticaba_FIM','JABUTICABA_FIM_CP','23234145000152','Multimercado',true,'MFO',true),
('MAMC_FIA','MAMC_FIA','43584326000116','Ações',true,'MFO',true),
('Vila_FIM_CP','VILA_FIM','07865739000105','Multimercado',true,'MFO',true);
CREATE TABLE public.cotas_versoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fundo_id uuid NOT NULL REFERENCES public.fundos(id), data date NOT NULL, dtposicao text NOT NULL, cnpj text NOT NULL, nome text NOT NULL,
 valorcota numeric NOT NULL, quantidade numeric NOT NULL, patliq numeric NOT NULL, valorativos numeric NOT NULL, valorreceber numeric NOT NULL, valorpagar numeric NOT NULL, vlcotasemitir numeric NOT NULL, vlcotasresgatar numeric NOT NULL,
 hash text NOT NULL CHECK (hash ~ '^[a-f0-9]{64}$'), xml_path text NOT NULL, versao integer NOT NULL CHECK (versao > 0), alertas jsonb NOT NULL DEFAULT '[]'::jsonb,
 importado_em timestamptz NOT NULL DEFAULT now(), importado_por uuid NOT NULL, origem text NOT NULL CHECK (origem IN ('manual','sharepoint')), data_pasta date NOT NULL,
 UNIQUE (data,fundo_id,versao), UNIQUE (data,fundo_id,hash)
);
GRANT SELECT ON public.cotas_versoes TO authenticated;
GRANT ALL ON public.cotas_versoes TO service_role;
ALTER TABLE public.cotas_versoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Cotas autorizados leem historico" ON public.cotas_versoes FOR SELECT TO authenticated USING (public.cotas_autorizado());
CREATE INDEX cotas_versoes_consulta ON public.cotas_versoes(data,fundo_id,versao DESC);
CREATE VIEW public.cotas_serie WITH (security_invoker=true) AS SELECT DISTINCT ON (data,fundo_id) * FROM public.cotas_versoes ORDER BY data,fundo_id,versao DESC;
GRANT SELECT ON public.cotas_serie TO authenticated;
GRANT ALL ON public.cotas_serie TO service_role;
CREATE FUNCTION public.cotas_registrar(p_fundo uuid,p_data date,p_hash text,p_path text,p_cab jsonb,p_alertas jsonb,p_origem text,p_pasta date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE anterior integer; existente integer; cadastro text;
BEGIN
 IF NOT public.cotas_admin() OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 SELECT cnpj INTO cadastro FROM public.fundos WHERE id=p_fundo;
 IF cadastro IS NULL OR cadastro <> (p_cab->>'cnpj') THEN RAISE EXCEPTION 'CNPJ divergente do cadastro'; END IF;
 IF p_cab->>'dtposicao' <> to_char(p_data,'YYYYMMDD') THEN RAISE EXCEPTION 'Data inválida'; END IF;
 IF p_path <> p_fundo::text || '/' || p_data::text || '/' || p_hash || '.xml' THEN RAISE EXCEPTION 'Caminho inválido'; END IF;
 IF jsonb_typeof(p_alertas) <> 'array' THEN RAISE EXCEPTION 'Alertas inválidos'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_fundo::text || p_data::text,0));
 SELECT versao INTO existente FROM public.cotas_versoes WHERE fundo_id=p_fundo AND data=p_data AND hash=p_hash;
 IF existente IS NOT NULL THEN RETURN jsonb_build_object('resultado','Igual','versao',existente); END IF;
 SELECT coalesce(max(versao),0) INTO anterior FROM public.cotas_versoes WHERE fundo_id=p_fundo AND data=p_data;
 INSERT INTO public.cotas_versoes(fundo_id,data,dtposicao,cnpj,nome,valorcota,quantidade,patliq,valorativos,valorreceber,valorpagar,vlcotasemitir,vlcotasresgatar,hash,xml_path,versao,alertas,importado_por,origem,data_pasta)
 VALUES(p_fundo,p_data,p_cab->>'dtposicao',p_cab->>'cnpj',p_cab->>'nome',(p_cab->>'valorcota')::numeric,(p_cab->>'quantidade')::numeric,(p_cab->>'patliq')::numeric,(p_cab->>'valorativos')::numeric,(p_cab->>'valorreceber')::numeric,(p_cab->>'valorpagar')::numeric,(p_cab->>'vlcotasemitir')::numeric,(p_cab->>'vlcotasresgatar')::numeric,p_hash,p_path,anterior+1,p_alertas,auth.uid(),p_origem,p_pasta);
 RETURN jsonb_build_object('resultado',CASE WHEN anterior=0 THEN 'Importado' ELSE 'Nova versão' END,'versao',anterior+1);
END;
$$;
REVOKE ALL ON FUNCTION public.cotas_registrar(uuid,date,text,text,jsonb,jsonb,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cotas_registrar(uuid,date,text,text,jsonb,jsonb,text,date) TO authenticated;
CREATE FUNCTION public.cotas_bloquear_mutacao() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Histórico de Cotas é imutável'; END; $$;
CREATE TRIGGER cotas_historico_imutavel BEFORE UPDATE OR DELETE ON public.cotas_versoes FOR EACH ROW EXECUTE FUNCTION public.cotas_bloquear_mutacao();
CREATE POLICY "Cotas admin insere XML original" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='cotas-xml' AND public.cotas_admin());
CREATE POLICY "Cotas admin consulta XML original" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='cotas-xml' AND public.cotas_admin());
COMMENT ON COLUMN public.cotas_versoes.vlcotasemitir IS 'Cabeçalho XML: não representa aplicações realizadas.';
COMMENT ON COLUMN public.cotas_versoes.vlcotasresgatar IS 'Cabeçalho XML: não representa resgates realizados.';