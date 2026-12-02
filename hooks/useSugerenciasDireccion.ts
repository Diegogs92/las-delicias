'use client';

import { useEffect, useState } from 'react';
import { sugerenciasParaMostrar, type SugerenciaDireccion, type SugerenciaNominatim } from '@/lib/tiendaVirtual/direcciones';
import { parametrosBusquedaDireccion } from '@/lib/tiendaVirtual/zonaEnvio';

const MIN_CARACTERES = 3;
const ESPERA_MS = 320;

/**
 * Sugerencias de Nominatim acotadas a la zona de envíos, con la misma búsqueda
 * que la tienda. Solo consulta cuando `activo` y hay al menos 3 caracteres.
 */
export function useSugerenciasDireccion(consulta: string, activo: boolean) {
  const [sugerencias, setSugerencias] = useState<SugerenciaDireccion[]>([]);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    const texto = consulta.trim();
    if (!activo || texto.length < MIN_CARACTERES) {
      setSugerencias([]);
      setCargando(false);
      return;
    }

    const controller = new AbortController();
    setCargando(true);
    const timer = window.setTimeout(async () => {
      try {
        const params = parametrosBusquedaDireccion(texto);
        const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error('Error consultando sugerencias de direcciones.');
        const data = (await response.json()) as SugerenciaNominatim[];
        setSugerencias(sugerenciasParaMostrar(texto, data ?? []));
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') return;
        setSugerencias([]);
      } finally {
        if (!controller.signal.aborted) setCargando(false);
      }
    }, ESPERA_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [consulta, activo]);

  return { sugerencias, cargando };
}
