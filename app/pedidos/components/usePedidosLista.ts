'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { hoyIsoLocal } from '@/lib/fechas';
import {
  aplicarCambioRealtime,
  extenderRango,
  filtroPendientesOr,
  fusionarPedidos,
  necesitaConsultarRango,
  parchearPedido,
  patronIlike,
  perteneceALista,
  rangoInicial,
  reemplazarCarga,
  revertirParche,
} from '@/lib/pedidos/listaPedidos';

/** Mismo select que usaba la pantalla al traer todo el historial. */
const SELECT_PEDIDO_LISTA = `
  *,
  cliente:clientes(id, apellido_nombre, telefono),
  sandwiches(id, cantidad, variedad, tipo_pan),
  empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario),
  empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)
`;

/** Supabase devuelve como máximo 1000 filas por consulta: se pagina con `.range()`. */
const TAMANO_PAGINA = 1000;
/** Ids por consulta `.in()`, para no armar URLs gigantes. */
const IDS_POR_CONSULTA = 100;
/** Respaldo por si se pierde algún evento de tiempo real. Solo con la pestaña visible. */
const REFRESCO_RESPALDO_MS = 60_000;
/**
 * Espera antes de releer un pedido avisado por tiempo real. Al crear un pedido
 * los sándwiches se insertan después de la fila del pedido: esperar un poco
 * (y agrupar los avisos del mismo pedido) evita leerlo a medio guardar.
 */
const ESPERA_REALTIME_MS = 700;
const MAX_CLIENTES_BUSQUEDA = 300;

// El cliente de Supabase no tipa bien los joins con alias; se trabaja con `any`
// solo en el armado de la consulta y se castea el resultado a `Pedido`.
type FiltroConsulta = (consulta: any) => any;

async function traerPaginado(filtrar: FiltroConsulta): Promise<Pedido[]> {
  const todos: Pedido[] = [];
  for (let inicio = 0; ; inicio += TAMANO_PAGINA) {
    const consulta = filtrar((supabase as any).from('pedidos').select(SELECT_PEDIDO_LISTA))
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(inicio, inicio + TAMANO_PAGINA - 1);
    const { data, error } = await consulta;
    if (error) throw error;
    const filas = (data ?? []) as Pedido[];
    todos.push(...filas);
    if (filas.length < TAMANO_PAGINA) break;
  }
  return todos;
}

async function traerPorIds(columna: 'id' | 'cliente_id', ids: string[]): Promise<Pedido[]> {
  const tandas: string[][] = [];
  for (let i = 0; i < ids.length; i += IDS_POR_CONSULTA) {
    tandas.push(ids.slice(i, i + IDS_POR_CONSULTA));
  }
  const resultados = await Promise.all(tandas.map((tanda) => traerPaginado((q) => q.in(columna, tanda))));
  return resultados.flat();
}

/** Carga base: pedidos con retiro desde `desde` + pedidos abiertos de cualquier fecha. */
async function traerCargaBase(desde: string): Promise<Pedido[]> {
  const [delPeriodo, abiertos] = await Promise.all([
    traerPaginado((q) => q.gte('fecha_retiro', desde)),
    traerPaginado((q) => q.or(filtroPendientesOr())),
  ]);
  return fusionarPedidos(delPeriodo, abiertos);
}

/** Pedidos con retiro en [desde, hasta) — para completar hacia atrás lo cargado. */
const traerTramo = (desde: string, hastaExclusivo: string) =>
  traerPaginado((q) => q.gte('fecha_retiro', desde).lt('fecha_retiro', hastaExclusivo));

interface Opciones {
  onError: (mensaje: string) => void;
}

/**
 * Lista de Sanguchitos: carga por período, tiempo real por pedido y respaldo
 * cada 60 segundos solo con la pestaña visible.
 */
export function usePedidosLista({ onError }: Opciones) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [desdeCargado, setDesdeCargado] = useState(() => rangoInicial(hoyIsoLocal()));
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [cargandoRango, setCargandoRango] = useState(false);
  const [buscandoHistorial, setBuscandoHistorial] = useState(false);

  const desdeRef = useRef(desdeCargado);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const recargaActual = useRef(0);

  const cambiarDesde = useCallback((nuevo: string) => {
    desdeRef.current = nuevo;
    setDesdeCargado(nuevo);
  }, []);

  const recargar = useCallback(async (opciones?: { silent?: boolean }) => {
    const numero = ++recargaActual.current;
    const desde = desdeRef.current;
    try {
      if (!opciones?.silent) setLoading(true);
      const nuevos = await traerCargaBase(desde);
      // Si mientras tanto arrancó otra recarga, esta respuesta ya es vieja.
      if (numero !== recargaActual.current) return;
      setPedidos((prev) => reemplazarCarga(prev, nuevos, desde));
    } catch (err) {
      console.error('Error fetching pedidos:', err);
      onErrorRef.current('No pudimos cargar los pedidos.');
    } finally {
      if (!opciones?.silent) setLoading(false);
    }
  }, []);

  /**
   * Relee estos pedidos y los actualiza en la lista; los que ya no existen se
   * quitan. Con `soloSiPertenece`, un pedido que no estaba en pantalla solo se
   * agrega si corresponde a la carga base (lo usa el tiempo real).
   */
  const refrescarPedidos = useCallback(async (ids: string[], soloSiPertenece = false) => {
    if (ids.length === 0) return;
    try {
      const encontrados = await traerPorIds('id', ids);
      const idsEncontrados = new Set(encontrados.map((p) => p.id));
      setPedidos((prev) => {
        let siguiente = prev;
        encontrados.forEach((pedido) => {
          const yaEsta = siguiente.some((p) => p.id === pedido.id);
          if (soloSiPertenece && !yaEsta && !perteneceALista(pedido, desdeRef.current)) return;
          siguiente = aplicarCambioRealtime(siguiente, { tipo: yaEsta ? 'UPDATE' : 'INSERT', pedido });
        });
        ids
          .filter((id) => !idsEncontrados.has(id))
          .forEach((id) => {
            siguiente = aplicarCambioRealtime(siguiente, { tipo: 'DELETE', id });
          });
        return siguiente;
      });
    } catch (err) {
      console.error('Error refrescando pedidos:', err);
      onErrorRef.current('No pudimos actualizar los pedidos.');
    }
  }, []);

  const quitarPedido = useCallback((id: string) => {
    setPedidos((prev) => aplicarCambioRealtime(prev, { tipo: 'DELETE', id }));
  }, []);

  /**
   * Cambio optimista: la tarjeta cambia en el acto y el guardado sigue en
   * segundo plano. Devuelve la función que lo deshace si el guardado falla.
   */
  const aplicarCambioOptimista = useCallback((pedido: Pedido, cambios: Partial<Pedido>) => {
    setPedidos((prev) => parchearPedido(prev, pedido.id, cambios));
    return () => setPedidos((prev) => revertirParche(prev, pedido, cambios));
  }, []);

  const verAnteriores = useCallback(async () => {
    const desdeActual = desdeRef.current;
    const nuevoDesde = extenderRango(desdeActual);
    try {
      setCargandoAnteriores(true);
      const tramo = await traerTramo(nuevoDesde, desdeActual);
      setPedidos((prev) => fusionarPedidos(prev, tramo));
      cambiarDesde(nuevoDesde);
    } catch (err) {
      console.error('Error cargando pedidos anteriores:', err);
      onErrorRef.current('No pudimos cargar los pedidos anteriores.');
    } finally {
      setCargandoAnteriores(false);
    }
  }, [cambiarDesde]);

  /** Si el filtro de fecha pide días anteriores a lo cargado, los trae. */
  const asegurarDesde = useCallback(
    async (fechaDesde: string) => {
      const desdeActual = desdeRef.current;
      if (!necesitaConsultarRango(desdeActual, fechaDesde)) return;
      try {
        setCargandoRango(true);
        const tramo = await traerTramo(fechaDesde, desdeActual);
        setPedidos((prev) => fusionarPedidos(prev, tramo));
        if (fechaDesde < desdeRef.current) cambiarDesde(fechaDesde);
      } catch (err) {
        console.error('Error cargando pedidos del rango:', err);
        onErrorRef.current('No pudimos cargar los pedidos de esas fechas.');
      } finally {
        setCargandoRango(false);
      }
    },
    [cambiarDesde]
  );

  /**
   * Busca en todo el historial por nombre o teléfono del cliente y por código,
   * y suma lo encontrado a la lista. Devuelve cuántos pedidos encontró, o
   * `null` si la consulta falló.
   */
  const buscarEnHistorial = useCallback(async (termino: string): Promise<number | null> => {
    const patron = patronIlike(termino);
    try {
      setBuscandoHistorial(true);
      const [porNombre, porTelefono, porCodigo] = await Promise.all([
        (supabase as any).from('clientes').select('id').ilike('apellido_nombre', patron).limit(MAX_CLIENTES_BUSQUEDA),
        (supabase as any).from('clientes').select('id').ilike('telefono', patron).limit(MAX_CLIENTES_BUSQUEDA),
        // Si la búsqueda por código falla, no se pierde la búsqueda por cliente.
        traerPaginado((q) => q.ilike('codigo', patron)).catch((err) => {
          console.warn('No se pudo buscar por código en el historial:', err);
          return [] as Pedido[];
        }),
      ]);
      if (porNombre.error) throw porNombre.error;
      if (porTelefono.error) throw porTelefono.error;
      const idsClientes = Array.from(
        new Set(
          [...(porNombre.data ?? []), ...(porTelefono.data ?? [])].map((c: { id: string }) => c.id)
        )
      );
      const porCliente = idsClientes.length > 0 ? await traerPorIds('cliente_id', idsClientes) : [];
      const encontrados = fusionarPedidos(porCodigo, porCliente);
      setPedidos((prev) => fusionarPedidos(prev, encontrados));
      return encontrados.length;
    } catch (err) {
      console.error('Error buscando en el historial:', err);
      onErrorRef.current('No pudimos buscar en el historial.');
      return null;
    } finally {
      setBuscandoHistorial(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  // Tiempo real: cada cambio relee solo ese pedido, nunca la lista entera.
  useEffect(() => {
    const esperas = new Map<string, ReturnType<typeof setTimeout>>();
    const programarRefresco = (id: string) => {
      const previa = esperas.get(id);
      if (previa) clearTimeout(previa);
      esperas.set(
        id,
        setTimeout(() => {
          esperas.delete(id);
          void refrescarPedidos([id], true);
        }, ESPERA_REALTIME_MS)
      );
    };

    const channel = supabase
      .channel('pedidos-lista-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, (payload) => {
        const cambio = payload as any;
        if (cambio.eventType === 'DELETE') {
          const id = cambio.old?.id as string | undefined;
          if (!id) return;
          const previa = esperas.get(id);
          if (previa) clearTimeout(previa);
          esperas.delete(id);
          quitarPedido(id);
          return;
        }
        const id = cambio.new?.id as string | undefined;
        if (id) programarRefresco(id);
      })
      // Los sándwiches cambian en su propia tabla (alta y edición de pedidos).
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sandwiches' }, (payload) => {
        const cambio = payload as any;
        const pedidoId = (cambio.new?.pedido_id ?? cambio.old?.pedido_id) as string | undefined;
        if (pedidoId) programarRefresco(pedidoId);
      })
      .subscribe();

    return () => {
      esperas.forEach((espera) => clearTimeout(espera));
      esperas.clear();
      void supabase.removeChannel(channel);
    };
  }, [refrescarPedidos, quitarPedido]);

  // Respaldo: recarga silenciosa cada 60 s, solo con la pestaña visible, y una
  // vez al volver a la pestaña.
  useEffect(() => {
    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') void recargar({ silent: true });
    }, REFRESCO_RESPALDO_MS);
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') void recargar({ silent: true });
    };
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [recargar]);

  return {
    pedidos,
    loading,
    desdeCargado,
    cargandoAnteriores,
    cargandoRango,
    buscandoHistorial,
    recargar,
    refrescarPedidos,
    quitarPedido,
    aplicarCambioOptimista,
    verAnteriores,
    asegurarDesde,
    buscarEnHistorial,
  };
}
