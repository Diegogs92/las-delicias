import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const web3formsAccessKey = process.env.WEB3FORMS_ACCESS_KEY;

const supabaseAdmin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient<Database>(supabaseUrl, supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: 'Configuración de Supabase faltante.' },
      { status: 500 }
    );
  }

  const body = await request.json().catch(() => null);
  const mensaje = typeof body?.mensaje === 'string' ? body.mensaje.trim() : '';

  if (!mensaje) {
    return NextResponse.json({ error: 'Mensaje requerido.' }, { status: 400 });
  }

  const payload: Database['public']['Tables']['comentarios']['Insert'] = {
    mensaje,
    autor_nombre: typeof body?.autor_nombre === 'string' ? body.autor_nombre.trim() || null : null,
    autor_usuario: typeof body?.autor_usuario === 'string' ? body.autor_usuario.trim() || null : null,
  };

  // Cast necesario por discrepancia de tipos en build (schema cache).
  const { error } = await supabaseAdmin.from('comentarios' as any).insert([payload] as any);

  if (error) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  if (!web3formsAccessKey) {
    return NextResponse.json(
      { error: 'Configuración de Web3Forms faltante.' },
      { status: 500 }
    );
  }

  const emailPayload = {
    access_key: web3formsAccessKey,
    subject: 'Nuevo comentario - Las Delicias',
    from_name: payload.autor_nombre ?? 'Usuario Las Delicias',
    name: payload.autor_nombre ?? 'Usuario Las Delicias',
    email: 'no-reply@lasdelicias.app',
    message: payload.mensaje,
    autor_usuario: payload.autor_usuario ?? 'N/D',
    page: request.headers.get('referer') ?? 'N/D',
  };

  const emailResponse = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(emailPayload),
  });

  if (!emailResponse.ok) {
    const errorText = await emailResponse.text().catch(() => '');
    let errorBody: unknown = null;
    if (errorText) {
      try {
        errorBody = JSON.parse(errorText);
      } catch {
        errorBody = errorText;
      }
    }
    console.error('Web3Forms error:', emailResponse.status, errorBody);
    return NextResponse.json(
      {
        error: 'No se pudo enviar el email del comentario.',
        status: emailResponse.status,
        details: errorBody,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
