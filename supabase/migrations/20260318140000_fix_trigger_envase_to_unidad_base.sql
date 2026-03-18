-- Actualizar trigger raw_materials_sync_from_catalog para usar unidad_base
-- en lugar de la columna envase que fue eliminada de stock_parametros_catalogo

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
  NEW.envase := coalesce(v_catalog.unidad_transporte, v_catalog.unidad_base);
  NEW.cantidad_por_envase := coalesce(v_catalog.unidades_por_transporte::numeric, v_catalog.cantidad);
  NEW.peso_tamano_por_unidad := v_catalog.peso_tamano;
  NEW.unidad_presentacion := v_catalog.unidad_medida;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
