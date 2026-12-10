import { NextResponse } from 'next/server';
import { mensajeCupoNoVerificado } from '@/lib/capacidad';
import { calcularDisponibilidad } from '@/lib/server/capacidad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIN_CACHE = { 'Cache-Control': 'no-store' };

/**
 * Cupo de producción de una fecha: el día y cada franja (mañana y tarde). Es
 * público: solo devuelve cantidades, nunca datos de clientes ni de pedidos.
 */
export async function GET(request: Request) {
  const fecha = new URL(request.url).searchParams.get('fecha')?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return NextResponse.json({ ok: false, error: 'Fecha inválida.' }, { status: 400, headers: SIN_CACHE });
  }

  try {
    const d = await calcularDisponibilidad(fecha);
    // Se arma campo por campo para no exponer nada más que cantidades.
    const cuerpo = d
      ? {
          capacidad: d.capacidad,
          usadas: d.usadas,
          restantes: d.restantes,
          sinHorario: d.sinHorario,
          franjas: {
            manana: { ...d.franjas.manana },
            tarde: { ...d.franjas.tarde },
          },
        }
      : { capacidad: null, usadas: null, restantes: null, sinHorario: null, franjas: null };
    return NextResponse.json({ ok: true, fecha, ...cuerpo }, { headers: SIN_CACHE });
  } catch (error) {
    console.error('No se pudo calcular el cupo de producción', fecha, error);
    return NextResponse.json(
      { ok: false, error: mensajeCupoNoVerificado(fecha) },
      { status: 503, headers: SIN_CACHE }
    );
  }
}
