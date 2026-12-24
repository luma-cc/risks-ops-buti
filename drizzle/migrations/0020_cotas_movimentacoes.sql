ALTER TABLE public.fundos ADD COLUMN IF NOT EXISTS single boolean NOT NULL DEFAULT false;
ALTER TABLE public.fundos ADD COLUMN IF NOT EXISTS encerramento date;
COMMENT ON COLUMN public.fundos.single IS 'Support "single" = Sim: fundo único (entra no AuM como fundo de ponta).';
COMMENT ON COLUMN public.fundos.encerramento IS 'Support "encerramento": vazio enquanto a planilha não trouxer a coluna.';
UPDATE public.fundos SET single = true WHERE cod_carteira IN ('PLUS_CP_RF','Debentures_INFRA_RF','Long_Biased_FIA');

CREATE TABLE public.cotas_mov_cargas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo text NOT NULL,
  linhas_previstas integer NOT NULL CHECK (linhas_previstas > 0),
  estado text NOT NULL DEFAULT 'em_andamento' CHECK (estado IN ('em_andamento','ativa','substituida','cancelada')),
  resumo jsonb NOT NULL DEFAULT '{}'::jsonb,
  iniciado_em timestamptz NOT NULL DEFAULT now(),
  concluido_em timestamptz,
  importado_por text NOT NULL
);
CREATE UNIQUE INDEX cotas_mov_carga_ativa ON public.cotas_mov_cargas (estado) WHERE estado = 'ativa';

CREATE TABLE public.cotas_movimentos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  carga_id uuid NOT NULL REFERENCES public.cotas_mov_cargas(id),
  data date NOT NULL,
  base_data text NOT NULL CHECK (base_data IN ('cotizacao','impacto')),
  fundo text NOT NULL,
  distribuidor text NOT NULL DEFAULT '',
  fluxo_interno boolean NOT NULL,
  recursos_casa boolean NOT NULL,
  cotista_exclusivo boolean NOT NULL,
  cotista_fundo text NOT NULL DEFAULT '',
  categoria text NOT NULL CHECK (categoria IN ('aplicacao','resgate','resgate_total','come_cotas')),
  valor numeric NOT NULL,
  cotas numeric,
  n integer NOT NULL DEFAULT 0,
  origem_dado text NOT NULL CHECK (origem_dado IN ('real','derivado_hist'))
);
CREATE INDEX cotas_movimentos_consulta ON public.cotas_movimentos (carga_id, base_data, data);

REVOKE ALL ON public.cotas_mov_cargas, public.cotas_movimentos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cotas_mov_cargas TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.cotas_movimentos TO authenticated;
GRANT ALL ON public.cotas_mov_cargas, public.cotas_movimentos TO service_role;
ALTER TABLE public.cotas_mov_cargas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cotas_movimentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY mov_cargas_admin_read ON public.cotas_mov_cargas FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY mov_cargas_admin_insert ON public.cotas_mov_cargas FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY mov_cargas_admin_update ON public.cotas_mov_cargas FOR UPDATE TO authenticated USING ((SELECT public.cotas_admin())) WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY mov_admin_read ON public.cotas_movimentos FOR SELECT TO authenticated USING ((SELECT public.cotas_admin()));
CREATE POLICY mov_admin_insert ON public.cotas_movimentos FOR INSERT TO authenticated WITH CHECK ((SELECT public.cotas_admin()));
CREATE POLICY mov_admin_delete ON public.cotas_movimentos FOR DELETE TO authenticated USING ((SELECT public.cotas_admin()));

CREATE FUNCTION public.cotas_mov_iniciar(p_arquivo text, p_linhas integer) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v uuid;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Ação restrita a administradores de Cotas.'; END IF;
  DELETE FROM public.cotas_movimentos WHERE carga_id IN (SELECT id FROM public.cotas_mov_cargas WHERE estado = 'em_andamento');
  UPDATE public.cotas_mov_cargas SET estado = 'cancelada' WHERE estado = 'em_andamento';
  INSERT INTO public.cotas_mov_cargas(arquivo, linhas_previstas, importado_por)
  VALUES (left(p_arquivo, 200), p_linhas, lower(coalesce(auth.jwt() ->> 'email', ''))) RETURNING id INTO v;
  RETURN v;
END $$;

CREATE FUNCTION public.cotas_mov_lote(p_carga uuid, p_linhas jsonb) RETURNS integer
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v integer;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Ação restrita a administradores de Cotas.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cotas_mov_cargas WHERE id = p_carga AND estado = 'em_andamento') THEN RAISE EXCEPTION 'Carga não está em andamento.'; END IF;
  INSERT INTO public.cotas_movimentos(carga_id, data, base_data, fundo, distribuidor, fluxo_interno, recursos_casa, cotista_exclusivo, cotista_fundo, categoria, valor, cotas, n, origem_dado)
  SELECT p_carga, (e ->> 0)::date, e ->> 1, e ->> 2, coalesce(e ->> 3, ''), (e ->> 4)::boolean, (e ->> 5)::boolean, (e ->> 6)::boolean,
         coalesce(e ->> 7, ''), e ->> 8, (e ->> 9)::numeric, nullif(e ->> 10, '')::numeric, (e ->> 11)::integer, e ->> 12
  FROM jsonb_array_elements(p_linhas) e;
  GET DIAGNOSTICS v = ROW_COUNT;
  RETURN v;
END $$;

CREATE FUNCTION public.cotas_mov_concluir(p_carga uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_prev integer; v_n integer; v_resumo jsonb;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Ação restrita a administradores de Cotas.'; END IF;
  SELECT linhas_previstas INTO v_prev FROM public.cotas_mov_cargas WHERE id = p_carga AND estado = 'em_andamento';
  IF v_prev IS NULL THEN RAISE EXCEPTION 'Carga não está em andamento.'; END IF;
  SELECT count(*) INTO v_n FROM public.cotas_movimentos WHERE carga_id = p_carga;
  IF v_n <> v_prev THEN RAISE EXCEPTION 'Carga incompleta: % de % linhas.', v_n, v_prev; END IF;
  SELECT jsonb_build_object('linhas', count(*), 'primeira', min(data), 'ultima', max(data), 'fundos', count(DISTINCT fundo),
    'por_origem', jsonb_build_object('real', count(*) FILTER (WHERE origem_dado = 'real'), 'derivado_hist', count(*) FILTER (WHERE origem_dado = 'derivado_hist')))
  INTO v_resumo FROM public.cotas_movimentos WHERE carga_id = p_carga;
  DELETE FROM public.cotas_movimentos WHERE carga_id <> p_carga;
  UPDATE public.cotas_mov_cargas SET estado = 'substituida' WHERE estado = 'ativa';
  UPDATE public.cotas_mov_cargas SET estado = 'ativa', concluido_em = now(), resumo = v_resumo WHERE id = p_carga;
  RETURN v_resumo;
END $$;

CREATE FUNCTION public.cotas_mov_opcoes() RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE v_carga uuid; r jsonb;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Consulta restrita a administradores de Cotas.'; END IF;
  SELECT id INTO v_carga FROM public.cotas_mov_cargas WHERE estado = 'ativa';
  SELECT jsonb_build_object(
    'hoje', (now() AT TIME ZONE 'America/Sao_Paulo')::date,
    'carga', (SELECT jsonb_build_object('arquivo', arquivo, 'concluido_em', concluido_em, 'importado_por', importado_por, 'resumo', resumo) FROM public.cotas_mov_cargas WHERE id = v_carga),
    'fundos', coalesce((SELECT jsonb_agg(jsonb_build_object('fundo', m.fundo, 'visao', coalesce(CASE WHEN f.excl THEN 'MFO' ELSE nullif(f.classificacao_cvm, '') END, 'Sem classificação'), 'derivado', m.derivado) ORDER BY m.fundo)
      FROM (SELECT fundo, bool_or(origem_dado = 'derivado_hist') AS derivado FROM public.cotas_movimentos WHERE carga_id = v_carga GROUP BY fundo) m
      LEFT JOIN public.fundos f ON lower(f.cod_carteira) = lower(m.fundo)), '[]'::jsonb),
    'distribuidores', coalesce((SELECT jsonb_agg(d ORDER BY d) FROM (SELECT DISTINCT distribuidor AS d FROM public.cotas_movimentos WHERE carga_id = v_carga) x), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;

CREATE FUNCTION public.cotas_mov_painel(p_base text, p_inicio date, p_fim date, p_gran text, p_fundos text[], p_distribuidores text[], p_excluir_casa boolean, p_derivados boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE v_carga uuid; v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_fim date; r jsonb;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Consulta restrita a administradores de Cotas.'; END IF;
  IF p_base NOT IN ('cotizacao','impacto') OR p_gran NOT IN ('day','month','year') OR p_inicio > p_fim THEN RAISE EXCEPTION 'Filtro inválido.'; END IF;
  SELECT id INTO v_carga FROM public.cotas_mov_cargas WHERE estado = 'ativa';
  v_fim := least(p_fim, v_hoje);
  WITH base AS MATERIALIZED (
    SELECT m.data, date_trunc(p_gran, m.data::timestamp)::date AS periodo, m.fundo, m.distribuidor, m.categoria, m.fluxo_interno, m.recursos_casa, m.cotista_exclusivo, m.origem_dado, m.valor, m.n
    FROM public.cotas_movimentos m
    WHERE m.carga_id = v_carga AND m.base_data = p_base
      AND (p_fundos IS NULL OR m.fundo = ANY(p_fundos))
      AND (p_distribuidores IS NULL OR m.distribuidor = ANY(p_distribuidores))
      AND (NOT p_excluir_casa OR NOT m.recursos_casa)
      AND (p_derivados OR m.origem_dado <> 'derivado_hist')
  ), atual AS (SELECT * FROM base WHERE data BETWEEN p_inicio AND v_fim)
  SELECT jsonb_build_object(
    'hoje', v_hoje,
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.periodo) FROM (SELECT periodo, categoria, fluxo_interno AS interno, sum(valor) AS valor, sum(n) AS n, coalesce(sum(n) FILTER (WHERE origem_dado = 'derivado_hist'), 0) AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'fundos', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT fundo AS chave, categoria, fluxo_interno AS interno, sum(valor) AS valor, coalesce(sum(valor) FILTER (WHERE cotista_exclusivo), 0) AS exclusivo, coalesce(sum(valor) FILTER (WHERE recursos_casa), 0) AS casa, sum(n) AS n, coalesce(sum(n) FILTER (WHERE origem_dado = 'derivado_hist'), 0) AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'distribuidores', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT distribuidor AS chave, categoria, fluxo_interno AS interno, sum(valor) AS valor, coalesce(sum(valor) FILTER (WHERE cotista_exclusivo), 0) AS exclusivo, coalesce(sum(valor) FILTER (WHERE recursos_casa), 0) AS casa, sum(n) AS n, coalesce(sum(n) FILTER (WHERE origem_dado = 'derivado_hist'), 0) AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'anterior', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT categoria, sum(valor) AS valor FROM base WHERE NOT fluxo_interno AND data BETWEEN (p_inicio - interval '1 year')::date AND (v_fim - interval '1 year')::date GROUP BY 1) s), '[]'::jsonb),
    'programadas', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.data, s.fundo, s.categoria) FROM (SELECT data, fundo, categoria, sum(valor) AS valor FROM base WHERE NOT fluxo_interno AND data > v_hoje GROUP BY 1, 2, 3 ORDER BY 1, 2, 3 LIMIT 500) s), '[]'::jsonb),
    'programadas_total', coalesce((SELECT sum(valor) FROM base WHERE NOT fluxo_interno AND data > v_hoje), 0)
  ) INTO r;
  RETURN r;
END $$;

CREATE FUNCTION public.cotas_mov_aum(p_inicio date, p_fim date, p_gran text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE v_carga uuid; v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_completo date; r jsonb;
BEGIN
  IF NOT public.cotas_admin() THEN RAISE EXCEPTION 'Consulta restrita a administradores de Cotas.'; END IF;
  IF p_gran NOT IN ('day','month','year') OR p_inicio > p_fim THEN RAISE EXCEPTION 'Filtro inválido.'; END IF;
  SELECT id INTO v_carga FROM public.cotas_mov_cargas WHERE estado = 'ativa';
  SELECT min(u) INTO v_completo FROM (
    SELECT max(h.data) AS u FROM public.fundos f JOIN public.cotas_hist h ON h.cod_carteira = f.cod_carteira
    WHERE (f.feeder OR f.single OR f.excl) AND f.encerramento IS NULL AND f.cod_arquivo <> '' GROUP BY f.cod_carteira) x;
  WITH grade AS (
    SELECT max(d) AS g FROM (SELECT DISTINCT data AS d FROM public.cotas_hist WHERE data BETWEEN p_inicio AND least(p_fim, v_completo, v_hoje)) t GROUP BY date_trunc(p_gran, d::timestamp)
  ), ponta AS (
    SELECT f.cod_carteira, least(coalesce(f.encerramento, 'infinity'::date), (SELECT max(h.data) FROM public.cotas_hist h WHERE h.cod_carteira = f.cod_carteira)) AS fim
    FROM public.fundos f WHERE f.feeder OR f.single OR f.excl
  ), pos AS MATERIALIZED (
    SELECT g.g, p.cod_carteira, x.pl, x.cota FROM grade g CROSS JOIN ponta p
    CROSS JOIN LATERAL (SELECT h.pl, h.cota FROM public.cotas_hist h WHERE h.cod_carteira = p.cod_carteira AND h.data <= g.g ORDER BY h.data DESC LIMIT 1) x
    WHERE g.g <= p.fim
  ), mov AS MATERIALIZED (
    SELECT i, f, data, acum, lead(data) OVER (PARTITION BY i, f ORDER BY data) AS prox FROM (
      SELECT fi.cod_carteira AS i, ff.cod_carteira AS f, m.data,
        sum(sum(CASE WHEN m.categoria = 'aplicacao' THEN coalesce(m.cotas, 0) ELSE -coalesce(m.cotas, 0) END)) OVER (PARTITION BY fi.cod_carteira, ff.cod_carteira ORDER BY m.data) AS acum
      FROM public.cotas_movimentos m
      JOIN public.fundos fi ON lower(fi.cod_carteira) = lower(m.cotista_fundo) AND NOT fi.excl
      JOIN public.fundos ff ON lower(ff.cod_carteira) = lower(m.fundo) AND (ff.feeder OR ff.single OR ff.excl)
      WHERE m.carga_id = v_carga AND m.base_data = 'cotizacao' AND m.cotista_fundo <> '' AND NOT m.cotista_exclusivo AND m.data <= v_hoje
      GROUP BY fi.cod_carteira, ff.cod_carteira, m.data) y
  ), posicoes AS MATERIALIZED (
    SELECT pos.g, mov.i, mov.f, mov.acum AS cotas, greatest(mov.acum, 0) * pos.cota AS valor
    FROM pos JOIN mov ON mov.f = pos.cod_carteira AND mov.data <= pos.g AND (mov.prox IS NULL OR mov.prox > pos.g)
  ), por_inv AS MATERIALIZED (
    SELECT s.g, s.i, s.soma, (SELECT h.pl FROM public.cotas_hist h WHERE h.cod_carteira = s.i AND h.data <= s.g ORDER BY h.data DESC LIMIT 1) AS pl_i
    FROM (SELECT g, i, sum(valor) AS soma FROM posicoes GROUP BY 1, 2) s
  ), ded AS (
    SELECT g, sum(least(soma, coalesce(pl_i, soma))) AS deducao, bool_or(pl_i IS NOT NULL AND soma > pl_i) AS teto FROM por_inv GROUP BY 1
  ), serie AS (
    SELECT b.g AS data, b.bruto, coalesce(d.deducao, 0) AS deducao, b.bruto - coalesce(d.deducao, 0) AS liquido, coalesce(d.teto, false) AS teto
    FROM (SELECT g, sum(pl) AS bruto FROM pos GROUP BY 1) b LEFT JOIN ded d USING (g)
  )
  SELECT jsonb_build_object(
    'completo', v_completo,
    'tem_movimentos', v_carga IS NOT NULL,
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.data) FROM serie s), '[]'::jsonb),
    'ponta', coalesce((SELECT jsonb_agg(jsonb_build_object('fundo', p.cod_carteira, 'pl', p.pl) ORDER BY p.pl DESC) FROM pos p WHERE p.g = (SELECT max(g) FROM grade)), '[]'::jsonb),
    'dupla', coalesce((SELECT jsonb_agg(jsonb_build_object('investidor', p.i, 'fundo', p.f, 'cotas', p.cotas, 'valor', p.valor, 'pl_investidor', v.pl_i, 'teto', v.pl_i IS NOT NULL AND v.soma > v.pl_i) ORDER BY p.valor DESC)
      FROM posicoes p JOIN por_inv v ON v.g = p.g AND v.i = p.i WHERE p.g = (SELECT max(g) FROM grade) AND p.cotas <> 0), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.cotas_mov_iniciar(text, integer), public.cotas_mov_lote(uuid, jsonb), public.cotas_mov_concluir(uuid), public.cotas_mov_opcoes(), public.cotas_mov_painel(text, date, date, text, text[], text[], boolean, boolean), public.cotas_mov_aum(date, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cotas_mov_iniciar(text, integer), public.cotas_mov_lote(uuid, jsonb), public.cotas_mov_concluir(uuid), public.cotas_mov_opcoes(), public.cotas_mov_painel(text, date, date, text, text[], text[], boolean, boolean), public.cotas_mov_aum(date, date, text) TO authenticated, service_role;