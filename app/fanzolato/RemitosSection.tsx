'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  PackageCheck,
  PackageMinus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { hoyIsoLocal } from '@/lib/fechas';
import type {
  FanzolatoRemito,
  FanzolatoRemitoItem,
  FanzolotoTurno,
} from '@/types/database';
import type { SalonPrecio } from '@/app/precios/hooks/usePreciosCatalogo';

// ── Helpers ───────────────────────────────────────────────────────────────────

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const formatMoneda = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n);

const formatCantidad = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');

const formatFechaDisplay = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    .format(new Date(`${iso}T12:00:00`));

const formatHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

const getProductoUnidad = (prod: SalonPrecio) => {
  if (prod.permite_kg)  return 'kg';
  if (prod.permite_gr)  return 'gr';
  if (prod.permite_paq) return 'paq';
  return 'u';
};

const vendido = (item: FanzolatoRemitoItem) =>
  Number(item.cantidad_recibida) - Number(item.cantidad_devuelta);

const valorizado = (item: FanzolatoRemitoItem) =>
  vendido(item) * Number(item.precio_unitario);

// ── Tipos internos ────────────────────────────────────────────────────────────

type LineaBorrador = {
  key:             string;
  producto_id:     string | null;
  producto_nombre: string;
  categoria:       string | null;
  unidad:          string;
  precio_unitario: number;
  cantidad:        string;
};

interface RemitosSectionProps {
  productos:    SalonPrecio[];
  turnoSesion:  FanzolotoTurno | null;
  usuario:      string;
  canWrite:     boolean;
  canEditDelete: boolean;
  showToast:    (mensaje: string, tipo?: 'success' | 'error' | 'info') => void;
}

// ── Componente ────────────────────────────────────────────────────────────────

export function RemitosSection({
  productos,
  turnoSesion,
  usuario,
  canWrite,
  canEditDelete,
  showToast,
}: RemitosSectionProps) {
  const fechaHoy = hoyIsoLocal();

  const [remitos, setRemitos] = useState<FanzolatoRemito[]>([]);
  const [loading, setLoading] = useState(false);
  const [fechas, setFechas]   = useState({ desde: fechaHoy, hasta: fechaHoy });
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  // Modal de recepción
  const [recepcionOpen, setRecepcionOpen] = useState(false);
  const [recepcionFecha, setRecepcionFecha] = useState(fechaHoy);
  const [recepcionNotas, setRecepcionNotas] = useState('');
  const [borrador, setBorrador] = useState<LineaBorrador[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [guardandoRecepcion, setGuardandoRecepcion] = useState(false);

  // Modal de devolución
  const [devolucionTarget, setDevolucionTarget] = useState<FanzolatoRemito | null>(null);
  const [devoluciones, setDevoluciones] = useState<Record<string, string>>({});
  const [guardandoDevolucion, setGuardandoDevolucion] = useState(false);

  // Eliminación
  const [deleteTarget, setDeleteTarget] = useState<FanzolatoRemito | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // ── Datos ───────────────────────────────────────────────────────────────────

  const fetchRemitos = useCallback(async (desde: string, hasta: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/fanzolato/remitos?desde=${desde}&hasta=${hasta}`);
      if (!res.ok) throw new Error();
      setRemitos(await res.json());
    } catch {
      showToast('No se pudieron cargar los remitos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchRemitos(fechas.desde, fechas.hasta);
  }, [fechas, fetchRemitos]);

  // ── Totales del período ─────────────────────────────────────────────────────

  const totales = useMemo(() => {
    let recibido = 0, devuelto = 0, valorVendido = 0, valorDevuelto = 0;
    for (const remito of remitos) {
      for (const item of remito.items ?? []) {
        recibido      += Number(item.cantidad_recibida);
        devuelto      += Number(item.cantidad_devuelta);
        valorVendido  += valorizado(item);
        valorDevuelto += Number(item.cantidad_devuelta) * Number(item.precio_unitario);
      }
    }
    return { recibido, devuelto, valorVendido, valorDevuelto };
  }, [remitos]);

  // La devolución se carga una sola vez por día: para cada fecha, qué remito la
  // registró. Los demás remitos de esa fecha ya no pueden cargarla.
  const devolucionPorFecha = useMemo(() => {
    const mapa = new Map<string, FanzolatoRemito>();
    for (const remito of remitos) {
      if (remito.devuelto_at && !mapa.has(remito.fecha)) mapa.set(remito.fecha, remito);
    }
    return mapa;
  }, [remitos]);

  // ── Recepción ───────────────────────────────────────────────────────────────

  const resultadosBusqueda = useMemo(() => {
    const q = normalizeStr(busqueda.trim());
    if (!q) return [];
    const yaElegidos = new Set(borrador.map((l) => l.producto_nombre));
    return productos
      .filter((p) => !yaElegidos.has(p.nombre) && normalizeStr(p.nombre).includes(q))
      .slice(0, 8);
  }, [busqueda, productos, borrador]);

  const abrirRecepcion = () => {
    setRecepcionFecha(fechaHoy);
    setRecepcionNotas('');
    setBorrador([]);
    setBusqueda('');
    setRecepcionOpen(true);
  };

  const agregarLinea = (prod: SalonPrecio) => {
    setBorrador((prev) => [
      ...prev,
      {
        key:             prod.id ?? prod.nombre,
        producto_id:     prod.id ?? null,
        producto_nombre: prod.nombre,
        categoria:       prod.categoria ?? null,
        unidad:          getProductoUnidad(prod),
        precio_unitario: Number(prod.precio) || 0,
        cantidad:        '',
      },
    ]);
    setBusqueda('');
  };

  const quitarLinea = (key: string) =>
    setBorrador((prev) => prev.filter((l) => l.key !== key));

  const setCantidadLinea = (key: string, valor: string) =>
    setBorrador((prev) => prev.map((l) => (l.key === key ? { ...l, cantidad: valor } : l)));

  const totalBorrador = useMemo(
    () => borrador.reduce((s, l) => s + (Number(l.cantidad) || 0) * l.precio_unitario, 0),
    [borrador]
  );

  const guardarRecepcion = async () => {
    if (!turnoSesion) {
      showToast('Seleccioná un turno antes de registrar una recepción.', 'error');
      return;
    }
    if (borrador.length === 0) {
      showToast('Agregá al menos un producto.', 'error');
      return;
    }
    if (borrador.some((l) => !(Number(l.cantidad) > 0))) {
      showToast('Todas las líneas necesitan una cantidad mayor a 0.', 'error');
      return;
    }

    setGuardandoRecepcion(true);
    try {
      const res = await fetch('/api/fanzolato/remitos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha:   recepcionFecha,
          turno:   turnoSesion,
          usuario,
          notas:   recepcionNotas,
          items: borrador.map((l) => ({
            producto_id:       l.producto_id,
            producto_nombre:   l.producto_nombre,
            categoria:         l.categoria,
            unidad:            l.unidad,
            cantidad_recibida: Number(l.cantidad),
            precio_unitario:   l.precio_unitario,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Error al guardar');

      showToast('Recepción registrada.', 'success');
      setRecepcionOpen(false);
      await fetchRemitos(fechas.desde, fechas.hasta);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo guardar la recepción.', 'error');
    } finally {
      setGuardandoRecepcion(false);
    }
  };

  // ── Devolución ──────────────────────────────────────────────────────────────

  const abrirDevolucion = (remito: FanzolatoRemito) => {
    setDevoluciones(
      Object.fromEntries(
        (remito.items ?? []).map((it) => [
          it.id,
          Number(it.cantidad_devuelta) > 0 ? formatCantidad(Number(it.cantidad_devuelta)) : '',
        ])
      )
    );
    setDevolucionTarget(remito);
  };

  const guardarDevolucion = async () => {
    if (!devolucionTarget) return;

    const items = devolucionTarget.items ?? [];
    for (const it of items) {
      const valor = Number(devoluciones[it.id] || 0);
      if (valor < 0 || Number.isNaN(valor)) {
        showToast(`Cantidad inválida en "${it.producto_nombre}".`, 'error');
        return;
      }
      if (valor > Number(it.cantidad_recibida)) {
        showToast(`No podés devolver más de lo recibido en "${it.producto_nombre}".`, 'error');
        return;
      }
    }

    setGuardandoDevolucion(true);
    try {
      const res = await fetch(`/api/fanzolato/remitos?id=${devolucionTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario,
          estado: 'cerrado',
          items: items.map((it) => ({
            id: it.id,
            cantidad_devuelta: Number(devoluciones[it.id] || 0),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Error al guardar');

      showToast('Devolución del día registrada.', 'success');
      setDevolucionTarget(null);
      await fetchRemitos(fechas.desde, fechas.hasta);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo guardar la devolución.', 'error');
    } finally {
      setGuardandoDevolucion(false);
    }
  };

  const reabrirRemito = async (remito: FanzolatoRemito) => {
    try {
      const res = await fetch(`/api/fanzolato/remitos?id=${remito.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'abierto' }),
      });
      if (!res.ok) throw new Error();
      showToast('Remito reabierto.', 'success');
      await fetchRemitos(fechas.desde, fechas.hasta);
    } catch {
      showToast('No se pudo reabrir el remito.', 'error');
    }
  };

  const eliminarRemito = async () => {
    if (!deleteTarget) return;
    setEliminando(true);
    try {
      const res = await fetch(`/api/fanzolato/remitos?id=${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      showToast('Remito eliminado.', 'success');
      setDeleteTarget(null);
      await fetchRemitos(fechas.desde, fechas.hasta);
    } catch {
      showToast('No se pudo eliminar el remito.', 'error');
    } finally {
      setEliminando(false);
    }
  };

  const toggleExpandido = (id: string) =>
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5 p-6">
      {/* Filtros + acción */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-zinc-400">Desde</label>
            <input
              type="date"
              value={fechas.desde}
              onChange={(e) => setFechas((p) => ({ ...p, desde: e.target.value }))}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-zinc-400">Hasta</label>
            <input
              type="date"
              value={fechas.hasta}
              onChange={(e) => setFechas((p) => ({ ...p, hasta: e.target.value }))}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            />
          </div>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={abrirRecepcion}
            className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition hover:bg-orange-700"
          >
            <PackageCheck className="h-4 w-4" />
            Registrar recepción
          </button>
        )}
      </div>

      {/* Resumen del período */}
      {remitos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
            <p className="text-xs font-bold text-zinc-400">Unidades recibidas</p>
            <p className="mt-1 text-2xl font-bold text-zinc-700 dark:text-zinc-200">{formatCantidad(totales.recibido)}</p>
          </div>
          <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
            <p className="text-xs font-bold text-zinc-400">Unidades devueltas</p>
            <p className="mt-1 text-2xl font-bold text-rose-600 dark:text-rose-400">{formatCantidad(totales.devuelto)}</p>
          </div>
          <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
            <p className="text-xs font-bold text-zinc-400">Vendido (valorizado)</p>
            <p className="mt-1 text-2xl font-bold text-brand">{formatMoneda(totales.valorVendido)}</p>
          </div>
          <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
            <p className="text-xs font-bold text-zinc-400">Devuelto (valorizado)</p>
            <p className="mt-1 text-2xl font-bold text-zinc-500 dark:text-zinc-400">{formatMoneda(totales.valorDevuelto)}</p>
          </div>
        </div>
      )}

      {/* Lista de remitos */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
      ) : remitos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
          <p className="text-sm">Sin remitos registrados en este período</p>
        </div>
      ) : (
        <div className="space-y-3">
          {remitos.map((remito) => {
            const abierto = expandidos.has(remito.id);
            const items   = remito.items ?? [];
            const totalRemito = items.reduce((s, it) => s + valorizado(it), 0);
            const sinDevolucion = items.every((it) => Number(it.cantidad_devuelta) === 0);

            // Otro remito del mismo día ya se llevó la devolución
            const devolucionDelDia = devolucionPorFecha.get(remito.fecha);
            const bloqueadoPorOtro = Boolean(devolucionDelDia) && devolucionDelDia!.id !== remito.id;

            return (
              <div
                key={remito.id}
                className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
              >
                {/* Cabecera */}
                <div className="flex flex-wrap items-center gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => toggleExpandido(remito.id)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    {abierto
                      ? <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
                      : <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
                          {formatFechaDisplay(remito.fecha)}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300">
                          {remito.turno}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                            remito.estado === 'cerrado'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                          }`}
                        >
                          {remito.estado === 'cerrado' ? 'Cerrado' : 'Falta devolución'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-zinc-400">
                        {items.length} {items.length === 1 ? 'producto' : 'productos'}
                        {' · recibió '}{remito.usuario_recepcion}
                        {remito.devuelto_at && remito.usuario_devolucion
                          ? ` · devolvió ${remito.usuario_devolucion} ${formatHora(remito.devuelto_at)}`
                          : ''}
                      </p>
                    </div>
                  </button>

                  <div className="text-right">
                    <p className="text-xs font-bold text-zinc-400">Vendido</p>
                    <p className="text-lg font-bold text-brand">{formatMoneda(totalRemito)}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canWrite && remito.estado === 'abierto' && !bloqueadoPorOtro && (
                      <button
                        type="button"
                        onClick={() => abrirDevolucion(remito)}
                        className="flex items-center gap-2 rounded-xl border-2 border-zinc-200 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:text-zinc-200"
                      >
                        <PackageMinus className="h-4 w-4" />
                        Cargar devolución
                      </button>
                    )}
                    {remito.estado === 'abierto' && bloqueadoPorOtro && (
                      <span className="max-w-52 text-right text-xs font-semibold text-zinc-400">
                        La devolución del día se cargó en el turno {devolucionDelDia!.turno}
                      </span>
                    )}
                    {canEditDelete && remito.estado === 'cerrado' && (
                      <button
                        type="button"
                        onClick={() => reabrirRemito(remito)}
                        title="Reabrir remito"
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-700"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                    {canEditDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(remito)}
                        title="Eliminar remito"
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Detalle */}
                {abierto && (
                  <div className="border-t border-zinc-100 dark:border-zinc-700">
                    {remito.notas && (
                      <p className="border-b border-zinc-100 px-4 py-2 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        {remito.notas}
                      </p>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-zinc-100 bg-zinc-50 text-xs font-bold text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/50">
                            <th className="px-4 py-2 text-left">Producto</th>
                            <th className="px-4 py-2 text-right">Recibido</th>
                            <th className="px-4 py-2 text-right">Devuelto</th>
                            <th className="px-4 py-2 text-right">Vendido</th>
                            <th className="px-4 py-2 text-right">Valorizado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((it) => (
                            <tr key={it.id} className="border-b border-zinc-50 last:border-0 dark:border-zinc-800">
                              <td className="px-4 py-2 text-sm text-zinc-800 dark:text-zinc-100">
                                {it.producto_nombre}
                                {it.categoria && (
                                  <span className="ml-2 text-xs text-zinc-400">{it.categoria}</span>
                                )}
                              </td>
                              <td className="px-4 py-2 text-right text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                                {formatCantidad(Number(it.cantidad_recibida))} {it.unidad}
                              </td>
                              <td className="px-4 py-2 text-right text-sm font-semibold text-rose-600 dark:text-rose-400">
                                {sinDevolucion && remito.estado === 'abierto'
                                  ? <span className="text-zinc-300 dark:text-zinc-600">—</span>
                                  : `${formatCantidad(Number(it.cantidad_devuelta))} ${it.unidad}`}
                              </td>
                              <td className="px-4 py-2 text-right text-sm font-bold text-zinc-900 dark:text-zinc-50">
                                {formatCantidad(vendido(it))} {it.unidad}
                              </td>
                              <td className="px-4 py-2 text-right text-sm font-semibold text-brand">
                                {formatMoneda(valorizado(it))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal recepción ────────────────────────────────────────────────── */}
      {recepcionOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md bg-white shadow-xl dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">Mercadería recibida de Casa Central</h2>
                  <p className="text-xs text-zinc-400">
                    Turno {turnoSesion ?? '—'} · {usuario}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRecepcionOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-zinc-400">Fecha</label>
                  <input
                    type="date"
                    value={recepcionFecha}
                    onChange={(e) => setRecepcionFecha(e.target.value)}
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  />
                </div>

                {/* Buscador */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar producto para agregar..."
                    className="w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  {resultadosBusqueda.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-800">
                      {resultadosBusqueda.map((p) => (
                        <button
                          key={p.id ?? p.nombre}
                          type="button"
                          onClick={() => agregarLinea(p)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm transition hover:bg-zinc-50 dark:hover:bg-zinc-700"
                        >
                          <span className="truncate text-zinc-800 dark:text-zinc-100">{p.nombre}</span>
                          <span className="shrink-0 text-xs font-semibold text-zinc-400">
                            {formatMoneda(Number(p.precio))}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Líneas */}
                {borrador.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-10 text-zinc-400 dark:border-zinc-700">
                    <Plus className="mb-2 h-5 w-5" />
                    <p className="text-sm">Buscá productos para armar el remito</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {borrador.map((l) => (
                      <div
                        key={l.key}
                        className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">{l.producto_nombre}</p>
                          <p className="text-xs text-zinc-400">{formatMoneda(l.precio_unitario)} / {l.unidad}</p>
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={l.cantidad}
                          onChange={(e) => setCantidadLinea(l.key, e.target.value)}
                          placeholder="0"
                          className="w-24 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3 py-1.5 text-right text-sm font-bold focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                        <span className="w-8 text-xs font-bold text-zinc-400">{l.unidad}</span>
                        <button
                          type="button"
                          onClick={() => quitarLinea(l.key)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  value={recepcionNotas}
                  onChange={(e) => setRecepcionNotas(e.target.value)}
                  rows={2}
                  placeholder="Notas del remito (opcional)"
                  className="w-full resize-none rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <div>
                  <p className="text-xs font-bold text-zinc-400">Total valorizado</p>
                  <p className="text-lg font-bold text-brand">{formatMoneda(totalBorrador)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRecepcionOpen(false)}
                    className="rounded-xl border-2 border-zinc-200 px-4 py-2 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={guardarRecepcion}
                    disabled={guardandoRecepcion || borrador.length === 0}
                    className="rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {guardandoRecepcion ? 'Guardando...' : 'Guardar recepción'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Modal devolución ───────────────────────────────────────────────── */}
      {devolucionTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md bg-white shadow-xl dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">Mercadería devuelta a Casa Central</h2>
                  <p className="text-xs text-zinc-400">
                    Remito del {formatFechaDisplay(devolucionTarget.fecha)} · turno {devolucionTarget.turno}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDevolucionTarget(null)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
                {(devolucionTarget.items ?? []).map((it) => {
                  const dev = Number(devoluciones[it.id] || 0);
                  const restante = Number(it.cantidad_recibida) - dev;
                  const excede = dev > Number(it.cantidad_recibida);
                  return (
                    <div
                      key={it.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">{it.producto_nombre}</p>
                        <p className="text-xs text-zinc-400">
                          Recibido {formatCantidad(Number(it.cantidad_recibida))} {it.unidad}
                          {' · vendido '}
                          <span className={excede ? 'text-rose-500' : 'font-semibold text-zinc-500 dark:text-zinc-300'}>
                            {formatCantidad(restante)} {it.unidad}
                          </span>
                        </p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={Number(it.cantidad_recibida)}
                        step="any"
                        inputMode="decimal"
                        value={devoluciones[it.id] ?? ''}
                        onChange={(e) =>
                          setDevoluciones((prev) => ({ ...prev, [it.id]: e.target.value }))
                        }
                        placeholder="0"
                        className={`w-24 rounded-xl border-2 bg-zinc-50 px-3 py-1.5 text-right text-sm font-bold focus:outline-none dark:bg-zinc-900 dark:text-zinc-100 ${
                          excede
                            ? 'border-rose-400 focus:border-rose-500'
                            : 'border-zinc-200 focus:border-brand dark:border-zinc-700'
                        }`}
                      />
                      <span className="w-8 text-xs font-bold text-zinc-400">{it.unidad}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <p className="max-w-xs text-xs text-zinc-400">
                  Se carga una sola vez por día. Al guardarla, el remito queda cerrado.
                </p>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDevolucionTarget(null)}
                    className="rounded-xl border-2 border-zinc-200 px-4 py-2 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={guardarDevolucion}
                    disabled={guardandoDevolucion}
                    className="rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {guardandoDevolucion ? 'Guardando...' : 'Registrar devolución del día'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmationModal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={eliminarRemito}
        title="Eliminar remito"
        message={
          deleteTarget
            ? `Se eliminará el remito del ${formatFechaDisplay(deleteTarget.fecha)} (turno ${deleteTarget.turno}) y todas sus líneas. Esta acción no se puede deshacer.`
            : ''
        }
        confirmText={eliminando ? 'Eliminando...' : 'Eliminar'}
        isDangerous
      />
    </div>
  );
}
