import { promises as fs } from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const safeName = path.basename(decodedName);
    if (!safeName || safeName !== decodedName) {
      return NextResponse.json({ ok: false, error: 'Nombre de archivo invalido.' }, { status: 400 });
    }

    const fotosDir = path.resolve(process.cwd(), 'fotos');
    const filePath = path.join(fotosDir, safeName);
    const extension = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXTENSION[extension] || 'application/octet-stream';
    const file = await fs.readFile(filePath);

    return new NextResponse(file as unknown as BodyInit, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'ENOENT') {
      return NextResponse.json({ ok: false, error: 'Imagen no encontrada.' }, { status: 404 });
    }
    const message = error instanceof Error ? error.message : 'No se pudo cargar la imagen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
