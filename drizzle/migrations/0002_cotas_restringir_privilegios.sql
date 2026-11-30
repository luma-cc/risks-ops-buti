REVOKE ALL ON public.fundos FROM anon, authenticated;
GRANT SELECT ON public.fundos TO authenticated;
GRANT UPDATE (visao_butia,esperado_diario) ON public.fundos TO authenticated;
REVOKE ALL ON public.cotas_versoes FROM anon, authenticated;
GRANT SELECT ON public.cotas_versoes TO authenticated;
REVOKE ALL ON public.cotas_serie FROM anon, authenticated;
GRANT SELECT ON public.cotas_serie TO authenticated;
CREATE FUNCTION public.cotas_proteger_cadastro() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF ROW(NEW.id,NEW.cod_carteira,NEW.cod_arquivo,NEW.cnpj,NEW.classificacao_cvm,NEW.excl) IS DISTINCT FROM ROW(OLD.id,OLD.cod_carteira,OLD.cod_arquivo,OLD.cnpj,OLD.classificacao_cvm,OLD.excl) THEN RAISE EXCEPTION 'Somente visão Butiá e esperado diário podem ser alterados'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cotas_cadastro_campos_protegidos BEFORE UPDATE ON public.fundos FOR EACH ROW EXECUTE FUNCTION public.cotas_proteger_cadastro();