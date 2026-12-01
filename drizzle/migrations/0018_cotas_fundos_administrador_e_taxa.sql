ALTER TABLE public.fundos ADD COLUMN IF NOT EXISTS taxa_adm numeric;
ALTER TABLE public.fundos ADD COLUMN IF NOT EXISTS cnpj_administrador text NOT NULL DEFAULT '';
COMMENT ON COLUMN public.fundos.taxa_adm IS 'Taxa de administração numérica da coluna adm da support; não é o nome do administrador.';
COMMENT ON COLUMN public.fundos.administrador IS 'Preenchido somente pelo cabeçalho exato administrador da support; vazio quando ausente.';
COMMENT ON COLUMN public.fundos.cnpj_administrador IS 'Preenchido somente pelo cabeçalho exato cnpj administrador da support; vazio quando ausente.';