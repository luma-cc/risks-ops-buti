CREATE OR REPLACE FUNCTION public.cotas_mov_aum(p_inicio date, p_fim date, p_gran text) RETURNS jsonb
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
    SELECT f.cod_carteira, coalesce(f.encerramento, (SELECT max(h.data) FROM public.cotas_hist h WHERE h.cod_carteira = f.cod_carteira)) AS fim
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