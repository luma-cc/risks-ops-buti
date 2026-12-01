DELETE FROM public.cotas_hist_conferencias WHERE cod_carteira='Long_Biased_FIAx';
DELETE FROM public.cotas_referencia WHERE cod_carteira='Long_Biased_FIAx';
DELETE FROM public.cotas_hist WHERE cod_carteira='Long_Biased_FIAx';
DELETE FROM public.cotas_hist_excel WHERE cod_carteira='Long_Biased_FIAx';
DELETE FROM public.cotas_apelidos WHERE tipo='fundo' AND lower(alvo)='long_biased_fiax';
DELETE FROM public.fundos WHERE cod_carteira='Long_Biased_FIAx';