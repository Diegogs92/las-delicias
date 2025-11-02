-- Agregar columnas de tracking de empleados a tabla pedidos
-- empleado_toma_pedido_id: empleado que registró el pedido
-- empleado_entrega_pedido_id: empleado que entregó el pedido

ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS empleado_toma_pedido_id UUID REFERENCES empleados(id);
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS empleado_entrega_pedido_id UUID REFERENCES empleados(id);

-- Comentarios para las columnas
COMMENT ON COLUMN pedidos.empleado_toma_pedido_id IS 'ID del empleado que registró/tomó el pedido';
COMMENT ON COLUMN pedidos.empleado_entrega_pedido_id IS 'ID del empleado que entregó el pedido';

-- Si existe la columna antigua empleado_id, podemos migrar los datos
-- (ejecutar solo si tienes datos previos que quieras preservar)
-- UPDATE pedidos SET empleado_toma_pedido_id = empleado_id WHERE empleado_id IS NOT NULL;
