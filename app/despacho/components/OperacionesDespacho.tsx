'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Info, Search, X } from 'lucide-react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';

/**
 * Listado de comprobantes uno por uno.
 *
 * Todo el filtrado y la paginacion viven en la base: un mes son 21.000 filas.
 * Este componente solo pide la pagina que se esta mirando.
 *
 * La tabla es lo unico de la pantalla que se opera, asi que manda la
 * estabilidad: mientras se recarga una pagina las filas viejas siguen ahi,
 * atenuadas. Vaciar la tabla en cada fetch hace saltar el scroll y da la
 * sensacion de que se rompio algo.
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
  const primeraCarga = cargando && !datos;

  const limpiar = () => {
    setNumero('');
    setNumeroAplicado('');
    setDepartamento('');
    setCajero('');
    setAnulados('');
  };

  const claseControl =
    'h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm text-zinc-700 transition-colors hover:border-zinc-300 focus:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/15 dark:border-dark-border dark:bg-dark-card dark:text-zinc-100';

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-dark-border dark:bg-dark-card">
      <header className="border-b border-zinc-100 px-4 py-3 dark:border-white/5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-baseline gap-2 text-sm font-semibold tracking-tight text-zinc-900 dark:text-white">
            Operaciones
            <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-dark-text-secondary">
              {formatNumber(total)}
              {datos ? ` · ${formatCurrency(datos.importe)}` : ''}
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
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                value={numero}
                onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))}
                placeholder="Nº comprobante"
                inputMode="numeric"
                aria-label="Buscar por número de comprobante"
                className={`${claseControl} w-44 pl-8`}
              />
            </form>

            <select
              value={departamento}
              onChange={(e) => setDepartamento(e.target.value)}
              aria-label="Rubro"
              className={claseControl}
            >
              <option value="">Todos los rubros</option>
              {filtros.departamentos.map((d) => (
                <option key={d.codigo} value={d.codigo}>
                  {d.descripcion}
                </option>
              ))}
            </select>

            {filtros.cajeros.length > 1 && (
              <select
                value={cajero}
                onChange={(e) => setCajero(e.target.value)}
                aria-label="Cajero"
                className={claseControl}
              >
                <option value="">Todos los cajeros</option>
                {filtros.cajeros.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <select
              value={anulados}
              onChange={(e) => setAnulados(e.target.value)}
              aria-label="Anulados"
              className={claseControl}
            >
              <option value="">Todos</option>
              <option value="no">Sin anulados</option>
              <option value="si">Solo anulados</option>
            </select>

            {hayFiltro && (
              <button
                type="button"
                onClick={limpiar}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-dark-text-secondary dark:hover:bg-white/5 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
                Limpiar
              </button>
            )}
          </div>
        </div>

        {(numeroAplicado || departamento) && (
          <div className="mt-2.5 space-y-1.5">
            {numeroAplicado && (
              <Aclaracion>
                Buscando el comprobante {numeroAplicado} en todo el historial, sin importar el
                período.
              </Aclaracion>
            )}
            {/*
              El importe de arriba es el total de los COMPROBANTES que tocan el
              rubro, no lo que ese rubro facturo. Un ticket con un sandwich y
              una factura suma entero. Por eso no coincide con el grafico por
              departamento, que si separa renglon por renglon.
            */}
            {departamento && (
              <Aclaracion>
                El importe es el total de los comprobantes que incluyen este rubro, no lo facturado
                por el rubro. Para eso está “Ventas por departamento”.
              </Aclaracion>
            )}
          </div>
        )}
      </header>

      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-190 text-sm">
          <thead className="bg-zinc-50/60 dark:bg-white/2">
            <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              <th className="w-8 py-2.5 pl-4" />
              <th className="py-2.5 font-medium">Nº</th>
              <th className="py-2.5 font-medium">Fecha</th>
              <th className="py-2.5 font-medium">Hora</th>
              <th className="py-2.5 font-medium">Rubro</th>
              <th className="py-2.5 font-medium">Pago</th>
              <th className="py-2.5 font-medium">Cajero</th>
              <th className="py-2.5 text-right font-medium">IVA</th>
              <th className="py-2.5 pr-4 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody
            className={`transition-opacity duration-200 ${
              cargando && datos ? 'opacity-40' : 'opacity-100'
            }`}
          >
            {primeraCarga &&
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={`esqueleto-${i}`} className="border-t border-zinc-100 dark:border-white/5">
                  <td colSpan={9} className="px-4 py-2.5">
                    <span className="block h-4 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
                  </td>
                </tr>
              ))}

            {!primeraCarga &&
              datos?.filas.map((op) => (
                <FilaOperacion
                  key={op.id}
                  operacion={op}
                  abierta={abierta === op.id}
                  onToggle={() => setAbierta(abierta === op.id ? null : op.id)}
                />
              ))}

            {!primeraCarga && datos?.filas.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-12 text-center text-sm text-zinc-400 dark:text-zinc-500"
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 text-sm dark:border-white/5">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-dark-text-secondary">
            <span className="tabular-nums">
              Página {pagina} de {formatNumber(paginas)}
            </span>
            <select
              value={porPagina}
              onChange={(e) => setPorPagina(Number(e.target.value))}
              className={claseControl}
              aria-label="Comprobantes por página"
            >
              {OPCIONES_POR_PAGINA.map((n) => (
                <option key={n} value={n}>
                  {n} por página
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <BotonPagina
              disabled={pagina <= 1 || cargando}
              onClick={() => setPagina((p) => p - 1)}
              icono={<ChevronLeft className="h-4 w-4" />}
              etiqueta="Anterior"
            />
            <BotonPagina
              disabled={pagina >= paginas || cargando}
              onClick={() => setPagina((p) => p + 1)}
              icono={<ChevronRight className="h-4 w-4" />}
              etiqueta="Siguiente"
              iconoAlFinal
            />
          </div>
        </div>
      )}
    </section>
  );
}

function Aclaracion({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-zinc-500 dark:text-dark-text-secondary">
      <Info className="mt-px h-3.5 w-3.5 shrink-0 text-zinc-400" />
      <span>{children}</span>
    </p>
  );
}

function BotonPagina({
  disabled,
  onClick,
  icono,
  etiqueta,
  iconoAlFinal = false,
}: {
  disabled: boolean;
  onClick: () => void;
  icono: React.ReactNode;
  etiqueta: string;
  iconoAlFinal?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-sm text-zinc-600 transition-colors hover:border-brand/40 hover:text-brand disabled:pointer-events-none disabled:opacity-40 dark:border-dark-border dark:text-dark-text-secondary"
    >
      {!iconoAlFinal && icono}
      {etiqueta}
      {iconoAlFinal && icono}
    </button>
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
        aria-expanded={abierta}
        className={`cursor-pointer border-t border-zinc-100 transition-colors dark:border-white/5 ${
          abierta
            ? 'bg-zinc-50 dark:bg-white/4'
            : 'hover:bg-zinc-50/70 dark:hover:bg-white/3'
        } ${operacion.anulado ? 'text-zinc-400 dark:text-zinc-500' : ''}`}
      >
        <td className="py-2.5 pl-4 align-middle">
          <ChevronDown
            className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 ${
              abierta ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </td>
        <td className="py-2.5 font-mono text-xs tabular-nums">
          {operacion.numero}
          {operacion.anulado && (
            <span className="ml-2 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              anulado
            </span>
          )}
        </td>
        <td className="whitespace-nowrap py-2.5 tabular-nums">{dia(operacion.fechaHora)}</td>
        <td className="py-2.5 tabular-nums text-zinc-500 dark:text-dark-text-secondary">
          {hora(operacion.fechaHora)}
        </td>
        <td className="max-w-[22ch] truncate py-2.5">{rubros || '—'}</td>
        <td className="py-2.5">{operacion.formaPago ?? '—'}</td>
        <td className="py-2.5">{operacion.cajero ?? '—'}</td>
        <td className="py-2.5 text-right tabular-nums text-zinc-500 dark:text-dark-text-secondary">
          {formatCurrency(operacion.ivaTotal)}
        </td>
        <td className="py-2.5 pr-4 text-right font-medium tabular-nums">
          {formatCurrency(operacion.importeTotal)}
        </td>
      </tr>

      {abierta && (
        <tr className="bg-zinc-50 dark:bg-white/2">
          <td colSpan={9} className="p-0">
            <div className="reveal-rows">
              <div>
                <div className="px-4 pb-3 pt-1">
                  {operacion.items.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                      El comprobante no tiene renglones. Es lo normal en los anulados.
                    </p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                          <th className="pb-1 font-medium">Rubro</th>
                          <th className="pb-1 text-right font-medium">Cant.</th>
                          <th className="pb-1 text-right font-medium">P. unitario</th>
                          <th className="pb-1 text-right font-medium">IVA</th>
                          <th className="pb-1 text-right font-medium">Importe</th>
                        </tr>
                      </thead>
                      <tbody>
                        {operacion.items.map((item, i) => (
                          <tr
                            key={`${operacion.id}-${i}`}
                            className="border-t border-zinc-200/60 dark:border-white/5"
                          >
                            <td className="py-1.5">
                              <span className="font-mono text-zinc-400">{item.codigo}</span>{' '}
                              {item.descripcion}
                            </td>
                            <td className="py-1.5 text-right tabular-nums">{item.cantidad}</td>
                            <td className="py-1.5 text-right tabular-nums">
                              {formatCurrency(item.precioUnitario)}
                            </td>
                            <td className="py-1.5 text-right tabular-nums text-zinc-500 dark:text-dark-text-secondary">
                              {item.porcentajeIva}%
                            </td>
                            <td className="py-1.5 text-right tabular-nums">
                              {formatCurrency(item.importe)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
