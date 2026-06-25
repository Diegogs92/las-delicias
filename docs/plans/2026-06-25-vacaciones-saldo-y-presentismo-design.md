# Vacaciones: fuente única, saldo de días y presentismo

Fecha: 2026-06-25
Estado: Diseño validado, pendiente de implementación

## Contexto y problema

Existían **dos almacenes de vacaciones desconectados**:

- `empleados_vacaciones` (sistema QR/asistencias): rangos `inicio/fin`. Lo lee el panel de fichajes para mostrar "Vacaciones" y no marcar ausente. Se carga desde `app/empleados/[id]/page.tsx`.
- `empleados_planilla_dias` con `tipo='vacaciones'` (una fila por día): lo usa la ficha del empleado (`EmployeeProfilePanel`) para registrar y liquidar vacaciones.

Consecuencia: cargar vacaciones desde la ficha NO se reflejaba en el panel → el empleado podía figurar "Ausente" estando de vacaciones. Además, no existe ningún campo de "días disponibles" por empleado.

## Decisiones (validadas con el usuario)

1. **Fuente de verdad única**: `empleados_vacaciones`.
2. **Cupo de días**: saldo corrido configurable por empleado (columna nueva). No anual.
3. **Días tomados**: días **corridos** (calendario, inclusive fines de semana) = `fecha_fin − fecha_inicio + 1` por rango.
4. **Presentismo**: binario. Si el empleado tuvo **cualquier** día de vacaciones en el período → presentismo = NO.
5. **Migración de datos**: Opción A — migrar el historial de `planilla_dias` (tipo='vacaciones') a rangos en `empleados_vacaciones`. Las filas viejas NO se borran en esta migración (respaldo); se limpian en una posterior tras validar.

## Modelo de datos

- Nueva columna: `empleados.vacaciones_dias_disponibles INT NOT NULL DEFAULT 0`.
- `empleados_vacaciones`: sin cambios de esquema (ya tiene `empleado_id`, `fecha_inicio`, `fecha_fin`, `observaciones`).
- **Tomados** (global, todo el historial) = Σ `(fecha_fin − fecha_inicio + 1)`.
- **Restantes** = `vacaciones_dias_disponibles − tomados`.

### Migración (gaps-and-islands)

Script SQL que agrupa días consecutivos de `empleados_planilla_dias` (tipo='vacaciones') por empleado en rangos `[fecha_inicio, fecha_fin]` y los inserta en `empleados_vacaciones`, evitando duplicar rangos ya existentes. No borra las filas originales.

## Cambios por componente

### EmployeeProfilePanel (ficha)
- `handleRegistrarVacaciones`: inserta un **rango** en `empleados_vacaciones` (hoy inserta filas en `planilla_dias`).
- Lectura del historial de vacaciones: desde `empleados_vacaciones` (hoy `planilla_dias`).
- Liquidación: la lista de "vacaciones a liquidar" sale de los rangos de `empleados_vacaciones`. El registro de liquidación sigue en `empleados_vales` con el match `desde=/hasta=` intacto.
- **Tarjeta KPI Vacaciones** rehecha: muestra **Restantes** (grande) y debajo `N disponibles · M tomados`. Tomados/restantes son **globales** (no afectados por el filtro de período de la ficha).
- **Config del cupo**: ícono lápiz (solo admin) en la misma tarjeta, actualiza `vacaciones_dias_disponibles`.

### EmpleadosDashboard
- **Reporte PDF** (`handlePrintReporteGeneral`): `hasPresentismo = faltasSinCert < 1 && llegadasTarde < 3 && diasVacacionesEnPeriodo === 0`.
- **KPI Presentismo** (`fetchStats`): agrega consulta a `empleados_vacaciones` solapando el período; si hay días → ese empleado pierde presentismo.

### Sin cambios
- `app/empleados/[id]/page.tsx`: ya escribe en `empleados_vacaciones`.
- `app/asistencias/page.tsx`: ya lee `empleados_vacaciones` y pinta estado "Vacaciones". Se arregla solo al unificar el store.

## Regla de presentismo (consolidada)

Pierde presentismo del período quien tenga: ≥1 ausencia injustificada (`empleados_ausencias.justificacion='sin_certificado'`), **o** ≥3 llegadas tarde (`empleados_fichajes.estado='tarde'`), **o** ≥1 día de vacaciones (`empleados_vacaciones`) en el período. Con certificado y ART no afectan.

## Fuera de alcance (YAGNI)
- Cupo anual con reinicio / arrastre de saldo.
- Presentismo proporcional a días trabajados.
- Borrado de las filas viejas de `planilla_dias` (migración posterior).
