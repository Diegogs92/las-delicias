import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { hoyIsoLocal } from '@/lib/fechas';

export const dynamic = 'force-dynamic';

const supabaseAdmin =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
    : null;

type ItemBody = {
  producto_id?:       string | null;
  producto_nombre:    string;
  categoria?:         string | null;
  unidad?:            string | null;
  cantidad_recibida?: number | string | null;
  cantidad_devuelta?: number | string | null;
  precio_unitario?:   number | string | null;
};

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const SELECT_FULL = '*, items:fanzolato_remito_items(*)';

// GET /api/fanzolato/remitos?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
// GET /api/fanzolato/remitos?fecha=YYYY-MM-DD
export async function GET(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const fecha = searchParams.get('fecha');
  const desde = searchParams.get('desde');
  const hasta = searchParams.get('hasta');

  let query = (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select(SELECT_FULL)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false });

  if (fecha) {
    query = query.eq('fecha', fecha);
  } else if (desde && hasta) {
    query = query.gte('fecha', desde).lte('fecha', hasta);
  } else {
    query = query.limit(50);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Orden estable de las líneas dentro de cada remito
  for (const remito of (data ?? []) as any[]) {
    remito.items = (remito.items ?? []).sort((a: any, b: any) =>
      String(a.producto_nombre).localeCompare(String(b.producto_nombre), 'es')
    );
  }

  return NextResponse.json(data);
}

// POST /api/fanzolato/remitos — crea el remito con lo RECIBIDO (queda 'abierto')
export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Body inválido.' }, { status: 400 });

  const { fecha, turno, usuario, notas } = body;
  const items = (body.items ?? []) as ItemBody[];

  if (!turno || !usuario) {
    return NextResponse.json({ error: 'Faltan turno o usuario.' }, { status: 400 });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'El remito debe tener al menos un producto.' }, { status: 400 });
  }
  if (items.some((it) => !it.producto_nombre?.trim())) {
    return NextResponse.json({ error: 'Hay líneas sin producto.' }, { status: 400 });
  }
  if (items.some((it) => num(it.cantidad_recibida) <= 0)) {
    return NextResponse.json({ error: 'Todas las cantidades recibidas deben ser mayores a 0.' }, { status: 400 });
  }

  const { data: remito, error: errRemito } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .insert([{
      fecha:             fecha ?? hoyIsoLocal(),
      turno,
      estado:            'abierto',
      usuario_recepcion: usuario,
      notas:             notas?.trim() || null,
    }])
    .select()
    .single();

  if (errRemito) return NextResponse.json({ error: errRemito.message }, { status: 500 });

  const payloadItems = items.map((it) => ({
    remito_id:         remito.id,
    producto_id:       it.producto_id ?? null,
    producto_nombre:   it.producto_nombre.trim(),
    categoria:         it.categoria ?? null,
    unidad:            it.unidad || 'u',
    cantidad_recibida: num(it.cantidad_recibida),
    cantidad_devuelta: 0,
    precio_unitario:   num(it.precio_unitario),
  }));

  const { error: errItems } = await (supabaseAdmin as any)
    .from('fanzolato_remito_items')
    .insert(payloadItems);

  if (errItems) {
    // Un remito sin líneas no sirve para nada: lo revertimos.
    await (supabaseAdmin as any).from('fanzolato_remitos').delete().eq('id', remito.id);
    return NextResponse.json({ error: errItems.message }, { status: 500 });
  }

  const { data: full } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select(SELECT_FULL)
    .eq('id', remito.id)
    .single();

  return NextResponse.json(full ?? remito, { status: 201 });
}

// PATCH /api/fanzolato/remitos?id=<uuid>
// Segunda etapa: la devolución del día. Es un acto único: al guardarla el remito
// queda cerrado, y ningún otro remito de esa misma fecha puede registrar otra
// (el camión de Casa Central pasa una sola vez). Reabrir libera la fecha.
// Body: { usuario?, notas?, turno?, estado?, items?: [{ id, cantidad_devuelta }], nuevos?: ItemBody[] }
export async function PATCH(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'ID requerido.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Body inválido.' }, { status: 400 });

  const { data: actual, error: errActual } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select(SELECT_FULL)
    .eq('id', id)
    .single();

  if (errActual || !actual) {
    return NextResponse.json({ error: 'Remito no encontrado.' }, { status: 404 });
  }

  const itemsActuales = new Map<string, any>(
    ((actual.items ?? []) as any[]).map((it) => [it.id, it])
  );

  const items  = (body.items ?? []) as { id: string; cantidad_devuelta: number | string }[];
  const nuevos = (body.nuevos ?? []) as ItemBody[];

  // Cargar devolución es un acto único por fecha: si otro remito del mismo día
  // ya la registró, este no puede. El índice parcial lo garantiza en la base;
  // acá lo chequeamos antes para devolver un mensaje entendible.
  const registraDevolucion =
    (Array.isArray(items) && items.length > 0) ||
    (Array.isArray(nuevos) && nuevos.length > 0);

  if (registraDevolucion && !actual.devuelto_at) {
    const { data: yaDevuelto } = await (supabaseAdmin as any)
      .from('fanzolato_remitos')
      .select('id, turno')
      .eq('fecha', actual.fecha)
      .not('devuelto_at', 'is', null)
      .neq('id', id)
      .maybeSingle();

    if (yaDevuelto) {
      return NextResponse.json(
        {
          error: `La devolución de este día ya se registró en el remito del turno ${yaDevuelto.turno}. Se carga una sola vez por día.`,
          code:  'devolucion_ya_registrada',
        },
        { status: 409 }
      );
    }
  }

  // Líneas nuevas cargadas recién en la devolución
  // (mercadería que no figuraba en la recepción original)
  if (Array.isArray(nuevos) && nuevos.length > 0) {
    const payloadNuevos = nuevos
      .filter((it) => it.producto_nombre?.trim())
      .map((it) => ({
        remito_id:         id,
        producto_id:       it.producto_id ?? null,
        producto_nombre:   it.producto_nombre.trim(),
        categoria:         it.categoria ?? null,
        unidad:            it.unidad || 'u',
        cantidad_recibida: num(it.cantidad_recibida),
        cantidad_devuelta: num(it.cantidad_devuelta),
        precio_unitario:   num(it.precio_unitario),
      }));

    if (payloadNuevos.length > 0) {
      const { error } = await (supabaseAdmin as any)
        .from('fanzolato_remito_items')
        .insert(payloadNuevos);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  // Actualización de devoluciones sobre líneas existentes
  if (Array.isArray(items) && items.length > 0) {
    for (const it of items) {
      const linea = itemsActuales.get(it.id);
      if (!linea) {
        return NextResponse.json({ error: 'Una de las líneas no pertenece al remito.' }, { status: 400 });
      }
      const devuelta = num(it.cantidad_devuelta);
      if (devuelta < 0) {
        return NextResponse.json({ error: 'La cantidad devuelta no puede ser negativa.' }, { status: 400 });
      }
      if (devuelta > num(linea.cantidad_recibida)) {
        return NextResponse.json(
          { error: `No se puede devolver más de lo recibido en "${linea.producto_nombre}".` },
          { status: 400 }
        );
      }
    }

    for (const it of items) {
      const { error } = await (supabaseAdmin as any)
        .from('fanzolato_remito_items')
        .update({ cantidad_devuelta: num(it.cantidad_devuelta) })
        .eq('id', it.id)
        .eq('remito_id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const patch: Record<string, unknown> = {};
  if ('notas' in body) patch.notas = body.notas?.trim() || null;
  if ('turno' in body && body.turno) patch.turno = body.turno;

  if (body.estado === 'abierto') {
    // Reapertura (solo admin): libera la fecha para volver a cargar la devolución
    patch.estado             = 'abierto';
    patch.usuario_devolucion = null;
    patch.devuelto_at        = null;
  } else if (registraDevolucion || body.estado === 'cerrado') {
    // Registrar la devolución cierra el remito en el mismo acto
    patch.estado             = 'cerrado';
    patch.usuario_devolucion = body.usuario ?? actual.usuario_devolucion ?? null;
    patch.devuelto_at        = actual.devuelto_at ?? new Date().toISOString();
  }

  if (Object.keys(patch).length > 0) {
    const { error } = await (supabaseAdmin as any)
      .from('fanzolato_remitos')
      .update(patch)
      .eq('id', id);

    if (error) {
      // Violación del índice único parcial: otro remito del día ganó la carrera
      if (error.code === '23505') {
        return NextResponse.json(
          {
            error: 'La devolución de este día ya se registró en otro remito. Se carga una sola vez por día.',
            code:  'devolucion_ya_registrada',
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { data: full } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select(SELECT_FULL)
    .eq('id', id)
    .single();

  return NextResponse.json(full);
}

// DELETE /api/fanzolato/remitos?id=<uuid> — borra el remito y sus líneas (cascade)
export async function DELETE(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'ID requerido.' }, { status: 400 });

  const { error } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .delete()
    .eq('id', id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
