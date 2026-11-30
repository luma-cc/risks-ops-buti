CREATE TABLE public.cotas_hist_conferencias (data date NOT NULL,cod_carteira text NOT NULL,xml_versao integer NOT NULL,diferenca_cota numeric NOT NULL,diferenca_qtd_cotas numeric,diferenca_pl numeric NOT NULL,divergente boolean NOT NULL,PRIMARY KEY(data,cod_carteira,xml_versao));
REVOKE ALL ON public.cotas_hist_conferencias FROM anon,authenticated;
GRANT SELECT ON public.cotas_hist_conferencias TO authenticated;
GRANT ALL ON public.cotas_hist_conferencias TO service_role;
ALTER TABLE public.cotas_hist_conferencias ENABLE ROW LEVEL SECURITY;
CREATE POLICY conferencias_admin_read ON public.cotas_hist_conferencias FOR SELECT TO authenticated USING(public.cotas_admin());
CREATE FUNCTION public.cotas_hist_guardar_conferencia() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE codigo text; dia date; BEGIN
 dia=NEW.data;
 IF TG_TABLE_NAME='cotas_versoes' THEN SELECT cod_carteira INTO codigo FROM public.fundos WHERE id=NEW.fundo_id; ELSE codigo=NEW.cod_carteira; END IF;
 INSERT INTO public.cotas_hist_conferencias(data,cod_carteira,xml_versao,diferenca_cota,diferenca_qtd_cotas,diferenca_pl,divergente)
 SELECT v.data,f.cod_carteira,v.versao,v.valorcota-e.cota,v.quantidade-e.qtd_cotas,v.patliq-e.pl,abs(v.valorcota-e.cota)>0.0000001 OR abs(v.patliq-e.pl)>0.01 OR (e.qtd_cotas IS NOT NULL AND v.quantidade<>e.qtd_cotas)
 FROM public.cotas_versoes v JOIN public.fundos f ON f.id=v.fundo_id JOIN public.cotas_hist_excel e ON e.data=v.data AND e.cod_carteira=f.cod_carteira WHERE v.data=dia AND f.cod_carteira=codigo ON CONFLICT DO NOTHING;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.cotas_hist_guardar_conferencia() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cotas_hist_conferir_xml AFTER INSERT ON public.cotas_versoes FOR EACH ROW EXECUTE FUNCTION public.cotas_hist_guardar_conferencia();
CREATE TRIGGER cotas_hist_conferir_excel AFTER INSERT ON public.cotas_hist_excel FOR EACH ROW EXECUTE FUNCTION public.cotas_hist_guardar_conferencia();
INSERT INTO public.cotas_hist_conferencias(data,cod_carteira,xml_versao,diferenca_cota,diferenca_qtd_cotas,diferenca_pl,divergente)
 SELECT v.data,f.cod_carteira,v.versao,v.valorcota-e.cota,v.quantidade-e.qtd_cotas,v.patliq-e.pl,abs(v.valorcota-e.cota)>0.0000001 OR abs(v.patliq-e.pl)>0.01 OR (e.qtd_cotas IS NOT NULL AND v.quantidade<>e.qtd_cotas)
 FROM public.cotas_versoes v JOIN public.fundos f ON f.id=v.fundo_id JOIN public.cotas_hist_excel e ON e.data=v.data AND e.cod_carteira=f.cod_carteira;