import { getSupabaseAdmin } from './supabaseAdmin';
import type { DespachoCinta } from '@/types/database';

/**
 * Escrituras y lecturas agregadas del modulo Despacho.
 *
 * Por que existe este archivo: el tipo `Database` del proyecto esta declarado
 * con `interface`, y TypeScript no les da index signature implicita.
 * supabase-js la necesita para tipar insert/update/rpc y, sin ella, resuelve
 * los parametros a `never`: ninguna escritura tipada compila. Es una
 * limitacion anterior a Despacho — por eso el resto del codigo escribe con
 * clientes sin tipar — y arreglarla de raiz implica declarar las foreign keys
 * de las 36 tablas del esquema.
 *
 * Mientras tanto, el destipado vive encerrado ACA y hacia afuera este modulo
 * expone funciones con tipos reales, en lugar de repartir el problema por
 * cada ruta de la API.
 */

interface Respuesta<T> {
  data: T | null;
  error: { message: string } | null;
}

interface ClienteDespacho {
  from: (tabla: string) => {
    insert: (fila: Record<string, unknown>) => {
      select: (columnas: string) => { single: () => Promise<Respuesta<{ id: string }>> };
    };
    update: (cambios: Record<string, unknown>) => {
      eq: (columna: string, valor: string) => Promise<Respuesta<unknown>>;
    };
    select: <T>(columnas: string) => {
      order: (
        columna: string,
        opciones: { ascending: boolean }
      ) => { limit: (cantidad: number) => Promise<Respuesta<T[]>> };
    };
  };
  rpc: (funcion: string, parametros: Record<string, unknown>) => Promise<Respuesta<unknown>>;
}

const cliente = (): ClienteDespacho => getSupabaseAdmin() as unknown as ClienteDespacho;

function verificar<T>({ data, error }: Respuesta<T>): T | null {
  if (error) throw new Error(error.message);
  return data;
}

export interface DatosCinta {
  archivo: string;
  cuit: string;
  puntoVenta: number;
  numeroSerie: string;
  fechaDesde: string;
  fechaHasta: string;
  tipoReporte: 'cinta' | 'auditoria';
  importadoPor: string | null;
}

/** Registra el archivo importado y devuelve el id de la importacion. */
export async function crearCinta(datos: DatosCinta): Promise<string> {
  const fila = verificar(
    await cliente()
      .from('despacho_cintas')
      .insert({
        archivo: datos.archivo,
        cuit: datos.cuit,
        punto_venta: datos.puntoVenta,
        numero_serie: datos.numeroSerie,
        fecha_desde: datos.fechaDesde,
        fecha_hasta: datos.fechaHasta,
        tipo_reporte: datos.tipoReporte,
        tickets_leidos: 0,
        importe_total: 0,
        importado_por: datos.importadoPor,
      })
      .select('id')
      .single()
  );

  if (!fila?.id) throw new Error('No se pudo registrar la importacion.');
  return fila.id;
}

/** Guarda un lote de tickets. Idempotente: reimportar no duplica. */
export async function guardarLote(
  cintaId: string,
  puntoVenta: number,
  tickets: unknown[]
): Promise<number> {
  const guardados = verificar(
    await cliente().rpc('despacho_importar_lote', {
      p_cinta_id: cintaId,
      p_punto_venta: puntoVenta,
      p_tickets: tickets,
    })
  );
  return typeof guardados === 'number' ? guardados : 0;
}

export async function guardarCierresZ(
  cintaId: string,
  puntoVenta: number,
  cierres: unknown[]
): Promise<number> {
  const guardados = verificar(
    await cliente().rpc('despacho_importar_cierres_z', {
      p_cinta_id: cintaId,
      p_punto_venta: puntoVenta,
      p_cierres: cierres,
    })
  );
  return typeof guardados === 'number' ? guardados : 0;
}

export async function finalizarCinta(
  cintaId: string,
  ticketsLeidos: number,
  importeTotal: number
): Promise<void> {
  verificar(
    await cliente()
      .from('despacho_cintas')
      .update({ tickets_leidos: ticketsLeidos, importe_total: importeTotal })
      .eq('id', cintaId)
  );
}

export async function listarCintas(limite = 50): Promise<DespachoCinta[]> {
  return (
    verificar(
      await cliente()
        .from('despacho_cintas')
        .select<DespachoCinta>('*')
        .order('fecha_desde', { ascending: false })
        .limit(limite)
    ) ?? []
  );
}

export async function obtenerResumen(desde: string, hasta: string): Promise<unknown> {
  return verificar(await cliente().rpc('despacho_resumen', { p_desde: desde, p_hasta: hasta }));
}

export interface FiltrosOperaciones {
  desde: string;
  hasta: string;
  limite: number;
  offset: number;
  numero: number | null;
  departamento: string | null;
  cajero: string | null;
  soloAnulados: boolean | null;
}

/** Una pagina de comprobantes. El filtrado y el conteo los hace Postgres. */
export async function obtenerOperaciones(filtros: FiltrosOperaciones): Promise<unknown> {
  return verificar(
    await cliente().rpc('despacho_operaciones', {
      p_desde: filtros.desde,
      p_hasta: filtros.hasta,
      p_limite: filtros.limite,
      p_offset: filtros.offset,
      p_numero: filtros.numero,
      p_departamento: filtros.departamento,
      p_cajero: filtros.cajero,
      p_solo_anulados: filtros.soloAnulados,
    })
  );
}

export async function obtenerFiltros(desde: string, hasta: string): Promise<unknown> {
  return verificar(await cliente().rpc('despacho_filtros', { p_desde: desde, p_hasta: hasta }));
}

export interface PeriodoDisponible {
  desde: string | null;
  hasta: string | null;
}

/**
 * Primer y ultimo dia con comprobantes cargados.
 *
 * Sirve para que la pantalla arranque mostrando TODO lo importado en vez del
 * mes actual: entrar a Despacho y que diga "no hay operaciones" porque el
 * filtro cayo en un mes vacio hace pensar que la importacion fallo.
 *
 * Van dos consultas de una fila en vez de un MIN/MAX porque PostgREST no
 * expone agregados sin una funcion, y no vale una migracion nueva para esto.
 */
export async function obtenerPeriodoDisponible(): Promise<PeriodoDisponible> {
  const extremo = async (ascending: boolean) => {
    const filas = verificar(
      await cliente()
        .from('despacho_tickets')
        .select<{ fecha: string }>('fecha')
        .order('fecha', { ascending })
        .limit(1)
    );
    return filas?.[0]?.fecha ?? null;
  };

  const [desde, hasta] = await Promise.all([extremo(true), extremo(false)]);
  return { desde, hasta };
}
