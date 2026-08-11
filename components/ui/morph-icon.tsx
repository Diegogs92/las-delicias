'use client';

import * as React from 'react';
import { MorphIcon as BaseMorphIcon, type MorphIconProps } from 'morphicons/react';

import { cn } from '@/lib/utils';

/**
 * Punto de entrada ÚNICO para iconos que cambian de estado.
 *
 * REGLA 1 — sólo para ESTADO.
 * Si un icono representa un estado que cambia (abierto/cerrado,
 * editando/leyendo, con filtro/sin filtro) se usa `MorphIcon` y se le pasan los
 * datos del icono desde `lucide` (NO los componentes de `lucide-react`). Si el
 * icono es decorativo o estático, se usa `lucide-react` como siempre.
 * El hover NO es un estado: es dónde está el puntero. No se morfea al hover.
 *
 * REGLA 2 — los dos iconos deben ser CONGRUENTES.
 * Antes de elegir un par, contá sus subpaths. Si no coinciden, morphicons
 * duplica el trazo sobrante y las copias se separan en vuelo (está en su
 * README). A 16px eso no se lee como una transformación: se lee como que al
 * icono le vuelan pedazos.
 *
 *   node -e "const l=require('lucide');const n=l.Pencil;let s=0;
 *     for(const [t,a] of n) s += t==='path' ? (String(a.d).match(/[Mm]/g)||[]).length : 1;
 *     console.log(s)"
 *
 * Pares verificados: ChevronDown↔ChevronRight (1↔1), Pencil↔X (2↔2).
 * Pares DESCARTADOS por incongruentes: Pencil→PencilLine (2→3),
 * Trash2→Trash (5→3).
 *
 * No se le pone `size` a propósito: los botones de shadcn dimensionan sus SVG
 * con `[&_svg:not([class*='size-'])]:size-4`, así que el icono hereda el tamaño
 * correcto del botón que lo contiene.
 */
export type { MorphHandle } from 'morphicons/react';

export function MorphIcon({ className, spring = 'snappy', ...props }: MorphIconProps) {
  return (
    <BaseMorphIcon
      spring={spring}
      strokeWidth={1.5}
      absoluteStrokeWidth
      className={cn('shrink-0', className)}
      {...props}
    />
  );
}
