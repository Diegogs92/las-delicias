-- Tabla de promociones para la tienda virtual
CREATE TABLE IF NOT EXISTS tienda_virtual_promos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre text NOT NULL,
  descripcion text,
  precio numeric(10, 2) NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  orden integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tienda_virtual_promos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read tienda_virtual_promos"
  ON tienda_virtual_promos FOR SELECT USING (true);

CREATE POLICY "Service role full access tienda_virtual_promos"
  ON tienda_virtual_promos FOR ALL USING (true) WITH CHECK (true);
