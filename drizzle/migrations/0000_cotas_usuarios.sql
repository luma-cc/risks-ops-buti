CREATE TYPE public.cotas_papel AS ENUM ('admin', 'operador', 'leitor');

CREATE TABLE public.cotas_usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND email ~ '^[a-z0-9._%+-]+@butiainvestimentos\.com\.br$'),
  nome text NOT NULL,
  papel public.cotas_papel NOT NULL DEFAULT 'leitor',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.cotas_usuarios TO authenticated;
GRANT ALL ON public.cotas_usuarios TO service_role;
ALTER TABLE public.cotas_usuarios ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.cotas_meu_papel()
RETURNS public.cotas_papel LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT papel FROM public.cotas_usuarios
  WHERE email = lower(coalesce(auth.jwt() ->> 'email', '')) AND ativo
$$;

CREATE OR REPLACE FUNCTION public.cotas_autorizado()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.cotas_meu_papel() IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.cotas_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(public.cotas_meu_papel() = 'admin', false)
$$;

REVOKE EXECUTE ON FUNCTION public.cotas_meu_papel(), public.cotas_autorizado(), public.cotas_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cotas_meu_papel(), public.cotas_autorizado(), public.cotas_admin() TO authenticated;

CREATE POLICY "Autorizados ativos leem" ON public.cotas_usuarios FOR SELECT TO authenticated USING (public.cotas_autorizado());
CREATE POLICY "Admin inclui" ON public.cotas_usuarios FOR INSERT TO authenticated WITH CHECK (public.cotas_admin());
CREATE POLICY "Admin altera" ON public.cotas_usuarios FOR UPDATE TO authenticated USING (public.cotas_admin()) WITH CHECK (public.cotas_admin());

CREATE OR REPLACE FUNCTION public.cotas_touch() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER cotas_usuarios_touch BEFORE UPDATE ON public.cotas_usuarios FOR EACH ROW EXECUTE FUNCTION public.cotas_touch();