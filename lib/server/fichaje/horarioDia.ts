import type { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { bloquesDelDia } from '@/lib/fichaje/turnos';
import type { BloqueHorario, HorarioConfigurado } from '@/lib/fichaje/turnos';

type Admin = ReturnType<typeof getSupabaseAdmin>;

// Índice JS getUTCDay() (0=domingo … 6=sábado) → sufijo de columna en
// empleados_turnos_base (hora_entrada_<dia> / hora_salida_<dia> / trabaja_<dia>).
const DIAS_SEMANA_COL = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;

/**
 * Bloques de trabajo que le corresponden a un empleado en una fecha concreta.
 *
 * Prioridad: excepción puntual de fecha > feriado > horario base semanal. La
 * excepción (empleados_horario_excepciones) permite corregir el horario de UN
 * día sin tocar la plantilla recurrente de ese día de la semana, que afectaría
 * todas las semanas.
 *
 * Vive acá y no en la ruta del QR porque la carga manual de asistencia tiene
 * que resolver turno y puntualidad exactamente igual que el fichaje real: si
 * las dos vías divergen, el mismo empleado queda "puntual" o "tarde" según cómo
 * se registró, que es justo lo que no puede pasar.
 */
export async function bloquesDelDiaEmpleado(
  admin: Admin,
  empleadoId: string,
  fechaIso: string,
): Promise<BloqueHorario[]> {
  const [diaY, diaM, diaD] = fechaIso.split('-').map(Number);
  const jsDay = new Date(Date.UTC(diaY, diaM - 1, diaD)).getUTCDay();
  const diaCol = DIAS_SEMANA_COL[jsDay];

  const colEntrada = `hora_entrada_${diaCol}`;
  const colSalida = `hora_salida_${diaCol}`;
  const colEntrada2 = `hora_entrada_2_${diaCol}`;
  const colSalida2 = `hora_salida_2_${diaCol}`;
  const colTrabaja = `trabaja_${diaCol}`;

  const [{ data: excepcion }, { data: feriado }, { data: horarioBase }] = await Promise.all([
    admin
      .from('empleados_horario_excepciones' as any)
      .select('trabaja, hora_entrada, hora_salida, hora_entrada_2, hora_salida_2')
      .eq('empleado_id', empleadoId)
      .eq('fecha', fechaIso)
      .maybeSingle(),
    admin.from('feriados').select('id').eq('fecha', fechaIso).maybeSingle(),
    admin
      .from('empleados_turnos_base' as any)
      .select(`${colEntrada}, ${colSalida}, ${colEntrada2}, ${colSalida2}, ${colTrabaja}`)
      .eq('empleado_id', empleadoId)
      .maybeSingle(),
  ]);

  let feriadoHorario: HorarioConfigurado | null = null;
  if (feriado) {
    const { data: fe } = await admin
      .from('feriados_empleados' as any)
      .select('hora_entrada, hora_salida, hora_entrada_2, hora_salida_2')
      .eq('feriado_id', (feriado as any).id)
      .eq('empleado_id', empleadoId)
      .maybeSingle();
    const cfg = fe as any;
    if (cfg) {
      feriadoHorario = {
        entrada: cfg.hora_entrada,
        salida: cfg.hora_salida,
        entrada2: cfg.hora_entrada_2,
        salida2: cfg.hora_salida_2,
      };
    }
  }

  const exc = excepcion as any;
  const base = horarioBase as any;

  let horarioConfig: HorarioConfigurado | null = null;
  if (exc) {
    horarioConfig = exc.trabaja
      ? { entrada: exc.hora_entrada, salida: exc.hora_salida, entrada2: exc.hora_entrada_2, salida2: exc.hora_salida_2 }
      : null;
  } else if (feriadoHorario) {
    horarioConfig = feriadoHorario;
  } else if (base && base[colTrabaja]) {
    horarioConfig = {
      entrada: base[colEntrada],
      salida: base[colSalida],
      entrada2: base[colEntrada2],
      salida2: base[colSalida2],
    };
  }

  return bloquesDelDia(horarioConfig);
}
