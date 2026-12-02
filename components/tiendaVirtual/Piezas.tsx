'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Check, Info } from 'lucide-react';

type PasoProps = {
  numero: number;
  titulo: string;
  completo: boolean;
  /** Bloqueado hasta completar el paso anterior: se ve, pero apagado. */
  bloqueado?: boolean;
  /** Qué falta o qué viene: cada paso dice lo que sigue. */
  ayuda?: ReactNode;
  children: ReactNode;
};

/** Paso numerado del checkout. El número pasa a tilde al completarse. */
export function Paso({ numero, titulo, completo, bloqueado = false, ayuda, children }: PasoProps) {
  return (
    <section className={`py-5 transition-opacity first:pt-1 ${bloqueado ? 'opacity-55' : ''}`} aria-label={`Paso ${numero}: ${titulo}`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums transition-colors ${
            completo ? 'bg-tv-ok text-tv-superficie' : bloqueado ? 'bg-tv-manteca text-tv-tinta-3' : 'bg-tv-tinta text-tv-canvas'
          }`}
          aria-hidden="true"
        >
          {completo ? <Check className="h-4 w-4" strokeWidth={3} /> : numero}
        </span>
        <h3 className="text-lg font-extrabold text-tv-tinta">{titulo}</h3>
      </div>
      {ayuda && <p className="mt-1 pl-11 text-sm text-tv-tinta-2">{ayuda}</p>}
      <div className="mt-3 sm:pl-11">{children}</div>
    </section>
  );
}

type AvisoProps = {
  tono?: 'info' | 'aviso' | 'error' | 'ok';
  children: ReactNode;
  icono?: ReactNode;
};

const TONOS = {
  info: 'bg-tv-manteca text-tv-tinta',
  aviso: 'bg-tv-aviso-suave text-tv-aviso',
  error: 'bg-tv-error-suave text-tv-error',
  ok: 'bg-tv-ok-suave text-tv-ok',
} as const;

/** Banda de aviso: tinte de fondo + ícono, nunca franja lateral. */
export function Aviso({ tono = 'info', children, icono }: AvisoProps) {
  const Icono = tono === 'error' || tono === 'aviso' ? AlertCircle : tono === 'ok' ? Check : Info;
  return (
    <div className={`flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm leading-snug ${TONOS[tono]}`}>
      <span className="mt-px shrink-0">{icono ?? <Icono className="h-[1.1rem] w-[1.1rem]" />}</span>
      <div className="min-w-0 font-medium text-inherit [&_p]:text-inherit [&_p]:text-sm">{children}</div>
    </div>
  );
}

type EstadoCentralProps = {
  ilustracion?: ReactNode;
  titulo: ReactNode;
  children?: ReactNode;
};

/** Pantalla de un solo mensaje: tienda cerrada, pedido enviado. */
export function EstadoCentral({ ilustracion, titulo, children }: EstadoCentralProps) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-4 text-center">
      {ilustracion && <div className="tv-aparece">{ilustracion}</div>}
      <h1 className="mt-4 text-[1.75rem] font-extrabold leading-tight tracking-tight text-tv-tinta">{titulo}</h1>
      {children}
    </div>
  );
}

/** Esqueleto de filas del catálogo mientras carga. */
export function EsqueletoCatalogo({ filas = 5 }: { filas?: number }) {
  return (
    <div className="divide-y divide-tv-borde" aria-busy="true" aria-label="Cargando productos">
      {Array.from({ length: filas }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-4">
          <div className="flex-1 space-y-2.5">
            <div className="tv-esqueleto h-4 w-3/5 rounded-full" />
            <div className="tv-esqueleto h-3 w-2/5 rounded-full" />
            <div className="tv-esqueleto h-4 w-20 rounded-full" />
          </div>
          <div className="tv-esqueleto h-20 w-20 rounded-2xl" />
        </div>
      ))}
    </div>
  );
}
