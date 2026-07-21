import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { distanciaMetros } from '@/lib/fichaje/geo';
import {
  estadoPorEntrada,
  estadoPorHorarioConfigurado,
  etiquetaEstado,
  etiquetaTurno,
  horaAMinutos,
  partesFechaLocal,
  resolverTurnoPorHora,
} from '@/lib/fichaje/turnos';
import type { FichajeEstado, FichajeTurno } from '@/types/database';

export const dynamic = 'force-dynamic';

const MAX_ACCURACY_METROS = 200;

// Índice JS getUTCDay() (0=domingo … 6=sábado) → sufijo de columna en
// empleados_turnos_base (hora_entrada_<dia> / hora_salida_<dia> / trabaja_<dia>).
const DIAS_SEMANA_COL = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;

type Body = {
  sucursal_codigo?: string;
  token?: string;
  dni?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  motivo_salida_temprana?: 'enfermedad' | 'particular' | 'fin_produccion';
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const codigo = body.sucursal_codigo?.trim().toUpperCase();
  const token = body.token?.trim();
  const dni = body.dni?.trim() ?? '';
  const lat = typeof body.lat === 'number' ? body.lat : null;
  const lng = typeof body.lng === 'number' ? body.lng : null;
  const accuracy = typeof body.accuracy === 'number' ? body.accuracy : null;
  const motivoSalida =
    body.motivo_salida_temprana === 'enfermedad' ||
    body.motivo_salida_temprana === 'particular' ||
    body.motivo_salida_temprana === 'fin_produccion'
      ? body.motivo_salida_temprana
      : null;

  if (!codigo || !token || !dni || lat === null || lng === null) {
    return NextResponse.json(
      { error: 'Faltan datos obligatorios (sucursal, DNI o ubicación).' },
      { status: 400 },
    );
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { error: 'Configuración de Supabase faltante.' },
      { status: 500 },
    );
  }

  // 1. Validar sucursal + token
  const { data: sucursal, error: sucursalError } = await admin
    .from('sucursales')
    .select('id, codigo, nombre, qr_token, activo, latitud, longitud, radio_metros, geo_habilitado')
    .eq('codigo', codigo)
    .maybeSingle();

  if (sucursalError) {
    return NextResponse.json({ error: sucursalError.message }, { status: 500 });
  }
  if (!sucursal || !sucursal.activo || sucursal.qr_token !== token) {
    return NextResponse.json({ error: 'QR inválido o inactivo.' }, { status: 403 });
  }

  // 2. Validar geolocalizacion (omitir si geo_habilitado = false)
  const geoActiva = sucursal.geo_habilitado !== false;

  if (geoActiva && accuracy !== null && accuracy > MAX_ACCURACY_METROS) {
    return NextResponse.json(
      { error: `La precisión del GPS es muy baja (${Math.round(accuracy)}m). Salí al aire libre e intentá de nuevo.` },
      { status: 400 },
    );
  }

  if (geoActiva && (sucursal.latitud == null || sucursal.longitud == null)) {
    return NextResponse.json(
      { error: 'La sucursal no tiene coordenadas configuradas.' },
      { status: 500 },
    );
  }

  const distancia = geoActiva
    ? distanciaMetros(Number(sucursal.latitud), Number(sucursal.longitud), lat, lng)
    : 0;

  if (geoActiva && distancia > sucursal.radio_metros) {
    return NextResponse.json(
      {
        error: `Estás a ${Math.round(distancia)}m de la sucursal. Debés estar a menos de ${sucursal.radio_metros}m para fichar.`,
      },
      { status: 403 },
    );
  }

  // 3. Buscar empleado por DNI
  const { data: empleado, error: empleadoError } = await admin
    .from('empleados')
    .select('id, nombre, apellido, usuario, dni, requiere_fichaje')
    .eq('dni', dni)
    .maybeSingle();

  if (empleadoError) {
    return NextResponse.json({ error: empleadoError.message }, { status: 500 });
  }
  if (!empleado) {
    return NextResponse.json({ error: 'DNI no encontrado. Verificá el número o contactá al administrador.' }, { status: 401 });
  }
  if (empleado.requiere_fichaje === false) {
    return NextResponse.json({ error: 'Este usuario no debe marcar asistencia.' }, { status: 403 });
  }

  // 4. Resolver turno / fecha / hora en zona local
  const ahora = new Date();
  const { fechaIso, totalMinutos, hora, minuto } = partesFechaLocal(ahora);
  const [diaY, diaM, diaD] = fechaIso.split('-').map(Number);
  const jsDay = new Date(Date.UTC(diaY, diaM - 1, diaD)).getUTCDay();
  const diaCol = DIAS_SEMANA_COL[jsDay];

  // 4b. Horario efectivo del día: excepción puntual de fecha > feriado > base
  // semanal. La excepción (empleados_horario_excepciones) permite corregir el
  // horario de UN día concreto sin tocar la plantilla recurrente de ese día de
  // la semana (que afectaría todas las semanas).
  const colEntrada = `hora_entrada_${diaCol}`;
  const colSalida = `hora_salida_${diaCol}`;
  const colTrabaja = `trabaja_${diaCol}`;

  const [{ data: excepcion }, { data: feriado }, { data: horarioBase }] = await Promise.all([
    admin
      .from('empleados_horario_excepciones' as any)
      .select('trabaja, hora_entrada, hora_salida')
      .eq('empleado_id', empleado.id)
      .eq('fecha', fechaIso)
      .maybeSingle(),
    admin.from('feriados').select('id').eq('fecha', fechaIso).maybeSingle(),
    admin
      .from('empleados_turnos_base' as any)
      .select(`${colEntrada}, ${colSalida}, ${colTrabaja}`)
      .eq('empleado_id', empleado.id)
      .maybeSingle(),
  ]);

  let feriadoHorario: { entrada: string; salida: string } | null = null;
  if (feriado) {
    const { data: fe } = await admin
      .from('feriados_empleados' as any)
      .select('hora_entrada, hora_salida')
      .eq('feriado_id', feriado.id)
      .eq('empleado_id', empleado.id)
      .maybeSingle();
    const cfg = fe as any;
    if (cfg) feriadoHorario = { entrada: cfg.hora_entrada, salida: cfg.hora_salida };
  }

  const exc = excepcion as any;
  const base = horarioBase as any;

  let horaEntradaConfig: string | undefined;
  let horaSalidaConfig: string | undefined;
  if (exc) {
    horaEntradaConfig = exc.trabaja ? exc.hora_entrada : undefined;
    horaSalidaConfig = exc.trabaja ? exc.hora_salida : undefined;
  } else if (feriadoHorario) {
    horaEntradaConfig = feriadoHorario.entrada;
    horaSalidaConfig = feriadoHorario.salida;
  } else {
    horaEntradaConfig = base && base[colTrabaja] ? base[colEntrada] : undefined;
    horaSalidaConfig = base && base[colTrabaja] ? base[colSalida] : undefined;
  }

  // 5. Buscar fichaje abierto (entrada sin salida) de hoy para este empleado
  const { data: fichajesHoy, error: fichajeError } = await admin
    .from('empleados_fichajes')
    .select(
      'id, turno, estado, hora_entrada, hora_salida, sucursal_id, distancia_entrada_m',
    )
    .eq('empleado_id', empleado.id)
    .eq('fecha', fechaIso)
    .order('created_at', { ascending: true });

  if (fichajeError) {
    return NextResponse.json({ error: fichajeError.message }, { status: 500 });
  }

  const abierto = (fichajesHoy ?? []).find((f) => f.hora_entrada && !f.hora_salida);
  const nombreCompleto =
    [empleado.nombre, empleado.apellido].filter(Boolean).join(' ').trim() || empleado.usuario;
  const horaLocal = `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;

  // 6a. SALIDA ------------------------------------------------------------
  if (abierto) {
    // Detectar salida anticipada según el horario efectivo del día (excepción >
    // feriado > base semanal), resuelto arriba en horaSalidaConfig.
    const horaSalidaConfigurada = horaSalidaConfig;
    const salidaMin = horaSalidaConfigurada != null ? horaAMinutos(horaSalidaConfigurada) : null;
    const esSalidaTemprana = salidaMin !== null && totalMinutos < salidaMin;

    if (esSalidaTemprana && !motivoSalida) {
      return NextResponse.json(
        {
          requiere_motivo_salida: true,
          hora_salida_esperada: horaSalidaConfigurada,
          hora_actual: horaLocal,
        },
        { status: 422 },
      );
    }

    const { error: updateError } = await admin
      .from('empleados_fichajes')
      .update({
        hora_salida: ahora.toISOString(),
        lat_salida: lat,
        lng_salida: lng,
        precision_salida: accuracy,
        distancia_salida_m: Number(distancia.toFixed(2)),
        motivo_salida_temprana: esSalidaTemprana ? motivoSalida : null,
      })
      .eq('id', abierto.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      tipo: 'salida',
      empleado: nombreCompleto,
      turno: abierto.turno as FichajeTurno,
      turnoEtiqueta: etiquetaTurno(abierto.turno as FichajeTurno),
      estado: abierto.estado as FichajeEstado,
      estadoEtiqueta: etiquetaEstado(abierto.estado as FichajeEstado),
      hora: horaLocal,
      fecha: fechaIso,
      sucursal: sucursal.nombre,
      distanciaMetros: Math.round(distancia),
      motivoSalidaTemprana: esSalidaTemprana ? motivoSalida : null,
    });
  }

  // 6b. ENTRADA -----------------------------------------------------------
  // Usar el horario efectivo del día (excepción > feriado > base semanal),
  // resuelto arriba en horaEntradaConfig. Fallback a hora actual si ese día
  // no trabaja o no tiene configuración.
  let turno: FichajeTurno;
  let estado: FichajeEstado;

  if (horaEntradaConfig) {
    const entradaMin = horaAMinutos(horaEntradaConfig);
    turno = entradaMin < 13 * 60 ? 'manana' : 'tarde';
    estado = estadoPorHorarioConfigurado(entradaMin, totalMinutos);
  } else {
    turno = resolverTurnoPorHora(totalMinutos);
    estado = estadoPorEntrada(turno, totalMinutos);
  }

  const yaRegistrado = (fichajesHoy ?? []).find((f) => f.turno === turno);
  if (yaRegistrado) {
    return NextResponse.json(
      {
        error: `Ya fichaste el turno ${etiquetaTurno(turno).toLowerCase()} de hoy.`,
      },
      { status: 409 },
    );
  }

  const { error: insertError } = await admin.from('empleados_fichajes').insert([
    {
      empleado_id: empleado.id,
      sucursal_id: sucursal.id,
      fecha: fechaIso,
      turno,
      estado,
      hora_entrada: ahora.toISOString(),
      lat_entrada: lat,
      lng_entrada: lng,
      precision_entrada: accuracy,
      distancia_entrada_m: Number(distancia.toFixed(2)),
    },
  ]);

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    tipo: 'entrada',
    empleado: nombreCompleto,
    turno,
    turnoEtiqueta: etiquetaTurno(turno),
    estado,
    estadoEtiqueta: etiquetaEstado(estado),
    hora: horaLocal,
    fecha: fechaIso,
    sucursal: sucursal.nombre,
    distanciaMetros: Math.round(distancia),
  });
}
