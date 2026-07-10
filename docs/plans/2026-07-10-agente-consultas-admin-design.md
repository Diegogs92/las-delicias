# Agente de consultas rápidas para admins

Fecha: 2026-07-10

## Objetivo

Chat flotante, visible solo para usuarios `admin`/`developer`, que responde consultas
rápidas del negocio en lenguaje natural ("¿cuánto se vendió esta semana?").
Requisito duro: costo cero → Gemini free tier.

## Arquitectura

- El LLM (Gemini `gemini-flash-latest`, API REST vía `fetch`, sin SDK) **nunca genera SQL
  ni toca datos**: solo hace function calling sobre un catálogo de consultas predefinidas.
- Las funciones reutilizan las libs de contabilidad (`buildSanguchitosResumen`,
  `buildReventaResumen`), garantizando que los números coinciden con la sección Contabilidad.
- Gemini recibe la fecha actual en el system prompt para resolver "esta semana", "ayer", etc.

### Flujo

1. Admin escribe en la burbuja → `POST /api/agente` con `{ pregunta, historial }`.
2. La ruta valida rol admin y llama a Gemini con el catálogo de funciones.
3. Gemini responde con la función y parámetros (solo fechas `from`/`to`).
4. La ruta valida nombre/parámetros, ejecuta la lib correspondiente y devuelve el
   resultado a Gemini, que redacta la respuesta final (máx. 2-3 rondas).

## Archivos

| Archivo | Rol |
|---|---|
| `app/api/agente/route.ts` | Orquestación, validación de rol, loop con Gemini |
| `lib/agente/gemini.ts` | Cliente REST mínimo de Gemini |
| `lib/agente/funciones.ts` | Catálogo: schema para el LLM + ejecutor por función |
| `components/agente/AgenteChat.tsx` | Burbuja flotante + chat + chips de consultas rápidas |

## Funciones v1 (solo ventas)

- `ventas_sanguchitos(from, to)` — total, cantidad de pedidos, desglose por medio de pago.
- `ventas_reventa(from, to)` — total mayorista.
- `ventas_totales(from, to)` — suma de ambas.

## Errores y degradación

- Gemini caído / cuota agotada → aviso en el chat; los chips de consultas rápidas
  siguen funcionando sin LLM (llaman a las mismas funciones).
- Pregunta fuera de alcance → Gemini responde qué sí puede (instruido por system prompt).
- Función o parámetros inválidos → la API rechaza antes de ejecutar y pide reformular.
- No admin → 403; la burbuja ni se renderiza.
- Timeout ~15s por consulta.

## Fuera de alcance v1

Persistencia de conversaciones, gastos/ganancia neta, empleados, stock, streaming.

## Env

`GEMINI_API_KEY` (gratis en Google AI Studio), solo server-side.
