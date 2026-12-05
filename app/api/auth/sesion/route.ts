import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const sesion = requerirSesion(request);
  if (sesion instanceof NextResponse) return sesion;
  return NextResponse.json({ ok: true, session: sesion });
}
