BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'stock_unidad_medida'
      AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.stock_unidad_medida AS ENUM ('l', 'ml', 'kg', 'g', 'un');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.stock_parametros_catalogo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto TEXT NOT NULL,
  envase TEXT,
  cantidad NUMERIC(12,3),
  peso_tamano NUMERIC(12,4),
  unidad_medida public.stock_unidad_medida NOT NULL DEFAULT 'un',
  flag_litros BOOLEAN NOT NULL DEFAULT false,
  flag_mililitros BOOLEAN NOT NULL DEFAULT false,
  flag_kilos BOOLEAN NOT NULL DEFAULT false,
  flag_gramos BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  source_file TEXT NOT NULL DEFAULT 'Parametros - Stock.csv',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_parametros_catalogo_producto_not_blank CHECK (length(btrim(producto)) > 0),
  CONSTRAINT stock_parametros_catalogo_envase_not_blank CHECK (envase IS NULL OR length(btrim(envase)) > 0),
  CONSTRAINT stock_parametros_catalogo_cantidad_nonneg CHECK (cantidad IS NULL OR cantidad >= 0),
  CONSTRAINT stock_parametros_catalogo_peso_tamano_nonneg CHECK (peso_tamano IS NULL OR peso_tamano >= 0),
  CONSTRAINT stock_parametros_catalogo_unique_param UNIQUE (producto, envase, cantidad, peso_tamano, unidad_medida)
);

CREATE INDEX IF NOT EXISTS idx_stock_parametros_catalogo_producto
  ON public.stock_parametros_catalogo (producto);

CREATE INDEX IF NOT EXISTS idx_stock_parametros_catalogo_envase
  ON public.stock_parametros_catalogo (envase);

CREATE INDEX IF NOT EXISTS idx_stock_parametros_catalogo_unidad
  ON public.stock_parametros_catalogo (unidad_medida);

CREATE INDEX IF NOT EXISTS idx_stock_parametros_catalogo_activo_producto
  ON public.stock_parametros_catalogo (activo, producto);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'stock_parametros_catalogo_set_updated_at'
    ) THEN
      CREATE TRIGGER stock_parametros_catalogo_set_updated_at
      BEFORE UPDATE ON public.stock_parametros_catalogo
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.stock_parametros_catalogo ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'stock_parametros_catalogo'
      AND policyname = 'Allow anon all stock_parametros_catalogo'
  ) THEN
    CREATE POLICY "Allow anon all stock_parametros_catalogo"
      ON public.stock_parametros_catalogo
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

GRANT ALL ON public.stock_parametros_catalogo TO anon, authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.raw_materials') IS NOT NULL THEN
    ALTER TABLE public.raw_materials
      ADD COLUMN IF NOT EXISTS parametro_catalogo_id UUID,
      ADD COLUMN IF NOT EXISTS envase TEXT,
      ADD COLUMN IF NOT EXISTS cantidad_por_envase NUMERIC(12,3),
      ADD COLUMN IF NOT EXISTS peso_tamano_por_unidad NUMERIC(12,4),
      ADD COLUMN IF NOT EXISTS unidad_presentacion public.stock_unidad_medida;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'raw_materials_parametro_catalogo_fk'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_parametro_catalogo_fk
        FOREIGN KEY (parametro_catalogo_id)
        REFERENCES public.stock_parametros_catalogo(id)
        ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'raw_materials_cantidad_por_envase_nonneg'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_cantidad_por_envase_nonneg
        CHECK (cantidad_por_envase IS NULL OR cantidad_por_envase >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'raw_materials_peso_tamano_por_unidad_nonneg'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_peso_tamano_por_unidad_nonneg
        CHECK (peso_tamano_por_unidad IS NULL OR peso_tamano_por_unidad >= 0) NOT VALID;
    END IF;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.raw_materials') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_materials_parametro_catalogo_id ON public.raw_materials (parametro_catalogo_id)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_materials_envase_unidad_presentacion ON public.raw_materials (envase, unidad_presentacion)';
  END IF;
END $$;

INSERT INTO public.stock_parametros_catalogo (
  producto,
  envase,
  cantidad,
  peso_tamano,
  unidad_medida,
  flag_litros,
  flag_mililitros,
  flag_kilos,
  flag_gramos,
  source_file
)
VALUES  ('Aceite Cañuelas 4 x 5 lts', NULL, 4, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Aceitunas verdes enteras x 8 kg', NULL, 1, 8, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Aceitunas verdes trozadas x 8 kg', NULL, 1, 8, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Aditivos Easy panes blandos x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Aditivos S 500 x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Aditivos Softer Alpaca x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Almendras granel', NULL, NULL, NULL, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Almidon de maiz  bolsa x 10 kg Glutal', 'BOLSA', 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Almidon de maiz bolsa x 20 kg Misky', 'BOLSA', 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Anana rodajas Gentleman caja 6 x 3,03 kg', 'CAJA', 6, 3.03, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Avena arrollada bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Azucar fardo 10 x 1 kg', 'FARDO', 10, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Azucar impalpable talco x 1 kg', NULL, 1, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Azucar impalpable x 5 kg', NULL, 1, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Azucar impalpable x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Baño Aguila bco reposteria x 5 kg', NULL, 1, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Baño Aguila semiamargo x 5 kg', NULL, 1, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Bicarbonato de amonio bolsa x 1 kg', 'BOLSA', 1, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Bicarbonato de sodio bolsa x 1 kg', 'BOLSA', 1, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Cacao alcalino x 1 kg', NULL, 1, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Carne caja x', 'CAJA', 1, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Cerezas almaraschino caja 6 x 1,8 kg', 'CAJA', 6, 1.8, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Chantypack x 1 lts  fardo x 12', 'FARDO', 1, 12, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Coco rallado bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Colorante caramelo caja 4 x 5 lts', 'CAJA', 4, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Crema de leche Ilolay x 5 lts', NULL, 1, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('dulce de batatas caja x 5kg', 'CAJA', 1, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Dulcerio x 1 lts fardo x 12', 'FARDO', 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Duraznos  Gentleman  caja 6 x 3 kg', 'CAJA', 6, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Esencia de coco Emeth x 1 lt', NULL, 1, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Esencia de manteca Prindal caja 4 x 5 lts', 'CAJA', 4, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Esencia de vainilla Emeth caja 4 x 5 lts', 'CAJA', 4, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Esencia de vainilla Prindal caja 4 x 5 lts', 'CAJA', 4, 5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Fondant x 10 kg caja', 'CAJA', 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Fondant x 10 kg tacho Emeth', 'TACHO', 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Frutas escurridas Orieta caja  x 10 kg', 'CAJA', 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Glucosa tachos x 6 kg Emeth', 'TACHO', 1, 6, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Gotitas chocolate bco bolsa x 500 grs', 'BOLSA', 1, 500, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Gotitas chocolate Drops caja x 7 kg', 'CAJA', 1, 7, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Granoplus Granotec x 3 kg', NULL, 1, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Grasa Gustagras x 20 kg', NULL, 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Grasa Riz refinada x 20 kg', NULL, 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Guindas Emeth tacho x 5 kg', 'TACHO', 1, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina campodonico bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina Cañuelas integral fina x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina Cañuelas integral med  x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina Federacion tipo ingles x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina Federacion x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina Molinos Crehar  x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Harina venus x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Jalea Fantasia Prindal x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Jamon crudo caja x 2,5 kg 2 piezas Lario', 'CAJA', 2, 2.5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Jamon Lario caja x 6 kg 2 unid', 'CAJA', 2, 6, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Kolaroma de frutilla x 1 lt', NULL, 1, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Kolaroma de limon x 1 lt', NULL, 1, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Kolaroma de naranja x 1 lt', NULL, 1, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Leche en polvo x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Leche Ilolay chocolatada x 1lts x 12', NULL, 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Leche Ilolay descremada x 1lts x 12', NULL, 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Leche Ilolay entera x 1lts x 12', NULL, 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Leche Las tres ninas  choc  12 x 200 ml', NULL, 12, 200, 'ml'::public.stock_unidad_medida, false, true, true, false, 'Parametros - Stock.csv'),
  ('Leche Las tres ninas  desc  x 1lts x 12', NULL, 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Leche Las tres ninas entera  x 1lts x 12', NULL, 12, 1, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv'),
  ('Levadura Duquesa x 500 grs x 20 unid.', NULL, 20, 500, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Lomo de cerdo Lario caja x 2 unid', 'CAJA', 2, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Manteca Ilolay x 25 kg', NULL, 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Manteca tonadita x 2,5 kg', NULL, 1, 2.5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Margarina en placas caja x 10 kg Margadan 2 kg', 'CAJA', 10, 2, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Margarina reposteria Pana x 20 kg', NULL, 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Margojaldre x 20 kg', NULL, 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Mayonesa Danica 4 x 2,755', NULL, 4, 2.7555, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Membrillo caja x 5 kg', 'CAJA', 1, 5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Mermelada de membrillo tacho x 10 kg', 'TACHO', 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Miel Emeth  tacho x 6 kg', 'TACHO', 1, 6, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Morrones enteros Caracas  caja 6 x 2,5 kg', 'CAJA', 6, 2.6, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Mortadela Lario 3 piezas x 4 kg c/u', 'PIEZA', 3, 4, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Mostaza Danica caja  4 x 3 kg', 'CAJA', 4, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Palmitos  caja 12 x 800 grs', 'CAJA', 12, 800, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Panceta Lario caja x 2 unid', 'CAJA', 2, NULL, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Pasas de uva x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Pasta de avellana Micky  x 4 kg', NULL, 1, 4, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Pasta de mani Micky x 4 kg', NULL, 1, 4, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Polvo para hornear tacho x 3 kg Emeth', 'TACHO', 1, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Biscochuelo chocolatecaja 6 x 3 kg', 'CAJA', 6, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Brownies caja 6  x 3 kg', 'CAJA', 6, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Budin humedo de vainilla caja 6 x 3 kg', 'CAJA', 6, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Crema pastelera caja x 4 unid. 4 kg', 'CAJA', 4, 4, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Pan de queso caja 6 x 2 kg', 'CAJA', 6, 2, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Premezclas Pan dulce y rosca caja 6 x 3 kg', 'CAJA', 6, 3, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Propianato de calcio Adama  bolsa x 20 kg', 'BOLSA', 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Pulpa de frutilla 12 x 900 grs', NULL, 12, 900, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Queso azul Ilolay cajas x  4 piezas', 'CAJA', 4, NULL, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Queso chedar pouch x 3.5 kg', NULL, NULL, 3.5, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Queso cremoso Overita caja x 4 unid', 'CAJA', 1, 4, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Queso muzzarella Ilolay caja x 4 unid', 'CAJA', 1, 4, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Queso tybo Ilolay caja x 4 unid', 'CAJA', 1, 4, 'un'::public.stock_unidad_medida, false, false, false, false, 'Parametros - Stock.csv'),
  ('Relleno y cob p. repost sabor chantilly 4 x 4,7 kg', NULL, 4, 4.7, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Relleno y cob p. repost sabor chocolate4  x 4,7 kg', NULL, 4, 4.7, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Sal celusal fardo 30 x 500 grs', 'FARDO', 30, 500, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('sal Dona Ema bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Salame Lario 3 piezas x 1  kg c/u', 'PIEZA', 3, 1, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Salsa de tomate para pizza bidon x 10 kg', NULL, 1, 10, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Salsa inglesa  caja 12 x 950 grs', 'CAJA', 12, 950, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Salvado cañuelas bolsa x 20 kg', 'BOLSA', 1, 20, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Salvado Gastaldi bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Semillas Mix bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Semolin Cañuelas  bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Semolin Gastaldi bolsa x 25 kg', 'BOLSA', 1, 25, 'kg'::public.stock_unidad_medida, false, false, true, false, 'Parametros - Stock.csv'),
  ('Tomate triturado 8 x 910 grs', NULL, 8, 910, 'g'::public.stock_unidad_medida, false, false, false, true, 'Parametros - Stock.csv'),
  ('Vinagre Frau x 4,5 lts', NULL, 1, 4.5, 'l'::public.stock_unidad_medida, true, false, false, false, 'Parametros - Stock.csv')
ON CONFLICT ON CONSTRAINT stock_parametros_catalogo_unique_param DO NOTHING;

COMMIT;
