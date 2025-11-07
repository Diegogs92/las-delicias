import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import PDFDocument from 'pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      })
    : null;

const LOGO_PATH = path.join(process.cwd(), 'public', 'logo-las-delicias.svg');
let cachedLogoSvg: string | null = null;

const getLogoSvg = () => {
  if (cachedLogoSvg) return cachedLogoSvg;
  try {
    cachedLogoSvg = readFileSync(LOGO_PATH, 'utf-8');
  } catch (error) {
    console.warn('No se pudo cargar el logo SVG para el PDF de pedidos.', error);
    cachedLogoSvg = null;
  }
  return cachedLogoSvg;
};

const generatePedidoPdf = (pedido: Pedido) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const logoSvg = getLogoSvg();

    if (logoSvg) {
      SVGtoPDF(doc, logoSvg, doc.page.margins.left, doc.y, { width: 140 });
      doc.moveDown(0.5);
    }

    const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
    const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente';
    const fechaRetiro = pedido.fecha_retiro
      ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : 'Sin fecha';
    const horaRetiro = formatHoraRetiroDisplay(pedido.hora_retiro) || 'Sin horario';
    const totalSandwiches = sandwiches.reduce(
      (sum: number, current: Sandwich) => sum + Number(current.cantidad ?? 0),
      0
    );

    doc.fillColor('#d97706').fontSize(22).text('Comanda - Las Delicias');
    doc.moveDown(0.35);
    doc.fillColor('#4b5563').fontSize(12).text(`Cliente: ${nombreCliente}`);
    doc.fillColor('#4b5563').text(`Retiro: ${fechaRetiro} · ${horaRetiro}`);
    doc.fillColor('#4b5563').text(`Total: ${totalSandwiches} sandwiches`);
    doc.fillColor('#4b5563').text(`Emitido: ${new Date().toLocaleDateString('es-AR')}`);

    doc.moveDown(1);
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#111827').text('Cant.   Descripción');
    doc.moveDown(0.2);
    doc.font('Helvetica').fontSize(12).fillColor('#1f2937');

    if (sandwiches.length > 0) {
      sandwiches.forEach((sandwich: any) => {
        const cantidad = Number(sandwich.cantidad ?? 0);
        const descripcion = [
          sandwich.variedad ?? 'Sandwich',
          sandwich.tipo_pan ? `(Pan: ${sandwich.tipo_pan})` : '',
        ]
          .filter(Boolean)
          .join(' ');

        doc.text(`${cantidad}   ${descripcion}`);
      });
    } else {
      doc.text(`0   Sin variedades registradas`);
    }

    doc.end();
  });

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: 'Supabase no está configurado. Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.' },
      { status: 500 }
    );
  }
  const { id } = await context.params;

  if (!id) {
    return NextResponse.json({ error: 'ID de pedido inválido.' }, { status: 400 });
  }

  const { data: pedidoData, error: pedidoError } = await supabaseAdmin
    .from('pedidos')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (pedidoError || !pedidoData) {
    return NextResponse.json({ error: 'Pedido no encontrado.' }, { status: 404 });
  }

  const [clienteResult, sandwichesResult] = await Promise.all([
    pedidoData.cliente_id
      ? supabaseAdmin
          .from('clientes')
          .select('*')
          .eq('id', pedidoData.cliente_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabaseAdmin.from('sandwiches').select('*').eq('pedido_id', id),
  ]);

  if (clienteResult.error) {
    return NextResponse.json({ error: 'No fue posible obtener el cliente del pedido.' }, { status: 500 });
  }

  if (sandwichesResult.error) {
    return NextResponse.json({ error: 'No fue posible obtener el detalle del pedido.' }, { status: 500 });
  }

  const pedidoCompleto: Pedido = {
    ...(pedidoData as Pedido),
    cliente: clienteResult.data ?? undefined,
    sandwiches: sandwichesResult.data ?? [],
  };

  const pdfBuffer = await generatePedidoPdf(pedidoCompleto);
  const filename = `pedido-${pedidoCompleto.codigo ?? pedidoCompleto.id}.pdf`;

  return new NextResponse(pdfBuffer as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Content-Length': String(pdfBuffer.length),
      'Cache-Control': 'public, max-age=60',
    },
  });
}
