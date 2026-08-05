import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import PDFDocument from 'pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatearFechaAR, hoyIsoLocal } from '@/lib/fechas';
import { getSeasonalLogo } from '@/lib/seasonalAssets';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      })
    : null;

type PdfDoc = InstanceType<typeof PDFDocument>;

const LOGO_PATH = path.join(process.cwd(), 'public', getSeasonalLogo().replace(/^\//, ''));
const fontRegularPath = path.join(process.cwd(), 'public', 'OpenSans-Regular.ttf');
const fontBoldPath = path.join(process.cwd(), 'public', 'OpenSans-SemiBold.ttf');

let cachedLogoSvg: string | null = null;
let cachedRegular: Buffer | null = null;
let cachedBold: Buffer | null = null;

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

const registerFonts = (doc: PdfDoc) => {
  try {
    if (!cachedRegular) {
      cachedRegular = readFileSync(fontRegularPath);
    }
    if (!cachedBold) {
      cachedBold = readFileSync(fontBoldPath);
    }
    doc.registerFont('Report-Regular', cachedRegular);
    doc.registerFont('Report-Bold', cachedBold);
  } catch (error) {
    console.warn('No se pudieron registrar las fuentes personalizadas para el PDF de pedidos.', error);
  }
};

const generatePedidoPdf = (pedido: Pedido) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    registerFonts(doc);

    const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
    const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente';
    const displayCodigo = pedido.codigo || `#${pedido.id.substring(0, 8)}`;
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

    // Número de pedido grande arriba a la izquierda
    doc.fillColor('#d97706').fontSize(28).font('Report-Bold').text(displayCodigo, 48, 48);
    doc.moveDown(0.5);

    // Logo centrado
    const logoSvg = getLogoSvg();
    if (logoSvg) {
      const logoWidth = 160;
      const pageWidth = doc.page.width;
      const logoX = (pageWidth - logoWidth) / 2;
      SVGtoPDF(doc, logoSvg, logoX, doc.y + 10, { width: logoWidth });
      doc.moveDown(4);
    }

    doc.moveDown(1);
    doc.font('Report-Regular').fillColor('#6b4423').fontSize(12).text('Cliente: ', { continued: true });
    doc.fillColor('#4b5563').text(nombreCliente);

    doc.fillColor('#6b4423').text('Retiro: ', { continued: true });
    doc.fillColor('#4b5563').text(`${fechaRetiro} · ${horaRetiro}`);

    doc.fillColor('#d97706').text('Total: ', { continued: true });
    doc.fillColor('#4b5563').text(`${totalSandwiches} sandwiches`);

    doc.fillColor('#6b4423').text('Emitido: ', { continued: true });
    // Este PDF se genera en el servidor, que corre en UTC: sin fijar la zona,
    // los pedidos impresos despues de las 21 hs salian fechados al dia siguiente.
    doc.fillColor('#4b5563').text(formatearFechaAR(hoyIsoLocal()));

    doc.moveDown(1.2);
    doc.font('Report-Bold').fontSize(13).fillColor('#ea580c').text('Detalle de sandwiches');
    doc.moveDown(0.5);

    if (sandwiches.length > 0) {
      sandwiches.forEach((sandwich: any) => {
        const cantidad = Number(sandwich.cantidad ?? 0);
        const precioUnitario = Number(sandwich.precio_unitario ?? 0);
        const subtotal = cantidad * precioUnitario;

        const descripcion = [
          sandwich.variedad ?? 'Sandwich',
          sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' ? `(Pan: ${sandwich.tipo_pan})` : '',
        ]
          .filter(Boolean)
          .join(' ');

        // Línea principal: cantidad y descripción
        doc.font('Report-Regular').fontSize(11).fillColor('#1f2937');
        doc.text(`${cantidad} × ${descripcion}`, { continued: false });

        // Línea de precio si existe
        if (precioUnitario > 0) {
          const formatCurrency = (value: number) =>
            new Intl.NumberFormat('es-AR', {
              style: 'currency',
              currency: 'ARS',
              minimumFractionDigits: 2,
            }).format(value);

          doc.font('Report-Regular').fontSize(10).fillColor('#6b7280');
          doc.text(`   ${formatCurrency(precioUnitario)} c/u = ${formatCurrency(subtotal)}`, {
            continued: false,
          });
        }

        doc.moveDown(0.3);
      });
    } else {
      doc.font('Report-Regular').fontSize(12).fillColor('#1f2937');
      doc.text(`Sin variedades registradas`);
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
