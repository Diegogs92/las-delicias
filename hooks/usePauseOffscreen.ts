'use client';

import { useEffect, useRef } from 'react';

/** Clase que el CSS usa para frenar las animaciones de los descendientes. */
export const PAUSED_CLASS = 'is-offscreen';

/**
 * Pausa las animaciones en loop de un elemento mientras no esta en pantalla.
 *
 * Una animacion infinita sigue consumiendo cuadros aunque nadie la vea: el
 * compositor la sigue resolviendo y en un movil eso es bateria tirada.
 *
 * Trabaja con una clase y no escribiendo `animationPlayState` en el nodo:
 * esa propiedad NO se hereda, asi que ponerla en el contenedor no frena a los
 * hijos animados. La clase deja que el CSS la aplique a cada descendiente.
 */
export function usePauseOffscreen<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Sin IntersectionObserver (navegadores viejos) la animacion simplemente
    // no se pausa. Es una optimizacion, no una funcionalidad.
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(([entry]) => {
      el.classList.toggle(PAUSED_CLASS, !entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return ref;
}
