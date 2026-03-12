BEGIN;

DO $$
BEGIN
  IF to_regclass('public.raw_materials') IS NULL OR to_regclass('public.stock_parametros_catalogo') IS NULL THEN
    RAISE NOTICE 'Enforcement omitido: faltan tablas raw_materials o stock_parametros_catalogo.';
    RETURN;
  END IF;

  ALTER TABLE public.raw_materials
    ADD COLUMN IF NOT EXISTS parametro_catalogo_id UUID,
    ADD COLUMN IF NOT EXISTS envase TEXT,
    ADD COLUMN IF NOT EXISTS cantidad_por_envase NUMERIC(12,3),
    ADD COLUMN IF NOT EXISTS peso_tamano_por_unidad NUMERIC(12,4),
    ADD COLUMN IF NOT EXISTS unidad_presentacion public.stock_unidad_medida;
END $$;

CREATE OR REPLACE FUNCTION public.raw_materials_sync_from_catalog()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_catalog public.stock_parametros_catalogo%ROWTYPE;
BEGIN
  IF NEW.parametro_catalogo_id IS NULL THEN
    RAISE EXCEPTION 'raw_materials debe originarse desde stock_parametros_catalogo (parametro_catalogo_id requerido)';
  END IF;

  SELECT *
  INTO v_catalog
  FROM public.stock_parametros_catalogo
  WHERE id = NEW.parametro_catalogo_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe el parametro_catalogo_id % en stock_parametros_catalogo', NEW.parametro_catalogo_id;
  END IF;

  IF coalesce(v_catalog.activo, false) = false THEN
    RAISE EXCEPTION 'El parametro de catalogo % esta inactivo', NEW.parametro_catalogo_id;
  END IF;

  NEW.name := v_catalog.producto;
  NEW.unit := v_catalog.unidad_medida::text;
  NEW.envase := v_catalog.envase;
  NEW.cantidad_por_envase := v_catalog.cantidad;
  NEW.peso_tamano_por_unidad := v_catalog.peso_tamano;
  NEW.unidad_presentacion := v_catalog.unidad_medida;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.raw_materials') IS NULL THEN
    RETURN;
  END IF;

  DROP TRIGGER IF EXISTS raw_materials_sync_from_catalog_before_i_u ON public.raw_materials;

  CREATE TRIGGER raw_materials_sync_from_catalog_before_i_u
  BEFORE INSERT OR UPDATE OF parametro_catalogo_id, name, unit, envase, cantidad_por_envase, peso_tamano_por_unidad, unidad_presentacion
  ON public.raw_materials
  FOR EACH ROW
  EXECUTE FUNCTION public.raw_materials_sync_from_catalog();
END $$;

CREATE OR REPLACE FUNCTION public.stock_movements_require_catalog_material()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parametro_catalogo_id UUID;
BEGIN
  SELECT parametro_catalogo_id
  INTO v_parametro_catalogo_id
  FROM public.raw_materials
  WHERE id = NEW.material_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La materia prima % no existe.', NEW.material_id;
  END IF;

  IF v_parametro_catalogo_id IS NULL THEN
    RAISE EXCEPTION 'Solo se permiten movimientos para materias primas del catalogo.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.stock_movements') IS NULL THEN
    RETURN;
  END IF;

  DROP TRIGGER IF EXISTS stock_movements_require_catalog_material_before_i_u ON public.stock_movements;

  CREATE TRIGGER stock_movements_require_catalog_material_before_i_u
  BEFORE INSERT OR UPDATE OF material_id
  ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.stock_movements_require_catalog_material();
END $$;

COMMIT;
