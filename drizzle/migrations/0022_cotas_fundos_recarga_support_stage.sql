CREATE TABLE public.cotas_fundos_recarga_stage (dados jsonb NOT NULL);
REVOKE ALL ON public.cotas_fundos_recarga_stage FROM anon, authenticated;
GRANT ALL ON public.cotas_fundos_recarga_stage TO service_role;
ALTER TABLE public.cotas_fundos_recarga_stage ENABLE ROW LEVEL SECURITY;