-- Migration: Separar estados de pago y pedido - VERSIÓN FINAL
-- Fecha: 2025-01-06

-- 1. Eliminar constraint antiguo primero
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_estado_check;

-- 2. Agregar nuevo campo estado_pago
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS estado_pago TEXT;

-- 3. Migrar datos existentes: calcular estado_pago basado en saldo_restante_pagado
UPDATE pedidos
SET estado_pago = CASE
  WHEN saldo_restante_pagado = true THEN 'Pagado totalmente'
  ELSE 'Señado'
END
WHERE estado_pago IS NULL;

-- 4. Hacer el campo estado_pago NOT NULL
ALTER TABLE pedidos ALTER COLUMN estado_pago SET NOT NULL;

-- 5. Agregar constraint para valores válidos de estado_pago
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_estado_pago_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_estado_pago_check
  CHECK (estado_pago IN ('Señado', 'Pagado totalmente'));

-- 6. Renombrar columna estado a estado_pedido (solo si no existe ya)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'pedidos' AND column_name = 'estado'
  ) THEN
    ALTER TABLE pedidos RENAME COLUMN estado TO estado_pedido;
  END IF;
END $$;

-- 7. Actualizar valores del estado_pedido según la lógica:
--    'Señado' -> 'Pendiente de cocina'
UPDATE pedidos
SET estado_pedido = 'Pendiente de cocina'
WHERE estado_pedido = 'Señado';

-- 8. Actualizar constraint de estado_pedido para nuevos valores
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_estado_pedido_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_estado_pedido_check
  CHECK (estado_pedido IN ('Pendiente de cocina', 'En preparación', 'Listo para entregar', 'Entregado'));

-- 9. Eliminar constraint antiguo de en_espera si existe
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_en_espera_check;

-- 10. Validar que en_espera solo pueda ser true si:
--    - estado_pago = 'Pagado totalmente' Y
--    - estado_pedido IN ('Pendiente de cocina', 'En preparación')
ALTER TABLE pedidos ADD CONSTRAINT pedidos_en_espera_check
  CHECK (
    en_espera IS NULL OR
    en_espera = false OR
    (en_espera = true AND estado_pago = 'Pagado totalmente' AND estado_pedido IN ('Pendiente de cocina', 'En preparación'))
  );

-- 11. Corregir registros que no cumplan con la validación de en_espera
UPDATE pedidos
SET en_espera = false
WHERE en_espera = true
  AND (estado_pago != 'Pagado totalmente' OR estado_pedido NOT IN ('Pendiente de cocina', 'En preparación'));

-- 12. Agregar índices para mejorar performance en consultas
CREATE INDEX IF NOT EXISTS idx_pedidos_estado_pago ON pedidos(estado_pago);
CREATE INDEX IF NOT EXISTS idx_pedidos_estado_pedido ON pedidos(estado_pedido);
CREATE INDEX IF NOT EXISTS idx_pedidos_en_espera ON pedidos(en_espera) WHERE en_espera = true;

-- 13. Comentarios para documentación
COMMENT ON COLUMN pedidos.estado_pago IS 'Estado del pago: Señado o Pagado totalmente';
COMMENT ON COLUMN pedidos.estado_pedido IS 'Estado del pedido: Pendiente de cocina, En preparación, Listo para entregar, Entregado';
COMMENT ON COLUMN pedidos.en_espera IS 'Solo true si estado_pago = Pagado totalmente y estado_pedido IN (Pendiente de cocina, En preparación)';
