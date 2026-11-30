ALTER POLICY hist_admin_read ON public.cotas_hist USING ((SELECT public.cotas_admin()));
ALTER POLICY hist_excel_admin_read ON public.cotas_hist_excel USING ((SELECT public.cotas_admin()));
ALTER POLICY indices_admin_read ON public.indices USING ((SELECT public.cotas_admin()));
ALTER POLICY conferencias_admin_read ON public.cotas_hist_conferencias USING ((SELECT public.cotas_admin()));
ALTER POLICY "Cotas autorizados consultam fundos" ON public.fundos USING ((SELECT public.cotas_autorizado()));