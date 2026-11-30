CREATE TABLE public.termos_genial_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hash text NOT NULL UNIQUE CHECK (hash ~ '^[0-9a-f]{64}$'),
  arquivo text NOT NULL,
  caminho text NOT NULL,
  data_devolucao date NOT NULL,
  salvo_em timestamptz,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  enviado_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', '')),
  linhas jsonb NOT NULL CHECK (jsonb_typeof(linhas) = 'array'),
  selic jsonb NOT NULL CHECK (jsonb_typeof(selic) = 'array')
);
REVOKE ALL ON public.termos_genial_uploads FROM anon, authenticated;
GRANT SELECT, INSERT ON public.termos_genial_uploads TO authenticated;
GRANT ALL ON public.termos_genial_uploads TO service_role;
ALTER TABLE public.termos_genial_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin le uploads genial" ON public.termos_genial_uploads FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin envia upload genial" ON public.termos_genial_uploads FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.cotas_admin()) AND enviado_por = lower(coalesce(auth.jwt() ->> 'email', '')) AND enviado_em > now() - interval '5 minutes');
CREATE POLICY "Admin le arquivos genial" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'termos-genial' AND (SELECT public.cotas_admin()));
CREATE POLICY "Admin envia arquivos genial" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'termos-genial' AND (SELECT public.cotas_admin()));