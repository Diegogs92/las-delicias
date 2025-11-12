import { useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  CODIGO_PAD_LENGTH,
  CODIGO_MAX_RETRIES,
  type CodigoScope,
} from '@/lib/pedidos/form-constants';
import {
  parseCodigoNumber,
  obtenerScopeCodigo,
  isCodigoDuplicateError,
} from '@/lib/pedidos/form-utils';

/**
 * Hook para generar códigos únicos de pedidos
 * Maneja reintentos automáticos en caso de duplicados
 */
export function useCodigoUnico() {
  const obtenerUltimoCodigoNumerico = useCallback(async (scope: CodigoScope): Promise<number> => {
    try {
      const prefijos: Record<CodigoScope, string> = {
        navidad: 'NAV-',
        'fin-anio': 'FIN-',
        'nuevo-anio-adelante': 'AÑO-',
        'sin-scope': '',
      };

      const prefijo = prefijos[scope];

      const { data, error } = await (supabase as any)
        .from('pedidos')
        .select('codigo')
        .like('codigo', `${prefijo}%`)
        .order('codigo', { ascending: false })
        .limit(1);

      if (error) {
        console.error('[useCodigoUnico] Error obteniendo último código:', error);
        return 0;
      }

      if (!data || data.length === 0) return 0;

      const parsed = parseCodigoNumber(data[0]?.codigo);
      return parsed ?? 0;
    } catch (error) {
      console.error('[useCodigoUnico] Excepción obteniendo último código:', error);
      return 0;
    }
  }, []);

  const generarCodigoUnico = useCallback(
    async (fechaRetiro: string): Promise<string> => {
      const scope = obtenerScopeCodigo(fechaRetiro);
      const ultimoNumero = await obtenerUltimoCodigoNumerico(scope);
      const nuevoNumero = ultimoNumero + 1;

      const prefijos: Record<CodigoScope, string> = {
        navidad: 'NAV-',
        'fin-anio': 'FIN-',
        'nuevo-anio-adelante': 'AÑO-',
        'sin-scope': '',
      };

      const prefijo = prefijos[scope];
      const numeroFormateado = String(nuevoNumero).padStart(CODIGO_PAD_LENGTH, '0');
      return `${prefijo}${numeroFormateado}`;
    },
    [obtenerUltimoCodigoNumerico]
  );

  /**
   * Ejecuta una operación con reintentos automáticos en caso de código duplicado
   */
  const ejecutarConCodigoUnico = useCallback(
    async <T>(
      fechaRetiro: string,
      operacion: (codigo: string) => Promise<T>
    ): Promise<T> => {
      let intentos = 0;

      while (intentos < CODIGO_MAX_RETRIES) {
        intentos++;

        try {
          const codigo = await generarCodigoUnico(fechaRetiro);
          const resultado = await operacion(codigo);
          return resultado;
        } catch (error) {
          if (isCodigoDuplicateError(error) && intentos < CODIGO_MAX_RETRIES) {
            console.warn(
              `[useCodigoUnico] Código duplicado en intento ${intentos}, reintentando...`
            );
            await new Promise((resolve) => setTimeout(resolve, 100 * intentos));
            continue;
          }
          throw error;
        }
      }

      throw new Error(
        `No se pudo generar un código único después de ${CODIGO_MAX_RETRIES} intentos`
      );
    },
    [generarCodigoUnico]
  );

  return {
    generarCodigoUnico,
    ejecutarConCodigoUnico,
  };
}
