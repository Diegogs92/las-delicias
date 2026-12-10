'use client';

import { useMemo } from 'react';
import { ClipboardList } from 'lucide-react';
import { formatNumber } from '@/lib/format';
import { resumirProduccion } from '@/lib/cocina/resumenProduccion';

type Props = {
  pedidos: { sandwiches?: { cantidad?: number | null; variedad?: string | null; tipo_pan?: string | null }[] | null }[];
};

/**
 * Panel lateral de la vista tablet: cuántos sándwiches de cada variedad y pan
 * hay que hacer, sumando todos los pedidos en preparación.
 */
export default function ResumenProduccionPanel({ pedidos }: Props) {
  const resumen = useMemo(() => resumirProduccion(pedidos), [pedidos]);

  return (
    <aside
      aria-label="Resumen de producción"
      className="flex max-h-[calc(100vh-3rem)] flex-col rounded-xl border border-zinc-200 bg-white shadow-sm lg:sticky lg:top-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-brand" aria-hidden="true" />
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">Para hacer</h2>
        </div>
        <span className="text-base font-bold tabular-nums text-zinc-900 dark:text-white">
          {formatNumber(resumen.total)} <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">u.</span>
        </span>
      </div>

      {resumen.panes.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">No hay pedidos en preparación.</p>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
          {resumen.panes.map((pan) => (
            <section key={pan.tipoPan}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 rounded-md bg-brand/10 px-2.5 py-1.5">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{pan.tipoPan}</h3>
                <span className="text-sm font-bold tabular-nums text-zinc-900 dark:text-white">
                  {formatNumber(pan.total)}
                </span>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {pan.variedades.map((v) => (
                  <li key={v.variedad} className="flex items-baseline gap-3 px-1 py-1.5">
                    <span className="min-w-[2.75rem] text-right text-lg font-bold tabular-nums text-zinc-900 dark:text-white">
                      {formatNumber(v.cantidad)}
                    </span>
                    <span className="min-w-0 text-base leading-snug text-zinc-800 dark:text-zinc-100">{v.variedad}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
