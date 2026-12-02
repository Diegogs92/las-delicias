'use client';

import type { ReactNode } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import { ControlCantidad } from './Controles';

type FilaCarritoProps = {
  nombre: string;
  detalles?: string[];
  cantidad: number;
  subtotal: string;
  onEliminar: () => void;
  /** Sin sumar/restar la línea no se edita (bandejas armadas): solo se quita. */
  onSumar?: () => void;
  onRestar?: () => void;
  deshabilitarSumar?: boolean;
  paso?: number;
};

export function FilaCarrito({
  nombre,
  detalles,
  cantidad,
  subtotal,
  onEliminar,
  onSumar,
  onRestar,
  deshabilitarSumar,
  paso = 1,
}: FilaCarritoProps) {
  const editable = Boolean(onSumar && onRestar);
  return (
    <li className="py-3.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold leading-snug text-tv-tinta">{nombre}</p>
          {detalles && detalles.length > 0 && (
            <ul className="mt-0.5 space-y-0.5">
              {detalles.map((d, i) => (
                <li key={i} className="text-sm text-tv-tinta-2">
                  {d}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={onEliminar}
          aria-label={`Eliminar ${nombre}`}
          className="tv-press -mr-2 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-tv-tinta-3 transition-colors hover:bg-tv-error-suave hover:text-tv-error"
        >
          <Trash2 className="h-[1.1rem] w-[1.1rem]" />
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        {editable ? (
          <ControlCantidad
            cantidad={cantidad}
            nombre={nombre}
            onAgregar={onSumar!}
            onQuitar={onRestar}
            deshabilitarAgregar={deshabilitarSumar}
            paso={paso}
          />
        ) : (
          <span className="text-sm font-semibold text-tv-tinta-2">
            {cantidad} {cantidad === 1 ? 'unidad' : 'unidades'}
          </span>
        )}
        <p className="text-base font-extrabold tabular-nums text-tv-tinta">{subtotal}</p>
      </div>
    </li>
  );
}

/** Carrito vacío: enseña qué hacer, no solo dice "nada acá". */
export function CarritoVacio({ texto = 'Tocá el + de un producto para sumarlo a tu pedido.' }: { texto?: string }) {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <p className="text-base font-bold text-tv-tinta">Tu pedido está vacío</p>
      <p className="mt-1 max-w-[16rem] text-sm text-tv-tinta-2">{texto}</p>
    </div>
  );
}

type PieCarritoProps = {
  total: string;
  onContinuar: () => void;
  deshabilitado: boolean;
  etiqueta?: string;
  /** Qué viene después de tocar el botón. */
  siguiente?: string;
  extra?: ReactNode;
};

export function PieCarrito({
  total,
  onContinuar,
  deshabilitado,
  etiqueta = 'Continuar',
  siguiente,
  extra,
}: PieCarritoProps) {
  return (
    <div>
      {extra}
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base font-semibold text-tv-tinta-2">Total</span>
        <span className="text-2xl font-extrabold tabular-nums text-tv-tinta">{total}</span>
      </div>
      <button
        type="button"
        onClick={onContinuar}
        disabled={deshabilitado}
        className="tv-btn-primario tv-press mt-3 w-full"
      >
        {etiqueta}
        <ChevronRight className="h-5 w-5" strokeWidth={2.5} />
      </button>
      {siguiente && <p className="mt-2 text-center text-sm text-tv-tinta-2">{siguiente}</p>}
    </div>
  );
}

type BarraCarritoProps = {
  unidades: number;
  total: string;
  onVer: () => void;
};

/** Barra fija abajo en el celular: el pedido siempre a mano. */
export function BarraCarrito({ unidades, total, onVer }: BarraCarritoProps) {
  return (
    <div className="tienda tv-barra fixed inset-x-0 bottom-0 z-[80] border-t border-tv-borde bg-tv-canvas px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 xl:hidden">
      <button
        type="button"
        onClick={onVer}
        className="tv-btn-primario tv-press mx-auto h-14 w-full max-w-xl justify-start gap-3 rounded-2xl px-3"
      >
        <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-tv-sobre-accion px-2 text-base font-extrabold tabular-nums text-tv-accion">
          <span key={unidades} className="tv-cuenta">
            {unidades}
          </span>
        </span>
        <span>Ver pedido</span>
        <span className="ml-auto text-lg font-extrabold tabular-nums">{total}</span>
      </button>
    </div>
  );
}
