import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseAdmin =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
    : null;

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * La devolución a Casa Central es del DÍA, no de un remito: el camión pasa una
 * vez y se lleva todo lo que sobró, sin importar en qué remito había entrado.
 *
 * Por eso acá se recibe la fecha y un total devuelto POR PRODUCTO, y el reparto
 * entre las líneas de los distintos remitos del día lo resuelve el servidor.
 */

// POST /api/fanzolato/remitos/devolucion
// Body: { fecha, usuario, notas?, items: [{ producto_nombre, cantidad_devuelta }] }
export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Body inválido.' }, { status: 400 });

  const { fecha, usuario, notas } = body;
  const items = (body.items ?? []) as { producto_nombre: string; cantidad_devuelta: number | string }[];

  if (!fecha || !usuario) {
    return NextResponse.json({ error: 'Faltan fecha o usuario.' }, { status: 400 });
  }

  // Remitos del día con sus líneas
  const { data: remitos, error: errRemitos } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select('*, items:fanzolato_remito_items(*)')
    .eq('fecha', fecha)
    .order('created_at', { ascending: true });

  if (errRemitos) return NextResponse.json({ error: errRemitos.message }, { status: 500 });
  if (!remitos || remitos.length === 0) {
    return NextResponse.json({ error: 'No hay remitos registrados en esa fecha.' }, { status: 404 });
  }

  // Todas las líneas del día, en orden de llegada, agrupadas por producto
  const lineasPorProducto = new Map<string, any[]>();
  for (const remito of remitos as any[]) {
    for (const linea of (remito.items ?? []) as any[]) {
      const lista = lineasPorProducto.get(linea.producto_nombre) ?? [];
      lista.push(linea);
      lineasPorProducto.set(linea.producto_nombre, lista);
    }
  }

  // Validar contra el total recibido del día antes de escribir nada
  for (const it of items) {
    const nombre = it.producto_nombre?.trim();
    if (!nombre) continue;

    const lineas = lineasPorProducto.get(nombre);
    if (!lineas) {
      return NextResponse.json(
        { error: `"${nombre}" no figura en los remitos de ese día.` },
        { status: 400 }
      );
    }

    const devuelta = num(it.cantidad_devuelta);
    if (devuelta < 0) {
      return NextResponse.json(
        { error: `La cantidad devuelta de "${nombre}" no puede ser negativa.` },
        { status: 400 }
      );
    }

    const recibidoDia = lineas.reduce((s, l) => s + num(l.cantidad_recibida), 0);
    if (devuelta > recibidoDia) {
      return NextResponse.json(
        { error: `No se puede devolver más de lo recibido en "${nombre}" (llegaron ${recibidoDia}).` },
        { status: 400 }
      );
    }
  }

  // Tomar la fecha. La PK hace de candado: si otra persona la cargó primero,
  // este insert falla y nadie escribió cantidades todavía.
  const { error: errDia } = await (supabaseAdmin as any)
    .from('fanzolato_devoluciones_dia')
    .insert([{ fecha, usuario, notas: notas?.trim() || null }]);

  if (errDia) {
    if (errDia.code === '23505') {
      return NextResponse.json(
        {
          error: 'La devolución de este día ya fue registrada. Se carga una sola vez por día.',
          code:  'devolucion_ya_registrada',
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: errDia.message }, { status: 500 });
  }

  const deshacerDia = async () => {
    await (supabaseAdmin as any).from('fanzolato_devoluciones_dia').delete().eq('fecha', fecha);
  };

  // Repartir lo devuelto entre las líneas del día, llenando cada una hasta su tope
  const actualizaciones: { id: string; cantidad_devuelta: number }[] = [];

  for (const [nombre, lineas] of lineasPorProducto) {
    const pedido = items.find((it) => it.producto_nombre?.trim() === nombre);
    let restante = pedido ? num(pedido.cantidad_devuelta) : 0;

    for (const linea of lineas) {
      const tope    = num(linea.cantidad_recibida);
      const asignar = Math.min(restante, tope);
      restante -= asignar;

      if (asignar !== num(linea.cantidad_devuelta)) {
        actualizaciones.push({ id: linea.id, cantidad_devuelta: asignar });
      }
    }
  }

  for (const upd of actualizaciones) {
    const { error } = await (supabaseAdmin as any)
      .from('fanzolato_remito_items')
      .update({ cantidad_devuelta: upd.cantidad_devuelta })
      .eq('id', upd.id);

    if (error) {
      await deshacerDia();
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  // Cerrar todos los remitos del día
  const { error: errCierre } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .update({
      estado:             'cerrado',
      usuario_devolucion: usuario,
      devuelto_at:        new Date().toISOString(),
    })
    .eq('fecha', fecha);

  if (errCierre) {
    await deshacerDia();
    return NextResponse.json({ error: errCierre.message }, { status: 500 });
  }

  const { data: full } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select('*, items:fanzolato_remito_items(*)')
    .eq('fecha', fecha)
    .order('created_at', { ascending: true });

  return NextResponse.json({ fecha, remitos: full ?? [] }, { status: 201 });
}

// DELETE /api/fanzolato/remitos/devolucion?fecha=YYYY-MM-DD
// Deshace la devolución del día para poder corregirla (solo admin desde la UI):
// libera la fecha, reabre los remitos y pone las cantidades devueltas en cero.
export async function DELETE(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const fecha = searchParams.get('fecha');
  if (!fecha) return NextResponse.json({ error: 'Fecha requerida.' }, { status: 400 });

  const { data: remitos } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .select('id')
    .eq('fecha', fecha);

  const ids = ((remitos ?? []) as { id: string }[]).map((r) => r.id);

  if (ids.length > 0) {
    const { error: errItems } = await (supabaseAdmin as any)
      .from('fanzolato_remito_items')
      .update({ cantidad_devuelta: 0 })
      .in('remito_id', ids);
    if (errItems) return NextResponse.json({ error: errItems.message }, { status: 500 });
  }

  const { error: errRemitos } = await (supabaseAdmin as any)
    .from('fanzolato_remitos')
    .update({ estado: 'abierto', usuario_devolucion: null, devuelto_at: null })
    .eq('fecha', fecha);
  if (errRemitos) return NextResponse.json({ error: errRemitos.message }, { status: 500 });

  const { error: errDia } = await (supabaseAdmin as any)
    .from('fanzolato_devoluciones_dia')
    .delete()
    .eq('fecha', fecha);
  if (errDia) return NextResponse.json({ error: errDia.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
