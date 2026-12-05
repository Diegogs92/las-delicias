import { NextResponse } from 'next/server';
import { borrarCookieSesion } from '@/lib/server/sesion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  return borrarCookieSesion(NextResponse.json({ ok: true }));
}
