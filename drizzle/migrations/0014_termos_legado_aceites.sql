CREATE TABLE public.termos_legado_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  data_corte date NOT NULL DEFAULT '2026-11-27',
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por text NOT NULL DEFAULT lower(COALESCE((auth.jwt() ->> 'email'), ''))
);
REVOKE ALL ON public.termos_legado_config FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.termos_legado_config TO authenticated;
GRANT ALL ON public.termos_legado_config TO service_role;
ALTER TABLE public.termos_legado_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY legado_config_read ON public.termos_legado_config FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY legado_config_insert ON public.termos_legado_config FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY legado_config_update ON public.termos_legado_config FOR UPDATE TO authenticated USING ((SELECT public.cotas_admin())) WITH CHECK ((SELECT public.cotas_admin()));
INSERT INTO public.termos_legado_config (id, data_corte, atualizado_por) VALUES (true, '2026-11-27', 'padrão');

CREATE TABLE public.termos_aceites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lista text NOT NULL CHECK (lista IN ('genial', 'conferencia', 'trocas', 'datas')),
  chave text NOT NULL CHECK (length(trim(chave)) > 0),
  ate date,
  observacao text NOT NULL CHECK (length(trim(observacao)) > 0),
  aceito_em timestamptz NOT NULL DEFAULT now(),
  aceito_por text NOT NULL DEFAULT lower(COALESCE((auth.jwt() ->> 'email'), ''))
);
CREATE INDEX termos_aceites_lista_idx ON public.termos_aceites (lista, chave);
REVOKE ALL ON public.termos_aceites FROM anon, authenticated;
GRANT SELECT, INSERT ON public.termos_aceites TO authenticated;
GRANT ALL ON public.termos_aceites TO service_role;
ALTER TABLE public.termos_aceites ENABLE ROW LEVEL SECURITY;
CREATE POLICY aceites_read ON public.termos_aceites FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY aceites_insert ON public.termos_aceites FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()) AND aceito_por = lower(COALESCE((auth.jwt() ->> 'email'), '')) AND aceito_em > now() - interval '5 minutes');
INSERT INTO public.termos_aceites (lista, chave, ate, observacao, aceito_por) VALUES
  ('genial', '*', '2026-11-27', 'Fechado em 01/12/2026: passado não será corrigido com a Genial', 'luma (pedido de 01/12/2026)'),
  ('genial', 'saldo|16c1487b-c14f-4250-a562-12aa335274dd', NULL, 'Fechado em 01/12/2026: passado não será corrigido com a Genial (saldo não explicado de R$ 1.920,00)', 'luma (pedido de 01/12/2026)');