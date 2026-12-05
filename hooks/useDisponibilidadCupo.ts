'use client';

import { useCallback, useEffect, useState } from 'react';
import { consultarDisponibilidad, getCapacidadPorFecha, type DisponibilidadCupo } from '@/lib/capacidad';

const TIEMPO_MAXIMO_MS = 10000;

export type EstadoCupo =
  | { estado: 'sin_cupo' | 'verificando' | 'error'; disponibilidad?: undefined }
  | { estado: 'listo'; disponibilidad: DisponibilidadCupo };

type Respuesta = { clave: string; disponibilidad: DisponibilidadCupo | null };

/**
 * Cupo de producción de la fecha elegida. `recargar` vuelve a consultarlo (botón
 * de reintento, o después de que el servidor rechace un pedido).
 */
export function useDisponibilidadCupo(fecha: string, activo = true) {
  const [intento, setIntento] = useState(0);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const consultar = activo && getCapacidadPorFecha(fecha) != null;
  // La respuesta vale solo para la fecha e intento que la pidieron: al cambiar
  // de día no puede quedar a la vista el cupo del anterior.
  const clave = `${fecha}#${intento}`;

  useEffect(() => {
    if (!consultar) {
      setRespuesta(null);
      return;
    }
    let vigente = true;
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);

    consultarDisponibilidad(fecha, control.signal)
      .then((disponibilidad) => {
        if (vigente) setRespuesta({ clave, disponibilidad });
      })
      .catch((error) => {
        if (!vigente) return;
        console.error('Error consultando el cupo de producción:', error);
        setRespuesta({ clave, disponibilidad: null });
      })
      .finally(() => clearTimeout(limite));

    return () => {
      vigente = false;
      clearTimeout(limite);
      control.abort();
    };
  }, [consultar, fecha, clave]);

  const recargar = useCallback(() => setIntento((n) => n + 1), []);

  let cupo: EstadoCupo;
  if (!consultar) cupo = { estado: 'sin_cupo' };
  else if (respuesta?.clave !== clave) cupo = { estado: 'verificando' };
  else if (!respuesta.disponibilidad) cupo = { estado: 'error' };
  else cupo = { estado: 'listo', disponibilidad: respuesta.disponibilidad };

  return { cupo, recargar };
}
