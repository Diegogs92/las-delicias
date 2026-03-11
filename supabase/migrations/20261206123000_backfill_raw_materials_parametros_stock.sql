BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE OR REPLACE FUNCTION public.stock_normalize_text(input_text TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT lower(
    regexp_replace(
      unaccent(btrim(coalesce(input_text, ''))),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

DO $$
DECLARE
  v_before_linked INTEGER := 0;
  v_after_linked INTEGER := 0;
  v_updated INTEGER := 0;
  v_ambiguous INTEGER := 0;
  v_unmatched INTEGER := 0;
BEGIN
  IF to_regclass('public.raw_materials') IS NULL OR to_regclass('public.stock_parametros_catalogo') IS NULL THEN
    RAISE NOTICE 'Backfill omitido: faltan tablas raw_materials o stock_parametros_catalogo.';
    RETURN;
  END IF;

  SELECT count(*)
  INTO v_before_linked
  FROM public.raw_materials
  WHERE parametro_catalogo_id IS NOT NULL;

  WITH catalog_base AS (
    SELECT
      id,
      public.stock_normalize_text(producto) AS producto_key
    FROM public.stock_parametros_catalogo
    WHERE activo = true
  ),
  raw_base AS (
    SELECT
      id,
      public.stock_normalize_text(name) AS material_key
    FROM public.raw_materials
    WHERE parametro_catalogo_id IS NULL
  ),
  match_candidates AS (
    SELECT
      rb.id AS material_id,
      cb.id AS catalog_id,
      count(*) OVER (PARTITION BY rb.id) AS material_match_count,
      row_number() OVER (PARTITION BY rb.id ORDER BY cb.id) AS material_rank
    FROM raw_base rb
    JOIN catalog_base cb
      ON rb.material_key = cb.producto_key
  ),
  unique_matches AS (
    SELECT material_id, catalog_id
    FROM match_candidates
    WHERE material_match_count = 1
      AND material_rank = 1
  )
  UPDATE public.raw_materials rm
  SET
    parametro_catalogo_id = um.catalog_id,
    envase = spc.envase,
    cantidad_por_envase = spc.cantidad,
    peso_tamano_por_unidad = spc.peso_tamano,
    unidad_presentacion = spc.unidad_medida,
    updated_at = now()
  FROM unique_matches um
  JOIN public.stock_parametros_catalogo spc
    ON spc.id = um.catalog_id
  WHERE rm.id = um.material_id
    AND rm.parametro_catalogo_id IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  WITH catalog_base AS (
    SELECT
      id,
      public.stock_normalize_text(producto) AS producto_key
    FROM public.stock_parametros_catalogo
    WHERE activo = true
  ),
  raw_base AS (
    SELECT
      id,
      public.stock_normalize_text(name) AS material_key
    FROM public.raw_materials
    WHERE parametro_catalogo_id IS NULL
  ),
  match_candidates AS (
    SELECT
      rb.id AS material_id,
      count(*) OVER (PARTITION BY rb.id) AS material_match_count
    FROM raw_base rb
    JOIN catalog_base cb
      ON rb.material_key = cb.producto_key
  )
  SELECT count(*)
  INTO v_ambiguous
  FROM (
    SELECT material_id
    FROM match_candidates
    GROUP BY material_id
    HAVING max(material_match_count) > 1
  ) ambiguous_rows;

  SELECT count(*)
  INTO v_after_linked
  FROM public.raw_materials
  WHERE parametro_catalogo_id IS NOT NULL;

  SELECT count(*)
  INTO v_unmatched
  FROM public.raw_materials
  WHERE parametro_catalogo_id IS NULL;

  RAISE NOTICE 'Backfill stock parametros: linked antes=%, nuevos=%, linked despues=%, ambiguos=%, sin match=%',
    v_before_linked, v_updated, v_after_linked, v_ambiguous, v_unmatched;
END $$;

COMMIT;
