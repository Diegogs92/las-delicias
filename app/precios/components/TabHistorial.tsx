'use client';

import { useState, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { CambioUnificado } from '../hooks/useHistorialUnificado';

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface TabHistorialProps {
  historial: CambioUnificado[];
  busqueda: string;
}

function formatearFecha(fecha: string | null): string {
  if (!fecha) return '-';
  const date = new Date(fecha);
  const hoy = new Date();
  const ayer = new Date(hoy);
  ayer.setDate(ayer.getDate() - 1);

  const esHoy =
    date.getDate() === hoy.getDate() &&
    date.getMonth() === hoy.getMonth() &&
    date.getFullYear() === hoy.getFullYear();

  const esAyer =
    date.getDate() === ayer.getDate() &&
    date.getMonth() === ayer.getMonth() &&
    date.getFullYear() === ayer.getFullYear();

  const hora = date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

  if (esHoy) return `Hoy ${hora}`;
  if (esAyer) return `Ayer ${hora}`;

  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TabHistorial({ historial, busqueda }: TabHistorialProps) {
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'fiestas' | 'reventa' | 'empleados'>('todos');

  const historialFiltrado = useMemo(() => {
    let resultado = historial;

    if (filtroTipo !== 'todos') {
      resultado = resultado.filter((h) => h.tipo === filtroTipo);
    }

    if (busqueda.trim()) {
      const term = normalizeStr(busqueda);
      resultado = resultado.filter((h) => normalizeStr(h.producto).includes(term));
    }

    return resultado;
  }, [historial, filtroTipo, busqueda]);

  return (
    <section className="space-y-4">
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
              Historial
            </p>
            <h2 className="text-xl font-semibold text-primary-dark dark:text-white">
              Últimos cambios de precio
            </h2>
          </div>
          <Clock className="h-6 w-6 text-primary" />
        </div>
      </div>

      <div className="card">
        <div className="mb-4 flex gap-2">
          {(['todos', 'fiestas', 'reventa', 'empleados'] as const).map((tipo) => (
            <button
              key={tipo}
              type="button"
              onClick={() => setFiltroTipo(tipo)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                filtroTipo === tipo
                  ? 'bg-primary text-white'
                  : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
              }`}
            >
              {tipo === 'todos'
                ? 'Todos'
                : tipo === 'fiestas'
                  ? 'Fiestas'
                  : tipo === 'reventa'
                    ? 'Reventa'
                    : 'Empleados'}
              {tipo !== 'todos' && (
                <span className="ml-1 opacity-70">
                  ({historial.filter((h) => h.tipo === tipo).length})
                </span>
              )}
            </button>
          ))}
        </div>

        {historialFiltrado.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-primary-dark/60 dark:text-dark-text-secondary">
              {busqueda ? 'No se encontraron cambios que coincidan' : 'No hay cambios registrados'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-primary/5 dark:bg-dark-hover">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-primary-dark dark:text-white">
                    Fecha
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-primary-dark dark:text-white">
                    Tipo
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-primary-dark dark:text-white">
                    Producto
                  </th>
                  <th className="px-4 py-3 text-right font-semibold text-primary-dark dark:text-white">
                    Precio
                  </th>
                </tr>
              </thead>
              <tbody>
                {historialFiltrado.map((cambio) => (
                  <tr
                    key={cambio.id}
                    className="border-t border-primary/10 transition-colors hover:bg-primary/5 dark:border-dark-border dark:hover:bg-dark-hover"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary">
                      {formatearFecha(cambio.fecha)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${
                          cambio.tipo === 'fiestas'
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                            : cambio.tipo === 'reventa'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        }`}
                      >
                        {cambio.tipo === 'fiestas' ? 'Fiestas' : cambio.tipo === 'reventa' ? 'Reventa' : 'Empleados'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-primary-dark dark:text-white">
                      {cambio.producto}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-green-600 dark:text-green-400">
                      {formatCurrency(cambio.precio)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 text-center text-xs text-primary-dark/50 dark:text-dark-text-secondary">
          Mostrando {historialFiltrado.length} de {historial.length} cambios
        </div>
      </div>
    </section>
  );
}
