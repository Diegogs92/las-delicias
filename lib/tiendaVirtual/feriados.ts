/**
 * Feriados, para decidir que franjas horarias ofrece la tienda.
 *
 * La tabla `feriados` ya existia: la administra el modulo de empleados desde
 * /asistencias/feriados y viene cargada con los feriados nacionales. Se
 * reusa en vez de crear una lista propia — un solo lugar donde cargarlos.
 *
 * Recibe el cliente por parametro porque hay dos llamadores con credenciales
 * distintas: la tienda publica usa el cliente anon del browser y la API usa
 * el admin. La politica RLS "Allow anon all feriados" habilita al primero.
 */

/** Rango de fechas que le importa a la tienda: desde hoy hacia adelante. */
const DIAS_A_FUTURO = 120;

export async function fetchFeriados(client: any, desde: string): Promise<Set<string>> {
  const hasta = new Date(`${desde}T12:00:00Z`);
  hasta.setUTCDate(hasta.getUTCDate() + DIAS_A_FUTURO);

  const { data, error } = await client
    .from('feriados')
    .select('fecha')
    .gte('fecha', desde)
    .lte('fecha', hasta.toISOString().slice(0, 10));

  if (error) throw new Error(error.message);

  return new Set<string>((data || []).map((row: any) => String(row.fecha)));
}
