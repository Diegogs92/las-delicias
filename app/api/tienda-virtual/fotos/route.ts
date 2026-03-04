import { promises as fs } from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);

export async function GET() {
  try {
    const fotosDir = path.resolve(process.cwd(), 'fotos');
    const entries = await fs.readdir(fotosDir, { withFileTypes: true });
    const photos = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }))
      .map((name) => ({
        name,
        url: `/api/tienda-virtual/fotos/${encodeURIComponent(name)}`,
      }));

    return NextResponse.json({ ok: true, photos });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo listar la carpeta de fotos.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
