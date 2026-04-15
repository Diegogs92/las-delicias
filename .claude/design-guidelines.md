# Lineamientos de diseño — Las Delicias

Basado en las secciones de **Fanzolato** (`app/fanzolato/page.tsx`) y **Stock** (`app/stock/`).

---

## Contenedores y modales

- Modal externo: `flex max-h-[90dvh] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900`
- Click fuera para cerrar: `bg-black/60 backdrop-blur-sm` en el overlay
- Header con color semántico: `bg-emerald-50 dark:bg-emerald-900/20` (ingreso) / `bg-rose-50 dark:bg-rose-900/20` (egreso)
- Cards internas: `rounded-2xl border-2 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50`
- Separadores: `border-b border-slate-200 dark:border-slate-700`

## Header de modal (estilo fanzolato)

```
<div className="flex items-center justify-between px-6 py-5 bg-emerald-50 dark:bg-emerald-900/20">
  <ArrowUpCircle className="h-8 w-8 text-emerald-700 dark:text-emerald-300" />
  <h3 className="text-2xl font-black text-emerald-800 dark:text-emerald-200">INGRESO</h3>
  <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Paso 1 de 4 — Tipo</p>
</div>
```

## Tipografía

- Título principal del modal: `text-2xl font-black` (NO font-bold — usar font-black)
- Label de sección: `text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500`
- Texto de botón de opción: `text-base font-bold`
- Monto/número destacado: `text-2xl font-black`
- Subtítulo de item: `text-sm font-semibold text-slate-500`

## Botones de opción (selector de tipo)

```
w-full rounded-2xl border-2 px-5 py-4 text-left text-base font-bold transition active:scale-[0.98]
```
- Sin seleccionar: `border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:bg-slate-800`
- Seleccionado ingreso: `border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200`
- Seleccionado egreso: `border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200`

## Inputs

- Input estándar: `h-14 w-full rounded-2xl border-2 border-slate-200 bg-white py-2 px-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100`
- Input de número (cantidad): `h-14 flex-1 rounded-2xl border-2 border-slate-200 bg-white text-center text-2xl font-black text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100`
- Botón ±: `flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 text-2xl font-black text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200`

## Barra de progreso (wizard)

```
<div className="flex gap-1.5 px-6 py-3">
  {steps.map((_, i) => (
    <div className={`h-1.5 flex-1 rounded-full transition-all ${i < step ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
  ))}
</div>
```

## Botones de acción pequeños (confirmar/rechazar)

- Confirmar (emerald): `flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50`
- Rechazar (rose): `flex items-center gap-1.5 rounded-xl border-2 border-rose-200 bg-white px-3 py-2 text-sm font-bold text-rose-600 transition hover:border-rose-400 hover:bg-rose-50 active:scale-[0.98] dark:border-rose-700/50 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-900/20`
- Cerrar (X): `rounded-full p-3 text-slate-500 hover:bg-black/10 dark:text-slate-400`

## Colores semánticos

| Concepto | Fondo light | Fondo dark | Texto light | Texto dark |
|---|---|---|---|---|
| Ingreso / positivo | `bg-emerald-50` | `dark:bg-emerald-900/20` | `text-emerald-800` | `dark:text-emerald-200` |
| Egreso / negativo | `bg-rose-50` | `dark:bg-rose-900/20` | `text-rose-800` | `dark:text-rose-200` |
| Delivery (envío) | `bg-blue-50` | `dark:bg-blue-900/20` | `text-blue-700` | `dark:text-blue-300` |
| Retiro | `bg-slate-100` | `dark:bg-slate-700/60` | `text-slate-600` | `dark:text-slate-300` |
| Advertencia/nota | `bg-amber-50` | `dark:bg-amber-900/20` | `text-amber-800` | `dark:text-amber-300` |
| Neutral card | `bg-slate-50` | `dark:bg-slate-800/50` | `text-slate-700` | `dark:text-slate-200` |

## Bordes semánticos

- Ingreso seleccionado: `border-emerald-300` / `border-emerald-500`
- Egreso seleccionado: `border-rose-300` / `border-rose-500`
- Delivery: `border-blue-100 dark:border-blue-800/40`
- Neutral: `border-slate-200 dark:border-slate-700`

## Iconografía

- Librería: `lucide-react`
- Tamaños: `h-8 w-8` (heading), `size={18}` (botón standalone), `size={15}` (inline en botón), `size={13}` (badge)

## Cantidad de productos (lista en modal)

Cada item se muestra como: chip de cantidad + nombre en la misma línea
```
<div className="flex items-baseline gap-2 text-sm text-slate-700 dark:text-slate-300">
  <span className="min-w-[1.5rem] rounded bg-slate-100 px-1.5 py-0.5 text-center text-xs font-black text-slate-600 dark:bg-slate-700 dark:text-slate-300">
    {cantidad}
  </span>
  <span className="font-semibold">{nombre}</span>
</div>
```
