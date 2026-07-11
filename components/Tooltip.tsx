'use client';

import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Pos = { top: number; left: number; above: boolean };

// Tooltip con el diseño del sitio (no el nativo del navegador). Se renderiza por
// portal en <body> y se posiciona con coordenadas fijas a partir del rect del
// elemento, así ningún contenedor con overflow (ej. la tabla) lo recorta.
export default function Tooltip({
  content,
  children,
  className = '',
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [pos, setPos] = useState<Pos | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  const mostrar = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const above = r.top > 80; // si hay lugar arriba, va arriba; si no, abajo.
    setPos({ top: above ? r.top : r.bottom, left: r.left + r.width / 2, above });
  }, []);
  const ocultar = useCallback(() => setPos(null), []);

  return (
    <span
      ref={ref}
      onMouseEnter={mostrar}
      onMouseLeave={ocultar}
      onFocus={mostrar}
      onBlur={ocultar}
      className={`inline-flex ${className}`}
    >
      {children}
      {pos !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              transform: pos.above
                ? 'translate(-50%, calc(-100% - 8px))'
                : 'translate(-50%, 8px)',
            }}
            className="pointer-events-none z-[60] max-w-[240px] whitespace-pre-line rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium leading-snug text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  );
}
