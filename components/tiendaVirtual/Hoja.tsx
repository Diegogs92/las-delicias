'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';

type Props = {
  onCerrar: () => void;
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  children: ReactNode;
  /** Fijo abajo: el botón principal vive acá, al alcance del pulgar. */
  pie?: ReactNode;
  ancho?: 'sm' | 'md' | 'lg';
  /** Mientras se envía un pedido no se puede cerrar (ni tocando afuera ni con Esc). */
  bloqueada?: boolean;
  etiquetaCerrar?: string;
  /** Sin encabezado: el contenido trae su propio cierre (detalle con foto). */
  sinEncabezado?: boolean;
  /** Capa por encima de otra hoja abierta (avisos sobre el checkout). */
  capa?: 'base' | 'alta';
};

const ANCHOS = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-xl' } as const;

/**
 * Hoja inferior en el celular, diálogo centrado desde `sm`. Se monta por
 * portal, así que lleva su propio `.tienda` para heredar los tokens.
 */
export default function Hoja({
  onCerrar,
  titulo,
  subtitulo,
  children,
  pie,
  ancho = 'md',
  bloqueada = false,
  etiquetaCerrar = 'Cerrar',
  sinEncabezado = false,
  capa = 'base',
}: Props) {
  const idTitulo = useId();

  useEffect(() => {
    if (bloqueada) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [bloqueada, onCerrar]);

  return (
    <ModalPortal>
      <div
        className={`tienda fixed inset-0 flex items-end justify-center sm:items-center sm:p-4 ${
          capa === 'alta' ? 'z-[10050]' : 'z-[9999]'
        }`}
      >
        <div className="tv-velo absolute inset-0" onClick={() => (bloqueada ? null : onCerrar())} aria-hidden="true" />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titulo ? idTitulo : undefined}
          className={`tv-hoja relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-tv-superficie sm:rounded-3xl ${ANCHOS[ancho]}`}
        >
          {!sinEncabezado && (
            <div className="shrink-0 px-5 pt-2.5 sm:pt-5">
              {/* Asa: solo señal visual de hoja en el celular. */}
              <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-tv-borde sm:hidden" aria-hidden="true" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 pt-1">
                  {titulo && (
                    <h2 id={idTitulo} className="text-xl font-extrabold leading-tight text-tv-tinta">
                      {titulo}
                    </h2>
                  )}
                  {subtitulo && <div className="mt-1 text-base text-tv-tinta-2">{subtitulo}</div>}
                </div>
                <button
                  type="button"
                  onClick={onCerrar}
                  disabled={bloqueada}
                  aria-label={etiquetaCerrar}
                  className="tv-press -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-tv-tinta-2 transition-colors hover:bg-tv-manteca hover:text-tv-tinta disabled:opacity-40"
                >
                  <X className="h-5 w-5" strokeWidth={2.25} />
                </button>
              </div>
            </div>
          )}
          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${sinEncabezado ? '' : 'px-5 pb-5 pt-4'}`}>
            {children}
          </div>
          {pie && (
            <div className="shrink-0 border-t border-tv-borde bg-tv-superficie px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
              {pie}
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
