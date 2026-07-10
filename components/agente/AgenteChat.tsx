'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bot, Send, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Agente de consultas rápidas para admins.
 * Spotlight (Ctrl+K / Cmd+K) que consulta /api/agente: preguntas en lenguaje
 * natural (via Gemini) o chips de consultas predefinidas que no dependen del LLM.
 */

type Mensaje = { rol: 'user' | 'model'; texto: string };

const hoyLocal = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const inicioSemana = () => {
  const d = new Date();
  const diff = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - diff);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const inicioMes = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-01`;
};

const CHIPS: Array<{ label: string; funcion: string; rango?: () => { from: string; to: string } }> = [
  { label: 'Ventas de hoy', funcion: 'ventas_totales', rango: () => ({ from: hoyLocal(), to: hoyLocal() }) },
  { label: 'Ventas de la semana', funcion: 'ventas_totales', rango: () => ({ from: inicioSemana(), to: hoyLocal() }) },
  { label: 'Ventas del mes', funcion: 'ventas_totales', rango: () => ({ from: inicioMes(), to: hoyLocal() }) },
  { label: 'Gastos del mes', funcion: 'gastos', rango: () => ({ from: inicioMes(), to: hoyLocal() }) },
  { label: 'Asistencias de hoy', funcion: 'asistencias', rango: () => ({ from: hoyLocal(), to: hoyLocal() }) },
  { label: 'Deudas de clientes', funcion: 'deudas_clientes' },
  { label: 'Stock bajo', funcion: 'stock_bajo' },
];

const MENSAJE_BIENVENIDA: Mensaje = {
  rol: 'model',
  texto: 'Hola, soy el asistente de Las Delicias. Preguntame sobre ventas, gastos, deudas de clientes, stock o empleados, por ejemplo: "¿cuánto se vendió esta semana?"',
};

export default function AgenteChat() {
  const { isAuthenticated, isAdmin } = useAuth();
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([MENSAJE_BIENVENIDA]);
  const [pregunta, setPregunta] = useState('');
  const [cargando, setCargando] = useState(false);
  const listaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isPublicRoute = pathname === '/tienda-virtual' || pathname === '/tienda' || pathname === '/fichar';
  const habilitado = !isPublicRoute && isAuthenticated && isAdmin;

  const cerrar = useCallback(() => setAbierto(false), []);

  useEffect(() => {
    if (!habilitado) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierto((prev) => !prev);
      } else if (e.key === 'Escape') {
        setAbierto(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [habilitado]);

  useEffect(() => {
    if (abierto) inputRef.current?.focus();
  }, [abierto]);

  useEffect(() => {
    listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight });
  }, [mensajes, abierto, cargando]);

  if (!habilitado || !abierto) return null;

  const agregarRespuesta = (texto: string) => {
    setMensajes((prev) => [...prev, { rol: 'model', texto }]);
  };

  const consultar = async (body: Record<string, unknown>, textoUsuario: string) => {
    setMensajes((prev) => [...prev, { rol: 'user', texto: textoUsuario }]);
    setCargando(true);
    try {
      const res = await fetch('/api/agente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.respuesta) {
        agregarRespuesta(json?.error ?? 'No pude responder. Probá de nuevo o usá las consultas rápidas.');
        return;
      }
      agregarRespuesta(json.respuesta);
    } catch {
      agregarRespuesta('No pude conectarme. Revisá la conexión y probá de nuevo.');
    } finally {
      setCargando(false);
      inputRef.current?.focus();
    }
  };

  const enviarPregunta = (e: FormEvent) => {
    e.preventDefault();
    const texto = pregunta.trim();
    if (!texto || cargando) return;
    setPregunta('');
    // Historial previo (sin el mensaje de bienvenida) para mantener el hilo
    const historial = mensajes.filter((m) => m !== MENSAJE_BIENVENIDA);
    void consultar({ pregunta: texto, historial }, texto);
  };

  const enviarChip = (chip: (typeof CHIPS)[number]) => {
    if (cargando) return;
    const rango = chip.rango?.();
    void consultar({ directo: { funcion: chip.funcion, ...rango } }, chip.label);
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={cerrar}
    >
      <div
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-dark-border dark:bg-dark-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input arriba, estilo spotlight */}
        <form
          onSubmit={enviarPregunta}
          className="flex items-center gap-3 border-b border-gray-100 px-4 py-3 dark:border-dark-border"
        >
          <Bot size={20} className="shrink-0 text-primary dark:text-primary-dark-light" />
          <input
            ref={inputRef}
            type="text"
            value={pregunta}
            onChange={(e) => setPregunta(e.target.value)}
            placeholder="¿Cuánto se vendió esta semana?"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400 dark:text-dark-text dark:placeholder:text-dark-text-secondary"
          />
          <button
            type="submit"
            disabled={cargando || !pregunta.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-dark disabled:opacity-40"
            title="Enviar"
          >
            <Send size={14} />
          </button>
          <button
            type="button"
            onClick={cerrar}
            className="shrink-0 rounded p-1 text-gray-400 transition hover:text-gray-600 dark:hover:text-dark-text"
            title="Cerrar (Esc)"
          >
            <X size={16} />
          </button>
        </form>

        {/* Chips de consultas rápidas */}
        <div className="flex flex-wrap gap-1.5 border-b border-gray-100 px-4 py-2.5 dark:border-dark-border">
          {CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => enviarChip(chip)}
              disabled={cargando}
              className="rounded-full border border-primary/40 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary-light disabled:opacity-50 dark:text-primary-dark-light dark:hover:bg-dark-hover"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Mensajes */}
        <div ref={listaRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {mensajes.map((m, i) => (
            <div key={i} className={`flex ${m.rol === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                  m.rol === 'user'
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-800 dark:bg-dark-hover dark:text-dark-text'
                }`}
              >
                {m.texto}
              </div>
            </div>
          ))}
          {cargando && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-gray-100 px-3 py-2 text-sm text-gray-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                Consultando…
              </div>
            </div>
          )}
        </div>

        {/* Pie con atajo */}
        <div className="border-t border-gray-100 px-4 py-2 text-right text-[11px] text-gray-400 dark:border-dark-border dark:text-dark-text-secondary">
          Ctrl+K para abrir/cerrar · Esc para cerrar
        </div>
      </div>
    </div>
  );
}
