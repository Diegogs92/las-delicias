-- Tabla de operaciones para la sucursal Fanzolato (Yerba Buena)
CREATE TABLE IF NOT EXISTS fanzolato_operaciones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Clasificación de la operación
  tipo        TEXT NOT NULL CHECK (tipo IN ('ingreso', 'egreso')),

  -- Para ingresos: 'venta' | 'sobrante_caja'
  -- Para egresos: 'compra_insumos' | 'pago_proveedor' | 'devolucion'
  subtipo     TEXT NOT NULL,

  -- Medio de pago / tipo de egreso según corresponda
  medio       TEXT NOT NULL,

  turno       TEXT NOT NULL CHECK (turno IN ('Mañana', 'Tarde')),

  usuario     TEXT NOT NULL CHECK (usuario IN ('Eliana', 'Nayla', 'Silvana')),

  -- Producto opcional (FK a reventa_productos_salon, puede ser NULL en egresos sin producto)
  producto_id UUID REFERENCES reventa_productos_salon(id) ON DELETE SET NULL,
  producto_nombre TEXT,   -- desnormalizado para historial

  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  importe     NUMERIC(12, 2) NOT NULL CHECK (importe > 0),

  notas       TEXT
);

-- Índices para consultas frecuentes
CREATE INDEX IF NOT EXISTS fanzolato_operaciones_created_at_idx ON fanzolato_operaciones (created_at DESC);
CREATE INDEX IF NOT EXISTS fanzolato_operaciones_tipo_idx        ON fanzolato_operaciones (tipo);
CREATE INDEX IF NOT EXISTS fanzolato_operaciones_turno_idx       ON fanzolato_operaciones (turno);
CREATE INDEX IF NOT EXISTS fanzolato_operaciones_usuario_idx     ON fanzolato_operaciones (usuario);
