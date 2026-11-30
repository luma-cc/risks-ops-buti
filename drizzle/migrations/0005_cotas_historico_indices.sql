CREATE TABLE public.cotas_hist (data date NOT NULL, cod_carteira text NOT NULL, captacao numeric, resgate numeric, pl numeric NOT NULL, qtd_cotas numeric, cota numeric NOT NULL, origem text NOT NULL CHECK (origem IN ('carga Excel','XML')), xml_versao integer, PRIMARY KEY(data,cod_carteira));
REVOKE ALL ON public.cotas_hist FROM anon, authenticated;
GRANT SELECT ON public.cotas_hist TO authenticated;
GRANT ALL ON public.cotas_hist TO service_role;
ALTER TABLE public.cotas_hist ENABLE ROW LEVEL SECURITY;
CREATE POLICY hist_admin_read ON public.cotas_hist FOR SELECT TO authenticated USING(public.cotas_admin());
CREATE INDEX cotas_hist_fundo_data ON public.cotas_hist(cod_carteira,data);
CREATE TABLE public.cotas_hist_excel (data date NOT NULL, cod_carteira text NOT NULL, captacao numeric, resgate numeric, pl numeric NOT NULL, qtd_cotas numeric, cota numeric NOT NULL, PRIMARY KEY(data,cod_carteira));
REVOKE ALL ON public.cotas_hist_excel FROM anon, authenticated;
GRANT SELECT ON public.cotas_hist_excel TO authenticated;
GRANT ALL ON public.cotas_hist_excel TO service_role;
ALTER TABLE public.cotas_hist_excel ENABLE ROW LEVEL SECURITY;
CREATE POLICY hist_excel_admin_read ON public.cotas_hist_excel FOR SELECT TO authenticated USING(public.cotas_admin());
CREATE TABLE public.indices (data date PRIMARY KEY, cdi numeric, ibovespa numeric, ida_ipca_infra numeric, ima_geral numeric, ima_b_5 numeric, ipca numeric);
REVOKE ALL ON public.indices FROM anon, authenticated;
GRANT SELECT ON public.indices TO authenticated;
GRANT ALL ON public.indices TO service_role;
ALTER TABLE public.indices ENABLE ROW LEVEL SECURITY;
CREATE POLICY indices_admin_read ON public.indices FOR SELECT TO authenticated USING(public.cotas_admin());
CREATE FUNCTION public.cotas_hist_da_carga() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 INSERT INTO public.cotas_hist(data,cod_carteira,captacao,resgate,pl,qtd_cotas,cota,origem) VALUES(NEW.data,NEW.cod_carteira,NEW.captacao,NEW.resgate,NEW.pl,NEW.qtd_cotas,NEW.cota,'carga Excel') ON CONFLICT(data,cod_carteira) DO UPDATE SET captacao=EXCLUDED.captacao,resgate=EXCLUDED.resgate;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.cotas_hist_da_carga() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cotas_hist_carga AFTER INSERT ON public.cotas_hist_excel FOR EACH ROW EXECUTE FUNCTION public.cotas_hist_da_carga();
CREATE FUNCTION public.cotas_hist_do_xml() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE codigo text; BEGIN
 SELECT cod_carteira INTO codigo FROM public.fundos WHERE id=NEW.fundo_id;
 INSERT INTO public.cotas_hist(data,cod_carteira,cota,qtd_cotas,pl,origem,xml_versao) VALUES(NEW.data,codigo,NEW.valorcota,NEW.quantidade,NEW.patliq,'XML',NEW.versao)
 ON CONFLICT(data,cod_carteira) DO UPDATE SET cota=EXCLUDED.cota,qtd_cotas=EXCLUDED.qtd_cotas,pl=EXCLUDED.pl,origem='XML',xml_versao=EXCLUDED.xml_versao WHERE cotas_hist.xml_versao IS NULL OR EXCLUDED.xml_versao>cotas_hist.xml_versao;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.cotas_hist_do_xml() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cotas_hist_xml AFTER INSERT ON public.cotas_versoes FOR EACH ROW EXECUTE FUNCTION public.cotas_hist_do_xml();
INSERT INTO public.cotas_hist(data,cod_carteira,cota,qtd_cotas,pl,origem,xml_versao)
 SELECT DISTINCT ON(v.data,f.cod_carteira) v.data,f.cod_carteira,v.valorcota,v.quantidade,v.patliq,'XML',v.versao FROM public.cotas_versoes v JOIN public.fundos f ON f.id=v.fundo_id ORDER BY v.data,f.cod_carteira,v.versao DESC;
CREATE VIEW public.cotas_hist_consulta WITH (security_invoker=true) AS SELECT h.*, f.visao_butia, (h.cota/nullif(lag(h.cota) OVER(PARTITION BY h.cod_carteira ORDER BY h.data),0)-1)*100 AS delta_cota, e.cota AS excel_cota,e.qtd_cotas AS excel_qtd_cotas,e.pl AS excel_pl,
 CASE WHEN h.origem='XML' THEN h.cota-e.cota END AS diferenca_cota,
 CASE WHEN h.origem='XML' THEN h.qtd_cotas-e.qtd_cotas END AS diferenca_qtd_cotas,
 CASE WHEN h.origem='XML' THEN h.pl-e.pl END AS diferenca_pl,
 (h.origem='XML' AND e.data IS NOT NULL AND (abs(h.cota-e.cota)>0.0000001 OR abs(h.pl-e.pl)>0.01 OR (e.qtd_cotas IS NOT NULL AND h.qtd_cotas IS NOT NULL AND h.qtd_cotas<>e.qtd_cotas))) AS divergente
 FROM public.cotas_hist h LEFT JOIN public.cotas_hist_excel e USING(data,cod_carteira) LEFT JOIN public.fundos f ON f.cod_carteira=h.cod_carteira;
REVOKE ALL ON public.cotas_hist_consulta FROM anon,authenticated;
GRANT SELECT ON public.cotas_hist_consulta TO authenticated,service_role;
CREATE FUNCTION public.cotas_hist_fundos() RETURNS TABLE(cod_carteira text,cnpj text,visao_butia text,ativo boolean) LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT c.cod_carteira,f.cnpj,coalesce(f.visao_butia,'Sem cadastro'),coalesce(f.cod_arquivo<>'',false) FROM (SELECT DISTINCT h.cod_carteira FROM public.cotas_hist h UNION SELECT f.cod_carteira FROM public.fundos f WHERE public.cotas_admin()) c LEFT JOIN public.fundos f ON f.cod_carteira=c.cod_carteira WHERE public.cotas_admin() ORDER BY c.cod_carteira $$;
REVOKE ALL ON FUNCTION public.cotas_hist_fundos() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cotas_hist_fundos() TO authenticated,service_role;