-- Agregar columna en_espera a tabla pedidos
-- Esta columna permite marcar pedidos que están listos pero el cliente está esperando

ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS en_espera BOOLEAN DEFAULT FALSE;

-- Comentario para la columna
COMMENT ON COLUMN pedidos.en_espera IS 'Indica si el cliente está en lista de espera porque llegó antes de que su pedido estuviera listo';
