# Checklist Pre-Apertura Reventa (10/03/2026)

## 1) Control de base de saldos iniciales
- [ ] Ejecutar `exports/reventa_saldos_iniciales_verificacion_completa_2026-03-09.sql`.
- [ ] Confirmar en resumen:
  - [ ] `OK = 82`
  - [ ] `FALTA_INICIAL = 0`
  - [ ] `DUPLICADO_INICIAL = 0`
  - [ ] `MONTO_DISTINTO = 0`
- [ ] Confirmar que la consulta de “clientes con problema” devuelve 0 filas.

## 2) Pruebas funcionales mínimas (UI)
- [ ] Caso `Al día`:
  - [ ] Cliente con saldo inicial 0.
  - [ ] Pedido + pago exacto.
  - [ ] Badge queda `Al día`.
- [ ] Caso `Deuda`:
  - [ ] Cliente con saldo inicial negativo.
  - [ ] Pedido + pago menor al esperado.
  - [ ] Badge refleja deuda correcta.
- [ ] Caso `A favor`:
  - [ ] Cliente con saldo inicial positivo o pago de más.
  - [ ] Badge refleja `A favor` correcto.
- [ ] Refrescar pantalla y validar que el badge conserva el mismo valor.

## 3) Validación de cálculo para próximos movimientos
- [ ] Tomar 3 clientes (uno por estado) y anotar:
  - [ ] Saldo inicial.
  - [ ] Total pedido.
  - [ ] Pago registrado.
  - [ ] Saldo final esperado manualmente.
- [ ] Comparar contra saldo final mostrado en sistema (debe coincidir 1:1).

## 4) Operación segura
- [ ] Confirmar que no se están cargando más ajustes manuales de corte.
- [ ] Confirmar que el equipo sabe que desde hoy la base es el corte inicial cargado.
- [ ] Tener a mano scripts de contingencia:
  - [ ] `exports/reventa_saldos_iniciales_rollback_2026-03-09.sql`
  - [ ] `exports/reventa_saldos_iniciales_fix_marta_martin_2026-03-09.sql`

## 5) Criterio de salida (Go/No-Go)
- [ ] `GO` si todos los checks anteriores están completos.
- [ ] `NO-GO` si aparece cualquier `FALTA_INICIAL`, `MONTO_DISTINTO` o diferencia en prueba funcional.
