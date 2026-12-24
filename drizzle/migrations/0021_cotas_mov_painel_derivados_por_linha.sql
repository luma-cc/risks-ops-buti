CREATE OR REPLACE FUNCTION public.cotas_mov_painel(p_base text, p_inicio date, p_fim date, p_gran text, p_fundos text[], p_distribuidores text[], p_excluir_casa boolean, p_derivados boolean) RETURNS jsonb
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
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.periodo) FROM (SELECT periodo, categoria, fluxo_interno AS interno, sum(valor) AS valor, sum(n) AS n, count(*) FILTER (WHERE origem_dado = 'derivado_hist') AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'fundos', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT fundo AS chave, categoria, fluxo_interno AS interno, sum(valor) AS valor, coalesce(sum(valor) FILTER (WHERE cotista_exclusivo), 0) AS exclusivo, coalesce(sum(valor) FILTER (WHERE recursos_casa), 0) AS casa, sum(n) AS n, count(*) FILTER (WHERE origem_dado = 'derivado_hist') AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'distribuidores', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT distribuidor AS chave, categoria, fluxo_interno AS interno, sum(valor) AS valor, coalesce(sum(valor) FILTER (WHERE cotista_exclusivo), 0) AS exclusivo, coalesce(sum(valor) FILTER (WHERE recursos_casa), 0) AS casa, sum(n) AS n, count(*) FILTER (WHERE origem_dado = 'derivado_hist') AS n_deriv FROM atual GROUP BY 1, 2, 3) s), '[]'::jsonb),
    'anterior', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT categoria, sum(valor) AS valor FROM base WHERE NOT fluxo_interno AND data BETWEEN (p_inicio - interval '1 year')::date AND (v_fim - interval '1 year')::date GROUP BY 1) s), '[]'::jsonb),
    'programadas', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.data, s.fundo, s.categoria) FROM (SELECT data, fundo, categoria, sum(valor) AS valor FROM base WHERE NOT fluxo_interno AND data > v_hoje GROUP BY 1, 2, 3 ORDER BY 1, 2, 3 LIMIT 500) s), '[]'::jsonb),
    'programadas_total', coalesce((SELECT sum(valor) FROM base WHERE NOT fluxo_interno AND data > v_hoje), 0)
  ) INTO r;
  RETURN r;
END $$;