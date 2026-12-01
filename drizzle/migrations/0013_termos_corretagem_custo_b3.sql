ALTER TABLE public.termos_corretagem_parametros ADD COLUMN custo_b3 numeric NOT NULL DEFAULT 0.0908 CHECK (custo_b3 >= 0 AND custo_b3 < 100);
ALTER TABLE public.termos_corretagem_parametros ALTER COLUMN percentual_divisao DROP DEFAULT, ALTER COLUMN percentual_divisao DROP NOT NULL;
ALTER TABLE public.termos_corretagem_parametros ALTER COLUMN vale_vencimento DROP DEFAULT, ALTER COLUMN vale_vencimento DROP NOT NULL;
UPDATE public.termos_corretagem_parametros SET percentual_divisao = NULL, vale_vencimento = NULL, rebate = NULL WHERE corretora IS NOT NULL;
COMMENT ON COLUMN public.termos_corretagem_parametros.vencimento_confirmado IS 'DEPRECATED: not used by the brokerage calculation';
COMMENT ON COLUMN public.termos_corretagem_parametros.rebate_unidade IS 'DEPRECATED: not used yet';