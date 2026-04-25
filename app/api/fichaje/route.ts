import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { distanciaMetros } from '@/lib/fichaje/geo';
import {
  estadoPorEntrada,
  etiquetaEstado,
  etiquetaTurno,
  partesFechaLocal,
  resolverTurnoPorHora,
} from '@/lib/fichaje/turnos';
import type { FichajeEstado, FichajeTurno } from '@/types/database';

export const dynamic = 'force-dynamic';

const MAX_ACCURACY_METROS = 200;

type Body = {
  sucursal_codigo?: string;
  token?: string;
  empleado_id?: string;
  dni?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const codigo = body.sucursal_codigo?.trim().toUpperCase();
  const token = body.token?.trim();
  const empleadoId = body.empleado_id?.trim();
  const dni = body.dni?.trim() ?? '';
  const lat = typeof body.lat === 'number' ? body.lat : null;
  const lng = typeof body.lng === 'number' ? body.lng : null;
  const accuracy = typeof body.accuracy === 'number' ? body.accuracy : null;

  if (!codigo || !token || !empleadoId || !dni || lat === null || lng === null) {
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

  // 3. Validar empleado + DNI
  const { data: empleado, error: empleadoError } = await admin
    .from('empleados')
    .select('id, nombre, apellido, usuario, dni')
    .eq('id', empleadoId)
    .maybeSingle();

  if (empleadoError) {
    return NextResponse.json({ error: empleadoError.message }, { status: 500 });
  }
  if (!empleado) {
    return NextResponse.json({ error: 'Empleado no encontrado.' }, { status: 404 });
  }

  if (!empleado.dni) {
    return NextResponse.json({ error: 'Este empleado no tiene DNI configurado. Contactá al administrador.' }, { status: 403 });
  }
  if (empleado.dni.trim() !== dni) {
    return NextResponse.json({ error: 'DNI incorrecto.' }, { status: 401 });
  }

  // 4. Resolver turno / fecha / hora en zona local
  const ahora = new Date();
  const { fechaIso, totalMinutos, hora, minuto } = partesFechaLocal(ahora);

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
    const { error: updateError } = await admin
      .from('empleados_fichajes')
      .update({
        hora_salida: ahora.toISOString(),
        lat_salida: lat,
        lng_salida: lng,
        precision_salida: accuracy,
        distancia_salida_m: Number(distancia.toFixed(2)),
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
    });
  }

  // 6b. ENTRADA -----------------------------------------------------------
  const turno: FichajeTurno = resolverTurnoPorHora(totalMinutos);
  const estado: FichajeEstado = estadoPorEntrada(turno, totalMinutos);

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
