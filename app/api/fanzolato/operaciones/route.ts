import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { debeFacturar } from '@/lib/arca/decision';

export const dynamic = 'force-dynamic';

const supabaseAdmin =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
    : null;

// GET /api/fanzolato/operaciones?fecha=YYYY-MM-DD — lista operaciones del día
export async function GET(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const fecha = searchParams.get('fecha');

  let query = (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .select('*')
    .order('created_at', { ascending: false });

  if (fecha) {
    const start = new Date(`${fecha}T00:00:00-03:00`).toISOString();
    const end   = new Date(`${fecha}T23:59:59.999-03:00`).toISOString();
    query = query.gte('created_at', start).lte('created_at', end);
  } else {
    query = query.limit(200);
  }

  const { data, error } = await query;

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

  const {
    tipo, subtipo, medio, medio2, turno, usuario,
    importe, importe2, importe_redondeado, notas,
    items,          // ventas multi-producto
    producto_id, producto_nombre, cantidad, // legado / egresos
  } = body;

  if (!tipo || !subtipo || !medio || !turno || !usuario) {
    return NextResponse.json({ error: 'Faltan campos obligatorios.' }, { status: 400 });
  }
  if (Number(importe) <= 0 || Number.isNaN(Number(importe))) {
    return NextResponse.json({ error: 'Importe debe ser mayor a 0.' }, { status: 400 });
  }

  const payload: Record<string, unknown> = {
    tipo,
    subtipo,
    medio,
    medio2:          medio2  || null,
    turno,
    usuario,
    importe:             Number(importe),
    importe2:            importe2 != null ? Number(importe2) : null,
    importe_redondeado:  importe_redondeado != null ? Number(importe_redondeado) : null,
    notas:           notas   || null,
    items:           items   ?? null,
    producto_id:     producto_id     ?? null,
    producto_nombre: producto_nombre ?? null,
    cantidad:        cantidad != null ? Number(cantidad) : null,
  };

  const { data, error } = await (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .insert([payload])
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
  }

  // Facturación electrónica ARCA — solo ventas (ingresos)
  if (tipo === 'ingreso' && data?.id) {
    const importeEfectivo = Number(data.importe_redondeado ?? data.importe);
    const fechaCbte = new Date().toISOString().slice(0, 10);

    try {
      const facturar = await debeFacturar(medio, importeEfectivo, fechaCbte);
      if (facturar) {
        // Fire-and-forget: no bloqueamos la respuesta al usuario
        fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? ''}/api/fanzolato/facturas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            operacion_id:  data.id,
            importe_total: importeEfectivo,
            medio_pago:    medio,
          }),
        }).catch((e) => console.error('[ARCA] Error al emitir factura:', e));
      }
    } catch (e) {
      // La facturación no debe romper el flujo de la venta
      console.error('[ARCA] Error en decisión de facturación:', e);
    }
  }

  return NextResponse.json(data, { status: 201 });
}

// PATCH /api/fanzolato/operaciones?id=<uuid> — actualiza campos editables
export async function PATCH(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'ID requerido.' }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Body inválido.' }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};

  if ('importe_redondeado' in body)
    patch.importe_redondeado = body.importe_redondeado === '' ? null : Number(body.importe_redondeado);
  if ('importe' in body && body.importe != null)
    patch.importe = Number(body.importe);
  if ('medio' in body)    patch.medio  = body.medio;
  if ('medio2' in body)   patch.medio2 = body.medio2 || null;
  if ('turno' in body)    patch.turno  = body.turno;
  if ('notas' in body)    patch.notas  = body.notas  || null;
  if ('usuario' in body)  patch.usuario = body.usuario;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Ningún campo para actualizar.' }, { status: 400 });
  }

  const { data, error } = await (supabaseAdmin as any)
    .from('fanzolato_operaciones')
    .update(patch)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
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
