import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import type { FanzolotoOperacionInsert } from '@/types/database';

export const dynamic = 'force-dynamic';

const supabaseAdmin =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
    : null;

// GET /api/fanzolato/operaciones — lista operaciones (últimas 200)
export async function GET() {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { data, error } = await (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

// POST /api/fanzolato/operaciones — crea una operación
export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Body inválido.' }, { status: 400 });
  }

  const { tipo, subtipo, medio, turno, usuario, producto_id, producto_nombre, cantidad, importe, notas } = body;

  // Validaciones básicas server-side
  if (!tipo || !subtipo || !medio || !turno || !usuario) {
    return NextResponse.json({ error: 'Faltan campos obligatorios.' }, { status: 400 });
  }
  if (!Number.isInteger(Number(cantidad)) || Number(cantidad) <= 0) {
    return NextResponse.json({ error: 'Cantidad debe ser un entero positivo.' }, { status: 400 });
  }
  if (Number(importe) <= 0) {
    return NextResponse.json({ error: 'Importe debe ser mayor a 0.' }, { status: 400 });
  }

  const payload: FanzolotoOperacionInsert = {
    tipo,
    subtipo,
    medio,
    turno,
    usuario,
    producto_id: producto_id ?? null,
    producto_nombre: producto_nombre ?? null,
    cantidad: Number(cantidad),
    importe: Number(importe),
    notas: notas || null,
  };

  const { data, error } = await (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .insert([payload])
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}

// DELETE /api/fanzolato/operaciones?id=<uuid> — elimina una operación
export async function DELETE(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'ID requerido.' }, { status: 400 });
  }

  const { error } = await (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
