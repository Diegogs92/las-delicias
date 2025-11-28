import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const REPORTS_BUCKET = 'reportes-diarios';

export interface Movimiento {
  fecha: string;
  tipo: 'Sena' | 'Saldo';
  pedido: string;
  cliente: string;
  telefono: string;
  monto: number;
  medio: string;
  totalPedido: number;
  sena: number;
  saldoTotal: number;
  estadoPago: string;
  estadoPedido: string;
  fechaRetiro: string | null;
  horaRetiro: string | null;
  creadoEn: string;
  registradoPor: string;
  entregadoPor: string;
  sandwiches?: Array<{
    variedad: string;
    cantidad: number;
    precio_unitario: number;
    tipo_pan: string | null;
  }>;
}

type SupabaseAdmin = ReturnType<typeof createClient<Database>>;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const assertSupabaseConfigured = () => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase service role no configurado');
  }
};

const getSupabaseAdmin = (): SupabaseAdmin => {
  assertSupabaseConfigured();
  return createClient<Database>(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
};

export const normalizeDate = (value?: string | null) => {
  if (value && dateRegex.test(value)) return value;
  return new Date().toISOString().split('T')[0];
};

const escapeCsv = (raw: string | number | null | undefined) => {
  const value = raw === null || raw === undefined ? '' : String(raw);
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
};

export const fetchMovimientos = async (date: string) => {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('pedidos')
    .select(
      `
        id,
        codigo,
        precio_total,
        sena,
        fecha_pago_sena,
        fecha_pago_saldo,
        medio_pago_sena,
        medio_pago_saldo,
        saldo_restante_pagado,
        estado_pago,
        estado_pedido,
        fecha_retiro,
        hora_retiro,
        created_at,
        cliente:clientes (
          apellido_nombre,
          telefono
        ),
        empleado_toma_pedido:empleados!empleado_toma_pedido_id (
          nombre,
          usuario
        ),
        empleado_entrega_pedido:empleados!empleado_entrega_pedido_id (
          nombre,
          usuario
        ),
        sandwiches (
          variedad,
          cantidad,
          precio_unitario,
          tipo_pan
        )
      `
    )
    .or(`fecha_pago_sena.eq.${date},fecha_pago_saldo.eq.${date}`)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  const rows: Movimiento[] = [];

  data?.forEach((pedido: any) => {
    const clienteData = Array.isArray(pedido.cliente) ? pedido.cliente[0] : pedido.cliente;
    const clienteNombre = clienteData?.apellido_nombre ?? 'Sin nombre';
    const telefono = clienteData?.telefono ?? '';
    const codigo = pedido.codigo || `#${String(pedido.id ?? '').slice(0, 8)}`;
    const total = Number(pedido.precio_total ?? 0);
    const sena = Number(pedido.sena ?? 0);
    const saldoTotal = Math.max(total - sena, 0);
    const tomaData = Array.isArray(pedido.empleado_toma_pedido)
      ? pedido.empleado_toma_pedido[0]
      : pedido.empleado_toma_pedido;
    const entregaData = Array.isArray(pedido.empleado_entrega_pedido)
      ? pedido.empleado_entrega_pedido[0]
      : pedido.empleado_entrega_pedido;
    const registradoPor = tomaData?.usuario || tomaData?.nombre || 'No asignado';
    const entregadoPor = entregaData?.usuario || entregaData?.nombre || 'No asignado';

    const sandwiches = Array.isArray(pedido.sandwiches)
      ? pedido.sandwiches.map((s: any) => ({
          variedad: s.variedad || 'Sandwich',
          cantidad: Number(s.cantidad ?? 0),
          precio_unitario: Number(s.precio_unitario ?? 0),
          tipo_pan: s.tipo_pan,
        }))
      : [];

    if (pedido.fecha_pago_sena === date && sena > 0) {
      rows.push({
        fecha: pedido.fecha_pago_sena,
        tipo: 'Sena',
        pedido: codigo,
        cliente: clienteNombre,
        telefono,
        monto: sena,
        medio: pedido.medio_pago_sena ?? 'Sin medio',
        totalPedido: total,
        sena,
        saldoTotal,
        estadoPago: pedido.estado_pago ?? '',
        estadoPedido: pedido.estado_pedido ?? '',
        fechaRetiro: pedido.fecha_retiro ?? null,
        horaRetiro: pedido.hora_retiro ?? null,
        creadoEn: pedido.created_at,
        registradoPor,
        entregadoPor,
        sandwiches,
      });
    }

    if (pedido.saldo_restante_pagado && pedido.fecha_pago_saldo === date) {
      rows.push({
        fecha: pedido.fecha_pago_saldo,
        tipo: 'Saldo',
        pedido: codigo,
        cliente: clienteNombre,
        telefono,
        monto: saldoTotal,
        medio: pedido.medio_pago_saldo ?? 'Sin medio',
        totalPedido: total,
        sena,
        saldoTotal,
        estadoPago: pedido.estado_pago ?? '',
        estadoPedido: pedido.estado_pedido ?? '',
        fechaRetiro: pedido.fecha_retiro ?? null,
        horaRetiro: pedido.hora_retiro ?? null,
        creadoEn: pedido.created_at,
        registradoPor,
        entregadoPor,
        sandwiches,
      });
    }
  });

  return { rows, pedidosConsultados: data?.length ?? 0 };
};

export const movimientosToCsv = (rows: Movimiento[], date: string) => {
  const header = [
    'Fecha movimiento',
    'Tipo',
    'Pedido',
    'Cliente',
    'Telefono',
    'Monto',
    'Medio de pago',
    'Total pedido',
    'Sena',
    'Saldo total',
    'Estado pago',
    'Estado pedido',
    'Registrado por (usuario)',
    'Entregado por (usuario)',
    'Fecha retiro',
    'Hora retiro',
    'Pedido creado en',
    'Generado para fecha',
  ];

  const lines = rows.map((row) =>
    [
      escapeCsv(row.fecha),
      escapeCsv(row.tipo),
      escapeCsv(row.pedido),
      escapeCsv(row.cliente),
      escapeCsv(row.telefono),
      escapeCsv(row.monto.toFixed(2)),
      escapeCsv(row.medio),
      escapeCsv(row.totalPedido.toFixed(2)),
      escapeCsv(row.sena.toFixed(2)),
      escapeCsv(row.saldoTotal.toFixed(2)),
      escapeCsv(row.estadoPago),
      escapeCsv(row.estadoPedido),
      escapeCsv(row.registradoPor),
      escapeCsv(row.entregadoPor),
      escapeCsv(row.fechaRetiro ?? ''),
      escapeCsv(row.horaRetiro ?? ''),
      escapeCsv(row.creadoEn),
      escapeCsv(date),
    ].join(',')
  );

  const csvBody = [header.map(escapeCsv).join(','), ...lines].join('\n');
  // BOM helps Excel/open office detect UTF-8
  return `\ufeff${csvBody}`;
};

const ensureBucket = async (supabase: SupabaseAdmin) => {
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((bucket) => bucket.name === REPORTS_BUCKET);
  if (exists) return;
  await supabase.storage.createBucket(REPORTS_BUCKET, { public: false });
};

export const uploadMovimientosCsv = async (date: string, csv: string) => {
  const supabase = getSupabaseAdmin();
  await ensureBucket(supabase);

  const path = `movimientos/movimientos-${date}.csv`;
  const { error: uploadError } = await supabase.storage
    .from(REPORTS_BUCKET)
    .upload(path, Buffer.from(csv, 'utf-8'), {
      contentType: 'text/csv; charset=utf-8',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: signed, error: signedError } = await supabase.storage
    .from(REPORTS_BUCKET)
    .createSignedUrl(path, 60 * 60 * 24 * 30); // 30 dias

  return {
    path,
    signedUrl: signed?.signedUrl ?? null,
    signedError: signedError?.message ?? null,
  };
};

export const downloadStoredMovimientos = async (date: string) => {
  const supabase = getSupabaseAdmin();
  const path = `movimientos/movimientos-${date}.csv`;

  const { data, error } = await supabase.storage.from(REPORTS_BUCKET).download(path);
  if (error || !data) return null;

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
};

export const generateMovimientosReport = async (date: string, persist = false) => {
  const targetDate = normalizeDate(date);
  const { rows, pedidosConsultados } = await fetchMovimientos(targetDate);
  const csv = movimientosToCsv(rows, targetDate);

  let storedPath: string | null = null;
  let signedUrl: string | null = null;

  if (persist) {
    const uploadResult = await uploadMovimientosCsv(targetDate, csv);
    storedPath = uploadResult.path;
    signedUrl = uploadResult.signedUrl;
  }

  return {
    date: targetDate,
    rows,
    csv,
    pedidosConsultados,
    storedPath,
    signedUrl,
  };
};
