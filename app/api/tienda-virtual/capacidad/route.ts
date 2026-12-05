import { NextResponse } from 'next/server';
import { mensajeCupoNoVerificado } from '@/lib/capacidad';
import { calcularDisponibilidad } from '@/lib/server/capacidad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIN_CACHE = { 'Cache-Control': 'no-store' };

/** Cupo de producción de una fecha. Es público: solo devuelve cantidades. */
export async function GET(request: Request) {
  const fecha = new URL(request.url).searchParams.get('fecha')?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return NextResponse.json({ ok: false, error: 'Fecha inválida.' }, { status: 400, headers: SIN_CACHE });
  }

  try {
    const disponibilidad = await calcularDisponibilidad(fecha);
    return NextResponse.json(
      { ok: true, fecha, ...(disponibilidad ?? { capacidad: null, usadas: null, restantes: null }) },
      { headers: SIN_CACHE }
    );
  } catch (error) {
    console.error('No se pudo calcular el cupo de producción', fecha, error);
    return NextResponse.json(
      { ok: false, error: mensajeCupoNoVerificado(fecha) },
      { status: 503, headers: SIN_CACHE }
    );
  }
}
