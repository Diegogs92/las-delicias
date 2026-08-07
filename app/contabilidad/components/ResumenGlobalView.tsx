'use client';

import { useCallback, useEffect, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { buildResumenGlobal, type ResumenGlobal, type ResumenUnidad } from '@/lib/contabilidad/resumenGlobal';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, MESES } from './ResumenUI';

/** El menos va delante del símbolo: "-$838.406", no "$-838.406". */
const formatMonto = (valor: number) => (valor < 0 ? `-${formatCurrency(Math.abs(valor))}` : formatCurrency(valor));

type BloqueDatos = {
  nombre: string;
  ingresos: number;
  egresos: number;
  neto: number;
  disponible: boolean;
  aviso?: string;
};

/**
 * Bloque de una unidad: título arriba, ingresos y egresos a la izquierda,
 * y el neto ocupando el alto de ambas filas a la derecha.
 */
function BloqueUnidad({ datos, destacado = false }: { datos: BloqueDatos; destacado?: boolean }) {
  const sinDatos = !datos.disponible;
  const enPerdida = datos.neto < 0;
  const monto = (valor: number) => (sinDatos ? '—' : formatMonto(valor));
  const montoClass = sinDatos ? 'text-zinc-400 dark:text-zinc-500' : 'text-zinc-900 dark:text-white';
  // La zona del neto se tiñe según el signo: se ve si ganó o perdió sin leer la cifra.
  const netoFondo = sinDatos
    ? ''
    : enPerdida
      ? 'bg-rose-50 dark:bg-rose-500/10'
      : 'bg-emerald-50 dark:bg-emerald-500/10';
  const netoTexto = sinDatos
    ? 'text-zinc-400 dark:text-zinc-500'
    : enPerdida
      ? 'text-rose-700 dark:text-rose-400'
      : 'text-emerald-700 dark:text-emerald-400';
  const IconoNeto = enPerdida ? TrendingDown : TrendingUp;

  return (
    <div
      className={`overflow-hidden rounded-lg border-2 ${
        destacado
          ? 'border-primary dark:border-primary-dark-light'
          : sinDatos
            ? 'border-dashed border-zinc-300 dark:border-zinc-700'
            : 'border-zinc-300 dark:border-zinc-600'
      }`}
    >
      <div
        className={`px-2 py-1 text-center text-xs font-bold uppercase tracking-[0.08em] ${
          destacado
            ? 'bg-primary-light text-primary-darker dark:bg-primary/20 dark:text-primary-dark-light'
            : 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white'
        }`}
      >
        {datos.nombre}
        {sinDatos ? (
          <span className="ml-2 font-medium normal-case tracking-normal text-zinc-500 dark:text-zinc-400">
            · {datos.aviso}
          </span>
        ) : null}
      </div>

      <table className="w-full text-[13px]">
        <tbody>
          <tr>
            <th
              scope="row"
              className="w-[26%] px-2 py-1 text-left text-xs font-bold uppercase tracking-[0.06em] text-emerald-700 dark:text-emerald-400"
            >
              Ingresos
            </th>
            <td className={`px-2 py-1 text-center tabular-nums ${montoClass}`}>{monto(datos.ingresos)}</td>
            <td
              rowSpan={2}
              className={`w-[16%] border-l border-zinc-200 px-2 text-center text-xs font-bold uppercase tracking-[0.06em] text-zinc-500 dark:border-zinc-700 dark:text-zinc-400 ${netoFondo}`}
            >
              Neto
            </td>
            <td rowSpan={2} className={`w-[26%] px-2 text-center ${netoFondo}`}>
              <span className={`inline-flex items-center justify-center gap-1 text-sm font-semibold tabular-nums ${netoTexto}`}>
                {sinDatos ? null : <IconoNeto className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                {monto(datos.neto)}
              </span>
            </td>
          </tr>
          <tr className="border-t border-zinc-200 dark:border-zinc-700">
            <th
              scope="row"
              className="px-2 py-1 text-left text-xs font-bold uppercase tracking-[0.06em] text-rose-700 dark:text-rose-400"
            >
              Egresos
            </th>
            <td className={`px-2 py-1 text-center tabular-nums ${montoClass}`}>{monto(datos.egresos)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const toBloque = (unidad: ResumenUnidad): BloqueDatos => ({
  nombre: unidad.nombre,
  ingresos: unidad.ingresos,
  egresos: unidad.egresos,
  neto: unidad.total,
  disponible: unidad.disponible,
  aviso: unidad.error ? 'sin datos' : 'pendiente',
});

export default function ResumenGlobalView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<ResumenGlobal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { showToast, ToastContainer } = useToast();

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await buildResumenGlobal(year, month);
      setData(result);
    } catch (err) {
      console.error('Error cargando el resumen global:', err);
      setError('No se pudo cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) {
    return (
      <div className="grid gap-2 lg:grid-cols-2" aria-busy>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[70px] animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        ))}
      </div>
    );
  }
  if (error) {
    return <p className="text-sm text-rose-700 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      await descargarResumenPdf({
        titulo: 'Contabilidad — Resumen',
        periodo: `${MESES[month - 1]} ${year}`,
        filename: `contabilidad-resumen-${year}-${String(month).padStart(2, '0')}`,
        kpis: [
          { label: 'Ingresos', value: formatCurrency(data.totales.ingresos), tone: 'positive' },
          { label: 'Egresos', value: formatCurrency(data.totales.egresos), tone: 'negative' },
          {
            label: 'Neto',
            value: formatMonto(data.totales.total),
            tone: data.totales.total < 0 ? 'negative' : 'positive',
          },
        ],
        secciones: [
          {
            titulo: 'Por unidad de negocio',
            columns: ['Unidad', 'Ingresos', 'Egresos', 'Neto'],
            columnWidths: [1.6, 1, 1, 1],
            strongRows: [data.unidades.length],
            rows: [
              ...data.unidades.map((unidad) =>
                unidad.disponible
                  ? [
                      unidad.nombre,
                      formatCurrency(unidad.ingresos),
                      formatCurrency(unidad.egresos),
                      formatMonto(unidad.total),
                    ]
                  : [unidad.nombre, '—', '—', '—'],
              ),
              [
                'Total',
                formatCurrency(data.totales.ingresos),
                formatCurrency(data.totales.egresos),
                formatMonto(data.totales.total),
              ],
            ],
          },
        ],
      });
    } catch (err) {
      console.error('Error exportando el PDF del resumen:', err);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-2">
      <ExportPdfButton onClick={() => void handleExport()} loading={exporting} />

      <div className="grid gap-2 lg:grid-cols-2">
        {data.unidades.map((unidad) => (
          <BloqueUnidad key={unidad.id} datos={toBloque(unidad)} />
        ))}
      </div>

      <BloqueUnidad
        destacado
        datos={{
          nombre: 'Total',
          ingresos: data.totales.ingresos,
          egresos: data.totales.egresos,
          neto: data.totales.total,
          disponible: true,
        }}
      />

      <ToastContainer />
    </div>
  );
}
