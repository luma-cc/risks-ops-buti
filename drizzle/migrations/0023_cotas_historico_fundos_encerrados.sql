CREATE OR REPLACE FUNCTION public.cotas_hist_fundos()
RETURNS TABLE(cod_carteira text, cnpj text, visao_butia text, ativo boolean)
LANGUAGE sql STABLE SET search_path TO public AS $function$
SELECT c.cod_carteira,f.cnpj,coalesce(f.visao_butia,'Sem cadastro'),coalesce(f.cod_arquivo<>'' AND f.encerramento IS NULL,false)
FROM (SELECT DISTINCT h.cod_carteira FROM public.cotas_hist h UNION SELECT f.cod_carteira FROM public.fundos f WHERE public.cotas_admin()) c
LEFT JOIN public.fundos f ON f.cod_carteira=c.cod_carteira WHERE public.cotas_admin() ORDER BY c.cod_carteira
$function$;
COMMENT ON TABLE public.cotas_fundos_recarga_stage IS 'DEPRECATED: private staging for completed support registry reload';