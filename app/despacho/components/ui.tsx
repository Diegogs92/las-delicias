'use client';

import type { CSSProperties, ReactNode } from 'react';

/**
 * Piezas visuales compartidas del modulo Despacho.
 *
 * Despacho es una pantalla de LECTURA: se entra a mirar numeros que ya
 * pasaron, no a operar. Por eso el sistema es de superficies planas y bordes
 * suaves — nada de sombras dramaticas — y el unico color fuerte (el naranja
 * de marca) queda reservado para el dato que importa en cada bloque.
 */

/** Demora base entre bloques. Un solo numero: los delays salen de multiplicarlo. */
export const PASO = 40;

/** Un bloque de contenido. Titulo a la izquierda, dato de contexto a la derecha. */
export function Panel({
  titulo,
  meta,
  children,
  className = '',
}: {
  titulo: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex h-full flex-col rounded-xl border border-zinc-200/80 bg-white transition-colors duration-150 dark:border-dark-border dark:bg-dark-card ${className}`}
    >
      <header className="flex items-baseline justify-between gap-3 border-b border-zinc-100 px-4 py-3 dark:border-white/5">
        <h2 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-white">
          {titulo}
        </h2>
        {meta && (
          <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-dark-text-secondary">
            {meta}
          </span>
        )}
      </header>
      <div className="flex-1 p-4">{children}</div>
    </section>
  );
}

/**
 * Envoltorio de entrada de un bloque.
 *
 * `paso` cuenta bloques, no milisegundos: renumerar la pantalla es correr los
 * indices y no recalcular demoras a mano.
 */
export function Reveal({
  paso = 0,
  className = '',
  children,
}: {
  paso?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`reveal-up h-full ${className}`}
      style={{ '--reveal-delay': `${paso * PASO}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

export interface FilaProporcion {
  clave: string;
  etiqueta: string;
  valor: string;
  /** Lo que sostiene al valor: comprobantes, unidades, lo que aplique. */
  detalle: string;
  /** Peso sobre el total, el numero que se imprime al final de la fila. */
  porcentaje: number;
  /**
   * Largo de la barra, 0 a 100. Por defecto es el porcentaje.
   *
   * Se separa porque no siempre coinciden: en una lista donde la mayor participa
   * con el 30%, escalar contra el total deja todas las barras cortas y no se
   * puede comparar nada. Ahi la barra va contra el maximo de la lista y el
   * numero sigue siendo el peso real.
   */
  escala?: number;
}

/**
 * Lista de participacion sobre un total.
 *
 * La barra va DETRAS del texto y no debajo: en la version apilada cada item
 * comia tres renglones y una lista de ocho rubros empujaba el resto de la
 * pantalla fuera de vista. Con el relleno de fondo el mismo dato entra en dos
 * renglones y la comparacion entre filas se lee de un vistazo, sin recorrer
 * numeros.
 *
 * Rubros y formas de pago responden la misma pregunta — cuanto pesa esto sobre
 * el total — asi que comparten pieza. Si se ven distinto, se leen distinto.
 */
export function ListaProporcion({
  filas,
  numerada = false,
  vacio,
}: {
  filas: FilaProporcion[];
  numerada?: boolean;
  vacio: string;
}) {
  if (filas.length === 0) return <SinDatos>{vacio}</SinDatos>;

  return (
    <ul className="stagger-filas -mx-2.5 space-y-0.5">
      {filas.map((fila, indice) => (
        <li
          key={fila.clave}
          className="relative overflow-hidden rounded-lg px-2.5 py-2 transition-colors hover:bg-zinc-50 dark:hover:bg-white/3"
        >
          <span
            aria-hidden
            className={`barra-proporcion absolute inset-y-0 left-0 w-full rounded-lg ${
              indice === 0 ? 'bg-brand/20 dark:bg-brand/25' : 'bg-brand/10 dark:bg-brand/15'
            }`}
            style={
              {
                '--barra-escala':
                  Math.max(Math.min(fila.escala ?? fila.porcentaje, 100), 1.5) / 100,
                '--reveal-delay': `${Math.min(indice, 7) * 35}ms`,
              } as CSSProperties
            }
          />

          <div className="relative flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-zinc-800 dark:text-zinc-100">
              {numerada && (
                <span className="mr-2 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                  {String(indice + 1).padStart(2, '0')}
                </span>
              )}
              {fila.etiqueta}
            </span>
            <span className="shrink-0 tabular-nums text-zinc-900 dark:text-white">
              {fila.valor}
            </span>
          </div>

          <div className="relative mt-0.5 flex items-baseline justify-between gap-3 text-xs text-zinc-500 dark:text-dark-text-secondary">
            <span className="truncate">{fila.detalle}</span>
            <span className="shrink-0 tabular-nums">{fila.porcentaje.toFixed(1)}%</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Estado vacio de un bloque, sin cambiarle la altura a la grilla. */
export function SinDatos({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-zinc-400 dark:text-zinc-500">{children}</p>;
}
