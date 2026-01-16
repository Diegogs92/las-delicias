-- Agregar campo horario a pedidos para soportar múltiples entregas por día
-- Esto permite distinguir entre entregas "mañana", "tarde", "noche"

ALTER TABLE reventa_pedidos_dia
ADD COLUMN IF NOT EXISTS horario TEXT DEFAULT 'unico' CHECK (horario IN ('unico', 'manana', 'tarde', 'noche'));

COMMENT ON COLUMN reventa_pedidos_dia.horario IS 'Horario de entrega: unico (por defecto), manana, tarde, noche';

-- Crear índice para búsquedas por cliente, fecha y horario
CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_cliente_fecha_horario
ON reventa_pedidos_dia(cliente_id, fecha_entrega, horario);
