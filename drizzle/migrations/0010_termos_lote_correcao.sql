ALTER TABLE public.termos_genial_lotes ADD COLUMN corrige_lote_id uuid REFERENCES public.termos_genial_lotes(id);
ALTER TABLE public.termos_genial_lotes ADD CONSTRAINT termos_lote_correcao_aponta CHECK ((tipo = 'Correção') = (corrige_lote_id IS NOT NULL)) NOT VALID;
ALTER TABLE public.termos_correcoes_data DROP CONSTRAINT IF EXISTS termos_correcoes_data_origem_check;
ALTER TABLE public.termos_correcoes_data ADD CONSTRAINT termos_correcoes_data_origem_check CHECK (origem IN ('entrada','contrato','evento','snapshot'));