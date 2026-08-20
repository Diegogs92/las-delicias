'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';

/**
 * Listado de comprobantes uno por uno.
 *
 * Todo el filtrado y la paginacion viven en la base: un mes son 21.000 filas.
 * Este componente solo pide la pagina que se esta mirando.
 */

interface ItemOperacion {
  codigo: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  porcentajeIva: number;
  importe: number;
}

interface Operacion {
  id: number;
  numero: number;
  tipo: number;
  fechaHora: string;
  importeTotal: number;
  ivaTotal: number;
  anulado: boolean;
  formaPago: string | null;
  cajero: string | null;
  items: ItemOperacion[];
}

interface Respuesta {
  total: number;
  importe: number;
  filas: Operacion[];
}

interface Filtros {
  departamentos: { codigo: string; descripcion: string }[];
  cajeros: string[];
}

// El tope de 200 lo impone la API: mas filas de una no las mira nadie y el
// JSON se vuelve pesado al pedo.
const OPCIONES_POR_PAGINA = [50, 100, 200];

const hora = (fechaHora: string) => fechaHora.slice(11, 16);
// La fecha del ticket viene como 'AAAA-MM-DDTHH:MM:SS' local: se corta el dia
// y se formatea como dd/mm/aaaa, sin pasar por Date para no correr la zona.
const dia = (fechaHora: string) => formatearFechaAR(fechaHora.slice(0, 10));

export default function OperacionesDespacho({ desde, hasta }: { desde: string; hasta: string }) {
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [filtros, setFiltros] = useState<Filtros>({ departamentos: [], cajeros: [] });
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(OPCIONES_POR_PAGINA[0]);
  const [numero, setNumero] = useState('');
  const [numeroAplicado, setNumeroAplicado] = useState('');
  const [departamento, setDepartamento] = useState('');
  const [cajero, setCajero] = useState('');
  const [anulados, setAnulados] = useState('');
  const [abierta, setAbierta] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Cambiar cualquier filtro vuelve a la primera pagina: quedarse en la 7
  // mostrando un resultado que ahora tiene 2 paginas es desorientador.
  useEffect(() => {
    setPagina(1);
  }, [desde, hasta, numeroAplicado, departamento, cajero, anulados, porPagina]);

  useEffect(() => {
    let vigente = true;
    fetch(`/api/despacho/operaciones?desde=${desde}&hasta=${hasta}&filtros=1`)
      .then((r) => r.json())
      .then((r) => {
        if (vigente && r.ok) setFiltros(r.filtros as Filtros);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [desde, hasta]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        desde,
        hasta,
        pagina: String(pagina),
        porPagina: String(porPagina),
      });
      if (numeroAplicado) params.set('numero', numeroAplicado);
      if (departamento) params.set('departamento', departamento);
      if (cajero) params.set('cajero', cajero);
      if (anulados) params.set('anulados', anulados);

      const r = await fetch(`/api/despacho/operaciones?${params}`).then((res) => res.json());
      if (!r.ok) throw new Error(r.error ?? 'No se pudieron cargar las operaciones.');
      setDatos(r.operaciones as Respuesta);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las operaciones.');
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, pagina, porPagina, numeroAplicado, departamento, cajero, anulados]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const total = datos?.total ?? 0;
  const paginas = Math.max(Math.ceil(total / porPagina), 1);
  const hayFiltro = Boolean(numeroAplicado || departamento || cajero || anulados);

  const limpiar = () => {
    setNumero('');
    setNumeroAplicado('');
    setDepartamento('');
    setCajero('');
    setAnulados('');
  };

  const claseSelect =
    'h-9 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-dark-border dark:bg-dark-card dark:text-white';

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
          Operaciones{' '}
          <span className="font-normal text-zinc-500 dark:text-dark-text-secondary">
            ({formatNumber(total)}
            {datos ? ` · ${formatCurrency(datos.importe)}` : ''})
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNumeroAplicado(numero.trim());
            }}
            className="relative"
          >
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))}
              placeholder="Nº comprobante"
              inputMode="numeric"
              className={`${claseSelect} w-40 pl-8`}
            />
          </form>

          <select
            value={departamento}
            onChange={(e) => setDepartamento(e.target.value)}
            className={claseSelect}
          >
            <option value="">Todos los rubros</option>
            {filtros.departamentos.map((d) => (
              <option key={d.codigo} value={d.codigo}>
                {d.descripcion}
              </option>
            ))}
          </select>

          {filtros.cajeros.length > 1 && (
            <select value={cajero} onChange={(e) => setCajero(e.target.value)} className={claseSelect}>
              <option value="">Todos los cajeros</option>
              {filtros.cajeros.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          <select value={anulados} onChange={(e) => setAnulados(e.target.value)} className={claseSelect}>
            <option value="">Todos</option>
            <option value="no">Sin anulados</option>
            <option value="si">Solo anulados</option>
          </select>

          {hayFiltro && (
            <button
              type="button"
              onClick={limpiar}
              className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-zinc-600 hover:text-zinc-900 dark:text-dark-text-secondary dark:hover:text-white"
            >
              <X className="h-4 w-4" />
              Limpiar
            </button>
          )}
        </div>
      </div>

      {numeroAplicado && (
        <p className="mb-2 text-xs text-zinc-500 dark:text-dark-text-secondary">
          Buscando el comprobante {numeroAplicado} en todo el historial, sin importar el período.
        </p>
      )}

      {/*
        El importe de arriba es el total de los COMPROBANTES que tocan el
        rubro, no lo que ese rubro facturo. Un ticket con un sandwich y una
        factura suma entero. Por eso no coincide con el grafico por
        departamento, que si separa renglon por renglon.
      */}
      {departamento && (
        <p className="mb-2 text-xs text-zinc-500 dark:text-dark-text-secondary">
          El importe es el total de los comprobantes que incluyen este rubro, no lo facturado
          por el rubro. Para eso está “Ventas por departamento”.
        </p>
      )}

      {error && (
        <div className="mb-2 rounded-md border border-rose-300 bg-rose-50 p-2 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-zinc-500 dark:text-dark-text-secondary">
            <tr>
              <th className="py-2">Nº</th>
              <th className="py-2">Fecha</th>
              <th className="py-2">Hora</th>
              <th className="py-2">Rubro</th>
              <th className="py-2">Pago</th>
              <th className="py-2">Cajero</th>
              <th className="py-2 text-right">IVA</th>
              <th className="py-2 text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {cargando && (
              <tr>
                <td colSpan={8} className="py-8 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
                </td>
              </tr>
            )}

            {!cargando &&
              datos?.filas.map((op) => (
                <FilaOperacion
                  key={op.id}
                  operacion={op}
                  abierta={abierta === op.id}
                  onToggle={() => setAbierta(abierta === op.id ? null : op.id)}
                />
              ))}

            {!cargando && datos?.filas.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="py-8 text-center text-zinc-500 dark:text-dark-text-secondary"
                >
                  {hayFiltro
                    ? 'Ningún comprobante coincide con el filtro.'
                    : 'No hay operaciones en este período.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {total > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-dark-text-secondary">
            <span>
              Página {pagina} de {formatNumber(paginas)}
            </span>
            <select
              value={porPagina}
              onChange={(e) => setPorPagina(Number(e.target.value))}
              className={claseSelect}
              aria-label="Comprobantes por página"
            >
              {OPCIONES_POR_PAGINA.map((n) => (
                <option key={n} value={n}>
                  {n} por página
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={pagina <= 1 || cargando}
              onClick={() => setPagina((p) => p - 1)}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-zinc-300 px-2 disabled:opacity-40 dark:border-dark-border"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
            <button
              type="button"
              disabled={pagina >= paginas || cargando}
              onClick={() => setPagina((p) => p + 1)}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-zinc-300 px-2 disabled:opacity-40 dark:border-dark-border"
            >
              Siguiente
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function FilaOperacion({
  operacion,
  abierta,
  onToggle,
}: {
  operacion: Operacion;
  abierta: boolean;
  onToggle: () => void;
}) {
  const rubros = [...new Set(operacion.items.map((i) => i.descripcion))].join(', ');

  return (
    <>
      <tr
        onClick={onToggle}
        className={`cursor-pointer border-t border-zinc-100 hover:bg-zinc-50 dark:border-dark-border dark:hover:bg-zinc-800/40 ${
          operacion.anulado ? 'text-zinc-400 dark:text-zinc-500' : ''
        }`}
      >
        <td className="py-2 font-mono text-xs tabular-nums">
          {operacion.numero}
          {operacion.anulado && (
            <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              anulado
            </span>
          )}
        </td>
        <td className="py-2 whitespace-nowrap tabular-nums">{dia(operacion.fechaHora)}</td>
        <td className="py-2 tabular-nums">{hora(operacion.fechaHora)}</td>
        <td className="py-2">{rubros || '—'}</td>
        <td className="py-2">{operacion.formaPago ?? '—'}</td>
        <td className="py-2">{operacion.cajero ?? '—'}</td>
        <td className="py-2 text-right tabular-nums">{formatCurrency(operacion.ivaTotal)}</td>
        <td className="py-2 text-right font-medium tabular-nums">
          {formatCurrency(operacion.importeTotal)}
        </td>
      </tr>

      {abierta && (
        <tr className="border-t border-zinc-100 bg-zinc-50 dark:border-dark-border dark:bg-zinc-800/30">
          <td colSpan={8} className="px-3 py-2">
            {operacion.items.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                El comprobante no tiene renglones. Es lo normal en los anulados.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-left uppercase tracking-wide text-zinc-500 dark:text-dark-text-secondary">
                  <tr>
                    <th className="py-1">Rubro</th>
                    <th className="py-1 text-right">Cant.</th>
                    <th className="py-1 text-right">P. unitario</th>
                    <th className="py-1 text-right">IVA</th>
                    <th className="py-1 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {operacion.items.map((item, i) => (
                    <tr key={`${operacion.id}-${i}`}>
                      <td className="py-1">
                        <span className="font-mono text-zinc-500">{item.codigo}</span>{' '}
                        {item.descripcion}
                      </td>
                      <td className="py-1 text-right tabular-nums">{item.cantidad}</td>
                      <td className="py-1 text-right tabular-nums">
                        {formatCurrency(item.precioUnitario)}
                      </td>
                      <td className="py-1 text-right tabular-nums">{item.porcentajeIva}%</td>
                      <td className="py-1 text-right tabular-nums">{formatCurrency(item.importe)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
