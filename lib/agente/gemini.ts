/**
 * Cliente REST mínimo de Gemini (free tier de Google AI Studio).
 * Sin SDK a propósito: es un POST con JSON y evita sumar dependencias.
 * Solo se usa server-side (la API key nunca llega al cliente).
 */

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// El free tier se satura seguido (503/429): si el modelo principal no responde,
// se reintenta con el liviano antes de rendirse.
const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const TIMEOUT_MS = 15_000;

export type GeminiPart =
  | { text: string }
  | { functionCall: { name: string; args: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiError';
  }
}

async function llamarModelo(
  model: string,
  apiKey: string,
  opts: { system: string; contents: GeminiContent[]; funciones: GeminiFunctionDeclaration[] },
): Promise<GeminiPart[]> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.contents,
        tools: [{ functionDeclarations: opts.funciones }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const esTimeout = err instanceof Error && err.name === 'TimeoutError';
    throw new GeminiError(esTimeout ? 'Gemini tardó demasiado en responder' : 'No se pudo conectar con Gemini');
  }

  if (!res.ok) throw new GeminiError(`Gemini respondió ${res.status}`, res.status);

  const json = await res.json().catch(() => null);
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new GeminiError('Respuesta vacía de Gemini');
  }
  return parts as GeminiPart[];
}

/** true si vale la pena probar otro modelo: saturación o rate limit del free tier */
const esErrorTransitorio = (err: unknown) =>
  err instanceof GeminiError && (err.status === 503 || err.status === 429);

export async function generarContenido(opts: {
  system: string;
  contents: GeminiContent[];
  funciones: GeminiFunctionDeclaration[];
}): Promise<GeminiPart[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new GeminiError('GEMINI_API_KEY no configurada');

  let ultimoError: unknown;
  for (const model of MODELS) {
    try {
      return await llamarModelo(model, apiKey, opts);
    } catch (err) {
      ultimoError = err;
      if (!esErrorTransitorio(err)) throw err;
      console.warn(`[agente] ${model} saturado, probando siguiente modelo…`);
    }
  }
  throw ultimoError;
}
