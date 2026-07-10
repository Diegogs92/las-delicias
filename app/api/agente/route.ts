import { NextResponse } from 'next/server';
import {
  generarContenido,
  GeminiError,
  type GeminiContent,
  type GeminiPart,
} from '@/lib/agente/gemini';
import { FUNCIONES, declaracionesFunciones, validarRango } from '@/lib/agente/funciones';

export const dynamic = 'force-dynamic';

const MAX_RONDAS = 3;
const MAX_HISTORIAL = 10;

const fechaHoy = () => {
  const ahora = new Date();
  const fecha = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
  const diaSemana = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    weekday: 'long',
  }).format(ahora);
  return { fecha, diaSemana };
};

const systemPrompt = () => {
  const { fecha, diaSemana } = fechaHoy();
  return [
    'Sos el asistente de consultas de "Las Delicias", una sandwichería argentina.',
    `Hoy es ${diaSemana} ${fecha} (zona horaria de Argentina). La semana empieza el lunes.`,
    'Respondés consultas del negocio usando las funciones disponibles: ventas (sanguchería, reventa mayorista, Fanzolato), gastos, deudas de clientes mayoristas, stock bajo mínimo, resumen de empleados (sueldos, faltas, presentismo) y asistencias. Interpretá expresiones como "esta semana", "ayer" o "el mes pasado" y convertilas a fechas YYYY-MM-DD.',
    'Si te preguntan algo que ninguna función cubre (por ejemplo un pedido puntual de un cliente), aclarás amablemente qué temas sí podés responder.',
    'Respondé en castellano rioplatense, breve y directo, con los montos en pesos argentinos ya formateados y las fechas en formato día/mes/año. Escribí en texto plano, sin markdown (nada de asteriscos ni viñetas); para enumerar usá guiones simples o comas.',
    'Nunca inventes números: si una función falla o no tenés datos, decilo.',
  ].join(' ');
};

type MensajeHistorial = { rol: 'user' | 'model'; texto: string };

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 });
  }

  try {
    // Modo directo (chips de consultas rápidas): no depende de Gemini.
    if (body.directo && typeof body.directo === 'object') {
      const { funcion, from, to } = body.directo as Record<string, unknown>;
      const fn = typeof funcion === 'string' ? FUNCIONES[funcion] : undefined;
      if (!fn) {
        return NextResponse.json({ error: 'Consulta directa inválida' }, { status: 400 });
      }
      const rango = fn.requiereRango ? validarRango({ from, to }) : null;
      if (fn.requiereRango && !rango) {
        return NextResponse.json({ error: 'Consulta directa inválida' }, { status: 400 });
      }
      const resultado = await fn.ejecutar(rango);
      return NextResponse.json({ respuesta: fn.formatear(resultado, rango) });
    }

    const pregunta = typeof body.pregunta === 'string' ? body.pregunta.trim() : '';
    if (!pregunta) {
      return NextResponse.json({ error: 'Falta la pregunta' }, { status: 400 });
    }

    const historial: MensajeHistorial[] = Array.isArray(body.historial)
      ? (body.historial as MensajeHistorial[])
          .filter((m) => m && (m.rol === 'user' || m.rol === 'model') && typeof m.texto === 'string')
          .slice(-MAX_HISTORIAL)
      : [];

    const contents: GeminiContent[] = [
      ...historial.map((m) => ({ role: m.rol, parts: [{ text: m.texto }] as GeminiPart[] })),
      { role: 'user' as const, parts: [{ text: pregunta }] },
    ];

    for (let ronda = 0; ronda < MAX_RONDAS; ronda++) {
      const parts = await generarContenido({
        system: systemPrompt(),
        contents,
        funciones: declaracionesFunciones,
      });

      const llamada = parts.find((p): p is Extract<GeminiPart, { functionCall: unknown }> => 'functionCall' in p);

      if (!llamada) {
        const texto = parts
          .map((p) => ('text' in p ? p.text : ''))
          .join('')
          .trim();
        if (!texto) break;
        return NextResponse.json({ respuesta: texto });
      }

      const { name, args } = llamada.functionCall;
      const fn = FUNCIONES[name];
      if (!fn) {
        return NextResponse.json({
          respuesta: 'No pude interpretar esa consulta. Probá reformularla, por ejemplo: "¿cuánto se vendió esta semana?".',
        });
      }
      const rango = fn.requiereRango ? validarRango(args) : null;
      if (fn.requiereRango && !rango) {
        return NextResponse.json({
          respuesta: 'No pude interpretar el período de esa consulta. Probá reformularla, por ejemplo: "¿cuánto se vendió esta semana?".',
        });
      }

      const resultado = await fn.ejecutar(rango);
      contents.push({ role: 'model', parts: [llamada] });
      contents.push({ role: 'user', parts: [{ functionResponse: { name, response: resultado } }] });
    }

    return NextResponse.json({
      respuesta: 'No pude resolver la consulta. Probá con una pregunta más simple o usá las consultas rápidas.',
    });
  } catch (err) {
    if (err instanceof GeminiError) {
      console.error('[agente] Gemini:', err.message);
      const sinApiKey = err.message.includes('no configurada');
      const saturado = err.status === 503 || err.status === 429;
      return NextResponse.json(
        {
          error: sinApiKey
            ? 'Las preguntas en lenguaje natural no están configuradas (falta la GEMINI_API_KEY en el servidor). Las consultas rápidas sí funcionan.'
            : saturado
              ? 'El asistente está saturado en este momento. Esperá unos segundos y volvé a intentar, o usá las consultas rápidas.'
              : 'El asistente no está disponible en este momento. Podés usar las consultas rápidas.',
          detalle: err.message,
        },
        { status: 503 },
      );
    }
    console.error('[agente]', err);
    return NextResponse.json({ error: 'Error consultando los datos' }, { status: 500 });
  }
}
