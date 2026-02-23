BEGIN;

-- -----------------------------------------------------------------
-- Tables: raw_materials, stock_movements, raw_material_categories,
--         raw_material_suppliers, raw_material_purchase_orders,
--         raw_material_purchase_order_items
-- Goal: safe optimization (no deletes, no historical data breakage)
-- Note: each block runs only if the target table exists.
-- -----------------------------------------------------------------

-- =========================
-- raw_materials
-- =========================
DO $$
BEGIN
  IF to_regclass('public.raw_materials') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_materials_name_not_blank'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_name_not_blank
        CHECK (length(btrim(name)) > 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_materials_quantity_nonneg'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_quantity_nonneg
        CHECK (quantity >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_materials_min_stock_nonneg'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_min_stock_nonneg
        CHECK (min_stock >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_materials_cost_nonneg'
        AND conrelid = 'public.raw_materials'::regclass
    ) THEN
      ALTER TABLE public.raw_materials
        ADD CONSTRAINT raw_materials_cost_nonneg
        CHECK (cost >= 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_materials_name ON public.raw_materials (name)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_materials_category_name ON public.raw_materials (category, name)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_materials_updated_at ON public.raw_materials (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- stock_movements
-- =========================
DO $$
BEGIN
  IF to_regclass('public.stock_movements') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'stock_movements_quantity_positive'
        AND conrelid = 'public.stock_movements'::regclass
    ) THEN
      ALTER TABLE public.stock_movements
        ADD CONSTRAINT stock_movements_quantity_positive
        CHECK (quantity > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_stock_movements_material_created ON public.stock_movements (material_id, created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_stock_movements_type_created ON public.stock_movements (type, created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON public.stock_movements (created_at DESC)';
  END IF;
END $$;

-- =========================
-- raw_material_categories
-- =========================
DO $$
BEGIN
  IF to_regclass('public.raw_material_categories') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_material_categories_name_not_blank'
        AND conrelid = 'public.raw_material_categories'::regclass
    ) THEN
      ALTER TABLE public.raw_material_categories
        ADD CONSTRAINT raw_material_categories_name_not_blank
        CHECK (length(btrim(name)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_categories_created_at ON public.raw_material_categories (created_at DESC)';
  END IF;
END $$;

-- =========================
-- raw_material_suppliers
-- =========================
DO $$
BEGIN
  IF to_regclass('public.raw_material_suppliers') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_material_suppliers_name_not_blank'
        AND conrelid = 'public.raw_material_suppliers'::regclass
    ) THEN
      ALTER TABLE public.raw_material_suppliers
        ADD CONSTRAINT raw_material_suppliers_name_not_blank
        CHECK (length(btrim(name)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_suppliers_name ON public.raw_material_suppliers (name)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_suppliers_active_name ON public.raw_material_suppliers (active, name)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_suppliers_updated_at ON public.raw_material_suppliers (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- raw_material_purchase_orders
-- =========================
DO $$
BEGIN
  IF to_regclass('public.raw_material_purchase_orders') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_purchase_orders_created_at ON public.raw_material_purchase_orders (created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_purchase_orders_updated_at ON public.raw_material_purchase_orders (updated_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_purchase_orders_status_expected ON public.raw_material_purchase_orders (status, expected_date)';
  END IF;
END $$;

-- =========================
-- raw_material_purchase_order_items
-- =========================
DO $$
BEGIN
  IF to_regclass('public.raw_material_purchase_order_items') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'raw_material_poi_received_le_quantity'
        AND conrelid = 'public.raw_material_purchase_order_items'::regclass
    ) THEN
      ALTER TABLE public.raw_material_purchase_order_items
        ADD CONSTRAINT raw_material_poi_received_le_quantity
        CHECK (received_quantity <= quantity) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_poi_order_material ON public.raw_material_purchase_order_items (purchase_order_id, material_id)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_raw_material_poi_created_at ON public.raw_material_purchase_order_items (created_at DESC)';
  END IF;
END $$;

COMMIT;
