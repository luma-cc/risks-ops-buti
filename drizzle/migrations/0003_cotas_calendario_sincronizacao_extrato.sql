CREATE TABLE public.feriados (data date PRIMARY KEY, feriado text NOT NULL);
REVOKE ALL ON public.feriados FROM anon, authenticated;
GRANT SELECT ON public.feriados TO authenticated; GRANT ALL ON public.feriados TO service_role;
ALTER TABLE public.feriados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Cotas consulta calendario" ON public.feriados FOR SELECT TO authenticated USING (public.cotas_autorizado());
INSERT INTO public.feriados(data,feriado) SELECT d::date,n FROM (VALUES
('2024','02-12','02-13','03-29','05-30'),('2025','03-03','03-04','04-18','06-19'),('2026','02-16','02-17','04-03','06-04'),('2027','02-08','02-09','03-26','05-27'),('2028','02-28','02-29','04-14','06-15'),('2029','02-12','02-13','03-30','05-31'),('2030','03-04','03-05','04-19','06-20'),('2031','02-24','02-25','04-11','06-12'),('2032','02-09','02-10','03-26','05-27'),('2033','02-28','03-01','04-15','06-16'),('2034','02-20','02-21','04-07','06-08'),('2035','02-05','02-06','03-23','05-24')) AS anos(a,c1,c2,p,c) CROSS JOIN LATERAL (VALUES (a||'-01-01','Confraternização Universal'),(a||'-'||c1,'Carnaval'),(a||'-'||c2,'Carnaval'),(a||'-'||p,'Paixão de Cristo'),(a||'-04-21','Tiradentes'),(a||'-05-01','Dia do Trabalho'),(a||'-'||c,'Corpus Christi'),(a||'-09-07','Independência do Brasil'),(a||'-10-12','Nossa Sr.a Aparecida - Padroeira do Brasil'),(a||'-11-02','Finados'),(a||'-11-15','Proclamação da República'),(a||'-11-20','Dia Nacional de Zumbi e da Consciência Negra'),(a||'-12-25','Natal')) AS f(d,n);
CREATE TABLE public.cotas_sincronizacoes (data date PRIMARY KEY, ultima_em timestamptz NOT NULL DEFAULT now(), resultados jsonb NOT NULL DEFAULT '[]', estado text NOT NULL);
REVOKE ALL ON public.cotas_sincronizacoes FROM anon, authenticated;
GRANT SELECT,INSERT,UPDATE ON public.cotas_sincronizacoes TO authenticated; GRANT ALL ON public.cotas_sincronizacoes TO service_role;
ALTER TABLE public.cotas_sincronizacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Cotas le sincronizacoes" ON public.cotas_sincronizacoes FOR SELECT TO authenticated USING (public.cotas_autorizado());
CREATE POLICY "Admin registra sincronizacao" ON public.cotas_sincronizacoes FOR INSERT TO authenticated WITH CHECK (public.cotas_admin());
CREATE POLICY "Admin atualiza sincronizacao" ON public.cotas_sincronizacoes FOR UPDATE TO authenticated USING (public.cotas_admin()) WITH CHECK (public.cotas_admin());
CREATE TABLE public.cotas_extratos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cnpj text NOT NULL CHECK(cnpj ~ '^[0-9]{14}$'), data date NOT NULL, arquivo text NOT NULL, pasta text NOT NULL, referencia timestamptz NOT NULL, hash text NOT NULL, linhas jsonb NOT NULL CHECK(jsonb_typeof(linhas)='array'), importado_em timestamptz NOT NULL DEFAULT now(), UNIQUE(cnpj,data,pasta,arquivo,hash));
REVOKE ALL ON public.cotas_extratos FROM anon, authenticated;
GRANT SELECT,INSERT ON public.cotas_extratos TO authenticated; GRANT ALL ON public.cotas_extratos TO service_role;
ALTER TABLE public.cotas_extratos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin le extratos" ON public.cotas_extratos FOR SELECT TO authenticated USING (public.cotas_admin());
CREATE POLICY "Admin importa extratos" ON public.cotas_extratos FOR INSERT TO authenticated WITH CHECK (public.cotas_admin() AND EXISTS(SELECT 1 FROM public.fundos f WHERE f.cnpj=cotas_extratos.cnpj AND f.cod_arquivo<>''));
CREATE INDEX cotas_extratos_data ON public.cotas_extratos(data,cnpj,referencia DESC);
CREATE TRIGGER cotas_extratos_imutaveis BEFORE UPDATE OR DELETE ON public.cotas_extratos FOR EACH ROW EXECUTE FUNCTION public.cotas_bloquear_mutacao();
CREATE OR REPLACE FUNCTION public.cotas_bloquear_mutacao() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_TABLE_NAME='cotas_versoes' AND TG_OP='UPDATE' AND (to_jsonb(NEW)-'alertas')=(to_jsonb(OLD)-'alertas') AND current_user IN ('postgres','service_role','supabase_admin') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Histórico de Cotas é imutável'; END; $$;
COMMENT ON COLUMN public.cotas_versoes.alertas IS 'Conferencias derivadas podem ser reprocessadas por acesso privilegiado sem alterar o XML ou sua versao.';