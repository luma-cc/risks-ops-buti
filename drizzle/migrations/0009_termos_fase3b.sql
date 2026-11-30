CREATE TABLE public.termos_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data date NOT NULL,
  hash text NOT NULL UNIQUE CHECK (hash ~ '^[0-9a-f]{64}$'),
  arquivo text NOT NULL,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  enviado_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', '')),
  linhas jsonb NOT NULL CHECK (jsonb_typeof(linhas) = 'array')
);
CREATE INDEX termos_snapshots_data_idx ON public.termos_snapshots (data, enviado_em DESC);

CREATE TABLE public.termos_correcoes_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origem text NOT NULL CHECK (origem IN ('entrada','contrato','evento')),
  chave text NOT NULL,
  campo text NOT NULL,
  valor_original date NOT NULL,
  valor_corrigido date NOT NULL,
  corrigido_em timestamptz NOT NULL DEFAULT now(),
  corrigido_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', ''))
);
CREATE INDEX termos_correcoes_chave_idx ON public.termos_correcoes_data (origem, chave);

CREATE TABLE public.termos_genial_lotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL DEFAULT 'Normal' CHECK (tipo IN ('Normal','Correção')),
  inicio date NOT NULL,
  fim date NOT NULL CHECK (fim >= inicio),
  chaves text[] NOT NULL,
  eventos jsonb NOT NULL CHECK (jsonb_typeof(eventos) = 'array'),
  marcado_em timestamptz NOT NULL DEFAULT now(),
  marcado_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', ''))
);
CREATE INDEX termos_genial_lotes_fim_idx ON public.termos_genial_lotes (fim DESC);

CREATE TABLE public.termos_envio_exclusoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL,
  motivo text NOT NULL CHECK (length(trim(motivo)) > 0),
  excluido_em timestamptz NOT NULL DEFAULT now(),
  excluido_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', ''))
);
CREATE INDEX termos_envio_exclusoes_chave_idx ON public.termos_envio_exclusoes (chave);

CREATE TABLE public.termos_envio_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  destinatarios text[] NOT NULL DEFAULT '{}',
  ultimo_fim_manual date,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por text NOT NULL DEFAULT lower(coalesce(auth.jwt() ->> 'email', ''))
);

REVOKE ALL ON public.termos_snapshots, public.termos_correcoes_data, public.termos_genial_lotes, public.termos_envio_exclusoes, public.termos_envio_config FROM anon, authenticated;
GRANT SELECT, INSERT ON public.termos_snapshots, public.termos_correcoes_data, public.termos_genial_lotes, public.termos_envio_exclusoes TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.termos_envio_config TO authenticated;
GRANT ALL ON public.termos_snapshots, public.termos_correcoes_data, public.termos_genial_lotes, public.termos_envio_exclusoes, public.termos_envio_config TO service_role;

ALTER TABLE public.termos_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termos_correcoes_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termos_genial_lotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termos_envio_exclusoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termos_envio_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin le snapshots" ON public.termos_snapshots FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin grava snapshot" ON public.termos_snapshots FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.cotas_admin()) AND enviado_por = lower(coalesce(auth.jwt() ->> 'email', '')) AND enviado_em > now() - interval '5 minutes');
CREATE POLICY "Admin le correcoes" ON public.termos_correcoes_data FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin grava correcao" ON public.termos_correcoes_data FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.cotas_admin()) AND corrigido_por = lower(coalesce(auth.jwt() ->> 'email', '')) AND corrigido_em > now() - interval '5 minutes');
CREATE POLICY "Admin le lotes" ON public.termos_genial_lotes FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin grava lote" ON public.termos_genial_lotes FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.cotas_admin()) AND marcado_por = lower(coalesce(auth.jwt() ->> 'email', '')) AND marcado_em > now() - interval '5 minutes');
CREATE POLICY "Admin le exclusoes" ON public.termos_envio_exclusoes FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin grava exclusao" ON public.termos_envio_exclusoes FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.cotas_admin()) AND excluido_por = lower(coalesce(auth.jwt() ->> 'email', '')) AND excluido_em > now() - interval '5 minutes');
CREATE POLICY "Admin le config envio" ON public.termos_envio_config FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY "Admin cria config envio" ON public.termos_envio_config FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY "Admin altera config envio" ON public.termos_envio_config FOR UPDATE TO authenticated USING ((SELECT public.cotas_admin())) WITH CHECK ((SELECT public.cotas_admin()));

-- An event already sent cannot enter another Normal batch.
CREATE OR REPLACE FUNCTION public.termos_lote_sem_repeticao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('termos_genial_lotes'));
  IF NEW.tipo = 'Normal' AND EXISTS (SELECT 1 FROM public.termos_genial_lotes l WHERE l.tipo = 'Normal' AND l.chaves && NEW.chaves) THEN
    RAISE EXCEPTION 'Há eventos que já foram enviados em outro lote.' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.termos_lote_sem_repeticao() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER termos_lote_sem_repeticao BEFORE INSERT ON public.termos_genial_lotes FOR EACH ROW EXECUTE FUNCTION public.termos_lote_sem_repeticao();