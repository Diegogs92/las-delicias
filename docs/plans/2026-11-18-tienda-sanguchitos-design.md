# Tienda virtual: pedidos de Sanguchitos

Fecha: 2026-11-18
Estado: diseño validado, sin implementar

## Objetivo

Una sección nueva en la tienda virtual donde los clientes cargan pedidos de
Sanguchitos con el mismo formulario que usan los empleados en `/pedidos`.
Los productos actuales de la tienda no se modifican.

## Decisiones

| Tema | Decisión |
|---|---|
| Precios | Los de Sanguchitos: `variedad_precios` con `destino = 'pedidos'` |
| Cuándo entra a `/pedidos` | Solo cuando un empleado aprueba el pedido |
| Pago | Seña 50% (recomendada, preseleccionada), pago total o sin seña |
| Sin seña | Espera aprobación manual de un empleado |
| Modalidad | Solo retiro (sin envío) |
| Anticipación | Desde mañana; no se admite el mismo día |
| Turnos | Mañana 09:00, Mediodía 12:00, Tarde 18:00 |
| Cantidad | Múltiplos de 8, de 8 a 96 por variedad |

## Flujo de datos

- **Espera:** se reutilizan `tienda_virtual_pedidos` y
  `tienda_virtual_pedido_items` con un tipo nuevo `sanguchitos`. Así se heredan
  el comprobante, el aviso flotante, la impresión del ticket y la pantalla de
  confirmar/rechazar.
- **Columnas nuevas:** fecha de retiro, turno, modo de pago
  (`sena` / `total` / `sin_sena`) y monto de seña. Cada ítem guarda variedad,
  pan y cantidad.
- **Servidor:** el cliente envía variedad, pan, cantidad, fecha, turno y modo de
  pago. El API recalcula precios desde `variedad_precios` y la seña, y valida
  múltiplos de 8, rango 8-96, turno y fecha mínima.
- **Confirmación:** en `orders/confirm`, si el tipo es `sanguchitos` no se
  descuenta stock de la tienda. Se crea el pedido en `pedidos` + `sandwiches`
  como "Pendiente de cocina", con la seña cargada. El cliente se busca por
  teléfono en `clientes` y, si no existe, se crea. Si falla el insert de
  `sandwiches`, se revierte el de `pedidos` (igual que `PedidoForm`).

## Pantallas

**Cliente:** ruta nueva `/tienda-virtual/sanguchitos`, enlazada desde la tienda.
Líneas de variedad/pan/cantidad con subtotal, fecha (desde mañana), turno,
nombre y teléfono, modo de pago con monto a transferir y saldo al retirar, y
comprobante (obligatorio con seña o pago total, oculto en "Sin seña"). Al
enviar: crea el pedido, sube el comprobante y abre el resumen por WhatsApp.

**Empleado:** sin pantalla nueva. En `/tienda-virtual-config` los pedidos
llevan la etiqueta "Sanguchitos" y muestran retiro, turno y modo de pago. El
botón "Confirmar" pasa a "Aprobar" cuando es sin seña.

## Errores

- Precio desactualizado: el servidor usa el actual y devuelve el total real.
- Variedad inactiva o dato inválido: 400 con mensaje claro, no se guarda nada.
- Doble toque: se reutiliza la protección contra duplicados existente.
- Falla al confirmar: se revierte, el pedido web sigue en espera y el empleado
  ve el error. Al rechazar no hay nada que deshacer.

## Pruebas (TDD estricto)

Reglas en funciones puras en `lib/`, con su `.test.ts` al lado. Tests primero
para: total y seña, validación de líneas, fecha mínima y turnos, y conversión
de pedido web a filas de `pedidos` + `sandwiches`. API y pantallas son capas
finas sobre esas funciones.

## Pendiente de verificar al implementar

- Los hooks `usePrecioVariedades` y `useVariedadesCatalogo` no filtran por
  `destino`; hay que agregar ese filtro.
- Confirmar si `pedidos` necesita algún dato de sucursal para los pedidos web.
