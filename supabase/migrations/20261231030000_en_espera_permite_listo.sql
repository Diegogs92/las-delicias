-- Permitir que un pedido en lista de espera pase a "Listo para entregar".
--
-- El constraint de 20250106_separate_payment_order_states.sql solo aceptaba
-- en_espera = true con estado 'Pendiente de cocina' o 'En preparación'. Al
-- marcar "Listo" en cocina un pedido con el cliente esperando, el UPDATE se
-- rechazaba ("No se puede actualizar el pedido"). Un pedido listo con el
-- cliente en espera es justamente el que hay que entregar.
--
-- Idempotente: se puede correr más de una vez.

ALTER TABLE public.pedidos DROP CONSTRAINT IF EXISTS pedidos_en_espera_check;

ALTER TABLE public.pedidos ADD CONSTRAINT pedidos_en_espera_check
  CHECK (
    en_espera IS NULL OR
    en_espera = false OR
    (
      en_espera = true
      AND estado_pago = 'Pagado totalmente'
      AND estado_pedido IN ('Pendiente de cocina', 'En preparación', 'Listo para entregar')
    )
  );

COMMENT ON COLUMN public.pedidos.en_espera IS
  'Solo true si estado_pago = Pagado totalmente y estado_pedido IN (Pendiente de cocina, En preparación, Listo para entregar)';
