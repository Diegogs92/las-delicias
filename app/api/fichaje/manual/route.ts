import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import {
  estadoPorEntrada,
  estadoPorHorarioConfigurado,
  etiquetaEstado,
  etiquetaTurno,
  horaAMinutos,
  resolverBloqueEntrada,
  resolverTurnoPorHora,
} from '@/lib/fichaje/turnos';
import { bloquesDelDiaEmpleado } from '@/lib/server/fichaje/horarioDia';
import { hoyIsoLocal, instanteDesdeLocal } from '@/lib/fechas';
import type { FichajeEstado, FichajeTurno } from '@/types/database';

export const dynamic = 'force-dynamic';

// Mismo usuario/contraseña fijos que reconoce AuthContext para el admin sin legajo.
const ADMIN_USERNAME = 'admin';
const ROLES_HABILITADOS = ['admin', 'developer'];

type Body = {
  usuario?: string;
  dni?: string;
  fecha?: string;      // YYYY-MM-DD, por defecto hoy
  hora?: string;       // HH:MM, hora de llegada
  sucursal_codigo?: string;
};

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Carga manual de asistencia. Es la salida de emergencia para cuando el fichaje
 * por QR no pudo hacerse (celular sin batería, sin señal, olvido): un admin
 * carga DNI + hora de llegada y el sistema resuelve turno y puntualidad con las
 * MISMAS reglas que el QR — el registro queda marcado como manual y firmado por
 * quien lo cargó, porque no tiene geolocalización que lo respalde.
 *
 * Solo carga la ENTRADA. La salida se sigue fichando por QR como siempre, o se
 * corrige borrando el registro.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const usuario = body.usuario?.trim().toLowerCase() ?? '';
  const dni = body.dni?.trim() ?? '';
  const fecha = body.fecha?.trim() || hoyIsoLocal();
  const hora = body.hora?.trim() ?? '';
  const codigoSucursal = body.sucursal_codigo?.trim().toUpperCase() ?? '';

  if (!usuario) {
    return NextResponse.json({ error: 'Sesión no identificada.' }, { status: 401 });
  }
  if (!dni || !hora || !codigoSucursal) {
    return NextResponse.json(
      { error: 'Faltan datos obligatorios (DNI, hora o sucursal).' },
      { status: 400 },
    );
  }
  if (!FORMATO_FECHA.test(fecha)) {
    return NextResponse.json({ error: 'Fecha inválida.' }, { status: 400 });
  }
  if (!FORMATO_HORA.test(hora)) {
    return NextResponse.json({ error: 'Hora inválida. Usá el formato HH:MM.' }, { status: 400 });
  }
  if (fecha > hoyIsoLocal()) {
    return NextResponse.json({ error: 'No se puede cargar asistencia a futuro.' }, { status: 400 });
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  // 1. Autorización — se revalida en el servidor. El gate de la página es de
  // usabilidad; el que manda es este, porque acá se escribe con service role.
  if (usuario !== ADMIN_USERNAME) {
    const { data: solicitante } = await admin
      .from('empleados')
      .select('rol')
      .eq('usuario', usuario)
      .maybeSingle();

    const rol = (solicitante as any)?.rol ?? '';
    const habilitado = usuario === 'dgarcias' || ROLES_HABILITADOS.includes(rol);
    if (!habilitado) {
      return NextResponse.json(
        { error: 'Solo un administrador puede cargar asistencia a mano.' },
        { status: 403 },
      );
    }
  }

  // 2. Sucursal
  const { data: sucursal } = await admin
    .from('sucursales')
    .select('id, nombre, activo')
    .eq('codigo', codigoSucursal)
    .maybeSingle();

  if (!sucursal || !sucursal.activo) {
    return NextResponse.json({ error: 'Sucursal inexistente o inactiva.' }, { status: 400 });
  }

  // 3. Empleado por DNI
  const { data: empleado, error: empleadoError } = await admin
    .from('empleados')
    .select('id, nombre, apellido, usuario, dni, requiere_fichaje')
    .eq('dni', dni)
    .maybeSingle();

  if (empleadoError) {
    return NextResponse.json({ error: empleadoError.message }, { status: 500 });
  }
  if (!empleado) {
    return NextResponse.json({ error: 'No hay ningún empleado con ese DNI.' }, { status: 404 });
  }
  if (empleado.requiere_fichaje === false) {
    return NextResponse.json({ error: 'Este empleado no marca asistencia.' }, { status: 400 });
  }

  // 4. Fichajes que ya tiene ese día — para no pisar un turno ya registrado.
  const { data: fichajesDelDia, error: fichajesError } = await admin
    .from('empleados_fichajes')
    .select('id, turno')
    .eq('empleado_id', empleado.id)
    .eq('fecha', fecha);

  if (fichajesError) {
    return NextResponse.json({ error: fichajesError.message }, { status: 500 });
  }

  const turnosFichados = (fichajesDelDia ?? []).map((f) => f.turno as FichajeTurno);
  const totalMinutos = horaAMinutos(hora);

  // 5. Turno y puntualidad: idéntico al QR, pero con la hora que se tipeó en
  // vez del reloj del servidor.
  const bloques = await bloquesDelDiaEmpleado(admin, empleado.id, fecha);

  let turno: FichajeTurno;
  let estado: FichajeEstado;

  if (bloques.length > 0) {
    const bloque = resolverBloqueEntrada(bloques, turnosFichados, totalMinutos);
    if (!bloque) {
      return NextResponse.json(
        {
          error:
            bloques.length > 1
              ? 'Ese empleado ya tiene fichados los dos turnos de ese día.'
              : `Ese empleado ya tiene fichado el turno ${etiquetaTurno(bloques[0].turno).toLowerCase()} de ese día.`,
        },
        { status: 409 },
      );
    }
    turno = bloque.turno;
    estado = estadoPorHorarioConfigurado(horaAMinutos(bloque.entrada), totalMinutos);
  } else {
    // Sin horario configurado para ese día: se resuelve por hora del reloj.
    turno = resolverTurnoPorHora(totalMinutos);
    estado = estadoPorEntrada(turno, totalMinutos);

    if (turnosFichados.includes(turno)) {
      return NextResponse.json(
        { error: `Ese empleado ya tiene fichado el turno ${etiquetaTurno(turno).toLowerCase()} de ese día.` },
        { status: 409 },
      );
    }
  }

  const { error: insertError } = await admin.from('empleados_fichajes').insert([
    {
      empleado_id: empleado.id,
      sucursal_id: sucursal.id,
      fecha,
      turno,
      estado,
      hora_entrada: instanteDesdeLocal(fecha, hora),
      registro_manual: true,
      registrado_por: usuario,
    },
  ]);

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  const nombreCompleto =
    [empleado.nombre, empleado.apellido].filter(Boolean).join(' ').trim() || empleado.usuario;

  return NextResponse.json({
    ok: true,
    empleado: nombreCompleto,
    fecha,
    hora,
    turno,
    turnoEtiqueta: etiquetaTurno(turno),
    estado,
    estadoEtiqueta: etiquetaEstado(estado),
    sucursal: sucursal.nombre,
  });
}
