'use client';

import * as React from 'react';
import type { IconInput } from 'morphicons/react';

import { Button } from '@/components/ui/button';
import { MorphIcon } from '@/components/ui/morph-icon';

type ActionIconButtonProps = Omit<React.ComponentProps<typeof Button>, 'children'> & {
  /**
   * Icono de la acción. Si cambia por un cambio de ESTADO (editar ↔ cancelar),
   * el morph se dispara solo. Ver la regla de congruencia en `morph-icon.tsx`.
   */
  icon: IconInput;
};

/**
 * Botón de icono para acciones de fila/card (editar, borrar, duplicar…).
 *
 * Por qué existe: estas acciones aparecen en TODAS las secciones. Si cada una
 * arma su botón a mano, en tres pantallas ya tenemos tres hovers distintos —
 * que es exactamente el problema del que venimos.
 *
 * NO muta con el hover, a propósito. El hover no es un estado: es dónde está
 * el puntero. Se responde con color (ver variantes `ghost-brand` /
 * `ghost-destructive`) y con `active:scale-95` al apretar. El morph queda
 * reservado a cambios de estado reales.
 */
export function ActionIconButton({ icon, size = 'icon-sm', ...props }: ActionIconButtonProps) {
  return (
    <Button size={size} {...props}>
      <MorphIcon icon={icon} />
    </Button>
  );
}
