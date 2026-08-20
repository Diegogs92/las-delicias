# Interface System

## Dirección
- Estilo operativo sobrio, consistente con módulos administrativos.
- Jerarquía clara con foco en legibilidad y densidad controlada.
- Profundidad por **bordes y superficie**, nunca por sombras: `border-zinc-200/80` en claro,
  `dark-border` en oscuro. Las sombras marcadas quedan para overlays, no para tarjetas.
- El naranja de marca (`brand`, `#c77a1f`) es el ÚNICO color fuerte y siempre significa algo:
  el dato principal del bloque, el estado activo de un control, la fila que más pesa.
  Ámbar = revisar, rosa = anulado/error, esmeralda = plata que entró.

## Móvil Edge-to-Edge
- Usar `viewport-fit=cover` para extender la app al área de barra de estado.
- Definir `theme-color` por esquema claro/oscuro para continuidad visual del sistema.
- Mantener fondo base en `html` y `body` (`bg-app-canvas` / dark equivalente).
- Usar `min-height: 100dvh` en `body` para cubrir viewport dinámico móvil.

## Color y Superficie
- Claro: fondo base `#f8fafc`.
- Oscuro: fondo base `#0f172a`.
- Evitar cortes visuales en top-area; el fondo de raíz siempre debe coincidir con el canvas de app.
- Separadores internos de una tarjeta: `border-zinc-100` / `dark:border-white/5`. Más suaves que
  el borde exterior — si el separador pesa igual que el marco, la tarjeta se fragmenta.

## Layout de pantallas de reporte
Cada fila de la grilla responde UNA pregunta, y los bloques que responden la misma pregunta van
juntos y con la misma pieza visual. Orden de referencia (ver `app/despacho`):

1. **Cuánto** — fila de KPIs (`DashboardKpi`), 4 columnas en xl.
2. **Advertencias que califican todo el período** — banda ámbar, arriba, no adentro del bloque
   que la origina.
3. **Cuándo** — gráficos de tiempo en la misma fila. El de mayor alcance manda: `lg:grid-cols-3`
   con `lg:col-span-2` para el principal.
4. **Cómo se compone** — listas de participación, `lg:grid-cols-2`, misma pieza en las dos.
5. **Control / auditoría** — cierra la pantalla, ancho completo.
6. **El detalle fila por fila** — tabla paginada, último.

Las acciones que no participan de esa lectura (importadores, cargas) van **plegadas detrás de un
botón en el header**. Un dropzone permanente arriba compite con los números.

## Componentes

### `Panel` (app/despacho/components/ui.tsx)
Tarjeta con header propio: título a la izquierda, dato de contexto a la derecha.
`flex h-full flex-col` + `flex-1` en el cuerpo, para que dos paneles en la misma fila queden a la
misma altura sin hacks.

### `ListaProporcion`
Lista de "cuánto pesa esto sobre el total". La barra va **detrás del texto** (`absolute inset-y-0`
con tinte `bg-brand/10`, `bg-brand/20` en la primera fila), no debajo: apilada, cada ítem come tres
renglones y una lista de ocho empuja el resto de la pantalla fuera de vista.
- `porcentaje` = el peso real que se imprime.
- `escala` (opcional) = largo de la barra. Se separa porque cuando la mayor participa con el 30%,
  escalar contra el total deja todas las barras cortas y no se puede comparar nada.

### Gráficos (recharts)
- Grilla **solo horizontal**, `strokeOpacity 0.12`. Ejes sin línea ni tick (`axisLine={false}`,
  `tickLine={false}`), ticks a `rgb(161 161 170)` en 11px.
- Tooltip propio siempre: el de recharts trae fondo blanco duro y no conoce el modo oscuro.
- Resaltar el dato accionable y apagar el resto (`fillOpacity 0.35`) en vez de pintar N barras
  iguales que hay que comparar a ojo.

### Tablas
- Header: `text-[11px] uppercase tracking-wider text-zinc-400`, sin fondo pesado.
- Números siempre `tabular-nums`; identificadores en `font-mono text-xs`.
- Durante un refetch, **atenuar las filas viejas** (`opacity-40`) en vez de vaciar el tbody:
  vaciar hace saltar el scroll y parece que se rompió algo. Skeleton solo en la primera carga.
- `thead sticky` adentro de un `overflow-x-auto` es no-op: el scroll container es ese div y no
  scrollea vertical. No usarlo ahí.

## Espaciado
- Base 4px. Entre bloques de una pantalla: `space-y-4` / `gap-4`. Dentro de una tarjeta: `p-4`.
- Radios: `rounded-lg` para controles y filas, `rounded-xl` para tarjetas y bandas de aviso,
  `rounded-full` para botones del header y chips.
- Controles de header e inputs: alto fijo `h-9`.

## Motion (utilidades en `app/globals.css`)
Tokens: `--motion-duration-fast|base|slow`, `--motion-ease-standard|emphasis`.
El bloque global de `prefers-reduced-motion` apaga todo, así que no hace falta repetirlo.

| Clase | Para qué |
|---|---|
| `.reveal-up` | Entrada de un bloque. Demora vía `--reveal-delay`. |
| `.stagger > *` | Cascada de bloques hermanos (50ms, tope en el 5.º). |
| `.stagger-filas > *` | Cascada de filas de lista o tabla (35ms, 4px de recorrido, tope en la 8.ª). |
| `.reveal-rows` | Despliegue de alto animando `grid-template-rows: 0fr → 1fr`. Único que funciona adentro de un `<tr>`. |
| `.barra-proporcion` | Barra que crece desde cero con `scaleX` (no `width`: el compositor la resuelve sin recalcular layout). |

Reglas:
- Las demoras van en el **CSS por `nth-child`**, no como números mágicos en el JSX. Escalonar a
  mano obliga a recalcular todo cada vez que se agrega o saca un bloque.
- Toda cascada tiene **tope**: pasada la 7.ª/8.ª fila entran todas juntas. Escalonar veinte filas
  deja al usuario esperando a que la lista termine de dibujarse.
- `animation-fill-mode: backwards`, no `both`: al terminar, el elemento vuelve a su estilo propio
  y un cambio posterior de datos se aplica sin quedar pisado por el fill.
- Solo se animan `opacity` y `transform`. Nada de spring ni bounce: esto es una herramienta de
  trabajo, no una landing.
- El presupuesto total de entrada de una pantalla es ~500ms desde el primer bloque hasta el último.

## Tailwind
El proyecto está en **Tailwind v4** (config legacy vía `@config`). Usar la forma canónica de
opacidad — `bg-white/4`, no `bg-white/[0.04]`.

## Regla de implementación
- Todo cambio de layout móvil debe preservar continuidad del fondo desde status bar hasta contenido.
