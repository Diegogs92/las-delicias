'use client';

import type { ReactNode } from 'react';
import { Check, Minus, Plus } from 'lucide-react';

type ControlCantidadProps = {
  cantidad: number;
  nombre: string;
  onAgregar: () => void;
  /** Sin `onQuitar` el control queda siempre como "+" (productos que abren un selector). */
  onQuitar?: () => void;
  deshabilitarAgregar?: boolean;
  tamano?: 'md' | 'lg';
  /** Paso que se suma o resta, solo para el texto accesible. */
  paso?: number;
};

/**
 * Un toque para agregar. Con el producto en el carrito el "+" se abre en
 * stepper (− n +) en el mismo lugar, así el pulgar no tiene que moverse.
 */
export function ControlCantidad({
  cantidad,
  nombre,
  onAgregar,
  onQuitar,
  deshabilitarAgregar = false,
  tamano = 'md',
  paso = 1,
}: ControlCantidadProps) {
  const lado = tamano === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
  const icono = tamano === 'lg' ? 'h-5 w-5' : 'h-[1.15rem] w-[1.15rem]';
  const sufijoPaso = paso === 1 ? 'uno' : String(paso);

  if (cantidad <= 0 || !onQuitar) {
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={onAgregar}
          disabled={deshabilitarAgregar}
          aria-label={`Agregar ${nombre}`}
          className={`tv-press flex ${lado} items-center justify-center rounded-full bg-tv-accion text-tv-sobre-accion shadow-[var(--tv-sombra)] transition-colors hover:bg-tv-accion-hover disabled:opacity-40`}
        >
          <Plus className={icono} strokeWidth={3.5} />
        </button>
        {cantidad > 0 && (
          <span
            key={cantidad}
            className="tv-cuenta pointer-events-none absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-tv-superficie bg-tv-tinta px-1 text-xs font-bold tabular-nums text-tv-canvas"
            aria-label={`${cantidad} en tu pedido`}
          >
            {cantidad}
          </span>
        )}
      </span>
    );
  }

  return (
    <div
      className="inline-flex items-center rounded-full border border-tv-borde bg-tv-superficie shadow-[var(--tv-sombra)]"
      role="group"
      aria-label={`Cantidad de ${nombre}`}
    >
      <button
        type="button"
        onClick={onQuitar}
        aria-label={`Quitar ${sufijoPaso} de ${nombre}`}
        className={`tv-press flex ${lado} items-center justify-center rounded-full text-tv-cafe transition-colors hover:bg-tv-manteca`}
      >
        <Minus className={icono} strokeWidth={3.5} />
      </button>
      <span className="min-w-7 text-center text-base font-extrabold tabular-nums text-tv-tinta" aria-live="polite">
        <span key={cantidad} className="tv-cuenta">
          {cantidad}
        </span>
      </span>
      <button
        type="button"
        onClick={onAgregar}
        disabled={deshabilitarAgregar}
        aria-label={`Sumar ${sufijoPaso} de ${nombre}`}
        className={`tv-press flex ${lado} items-center justify-center rounded-full bg-tv-accion text-tv-sobre-accion transition-colors hover:bg-tv-accion-hover disabled:opacity-40`}
      >
        <Plus className={icono} strokeWidth={3.5} />
      </button>
    </div>
  );
}

type ChipProps = {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
  icono?: ReactNode;
  /** Secciones de fiestas: rojo, verde y blanco. */
  festivo?: boolean;
};

/** Chip de sección. 44px de alto: se toca con el pulgar sin apuntar. */
const CHIP_FESTIVO_ACTIVO =
  'border-2 border-[#1f7a3a] bg-[#c8102e] text-white shadow-[0_0_0_2px_#fff_inset]';
const CHIP_FESTIVO =
  'border-2 border-[#1f7a3a] bg-white text-[#c8102e] hover:bg-[#fdecee]';

export function Chip({ activo, onClick, children, icono, festivo = false }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`tv-press inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[0.9375rem] font-semibold transition-colors ${
        festivo
          ? activo
            ? CHIP_FESTIVO_ACTIVO
            : CHIP_FESTIVO
          : activo
            ? 'bg-tv-tinta text-tv-canvas'
            : 'border border-tv-borde bg-tv-superficie text-tv-tinta hover:border-tv-borde-campo hover:bg-tv-manteca'
      }`}
    >
      {icono}
      {children}
    </button>
  );
}

type OpcionProps = {
  seleccionada: boolean;
  onClick: () => void;
  titulo: ReactNode;
  detalle?: ReactNode;
  icono?: ReactNode;
  insignia?: ReactNode;
  disabled?: boolean;
  /** `radio` dentro de un radiogroup; `pressed` para botones sueltos. */
  rol?: 'radio' | 'pressed';
  compacta?: boolean;
};

/** Opción elegible grande: modalidad, pago, horario. */
export function Opcion({
  seleccionada,
  onClick,
  titulo,
  detalle,
  icono,
  insignia,
  disabled = false,
  rol = 'radio',
  compacta = false,
}: OpcionProps) {
  const aria = rol === 'radio' ? { role: 'radio', 'aria-checked': seleccionada } : { 'aria-pressed': seleccionada };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      {...aria}
      className={`tv-press relative flex w-full items-center gap-3 rounded-2xl border-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        compacta ? 'min-h-12 px-3 py-2' : 'min-h-14 px-4 py-3'
      } ${
        seleccionada
          ? 'border-tv-cafe bg-tv-accion/8'
          : 'border-tv-borde bg-tv-superficie hover:border-tv-borde-campo enabled:hover:bg-tv-manteca/60'
      }`}
    >
      {icono && (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            seleccionada ? 'bg-tv-accion text-tv-sobre-accion' : 'bg-tv-manteca text-tv-cafe'
          }`}
        >
          {icono}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-base font-bold text-tv-tinta">
          {titulo}
          {insignia}
        </span>
        {detalle && <span className="mt-0.5 block text-sm leading-snug text-tv-tinta-2">{detalle}</span>}
      </span>
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
          seleccionada ? 'border-tv-accion bg-tv-accion text-tv-sobre-accion' : 'border-tv-borde-campo'
        }`}
        aria-hidden="true"
      >
        {seleccionada && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}
