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

const formatFechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: '2-digit', month: 'long' })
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

/** Un producto visto a nivel del día: suma lo que entró por todos los remitos. */
type ItemConsolidado = {
  producto_nombre:   string;
  categoria:         string | null;
  unidad:            string;
  precio_unitario:   number;
  cantidad_recibida: number;
  cantidad_devuelta: number;
};

/**
 * La devolución es del día, así que la lista se agrupa por fecha: cada grupo
 * junta los remitos de esa jornada y consolida sus productos.
 */
type GrupoDia = {
  fecha:              string;
  remitos:            FanzolatoRemito[];
  consolidado:        ItemConsolidado[];
  devuelta:           boolean;
  usuarioDevolucion:  string | null;
  devueltoAt:         string | null;
  totalVendido:       number;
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

  // Modal de devolución del día
  const [devolucionTarget, setDevolucionTarget] = useState<GrupoDia | null>(null);
  const [devoluciones, setDevoluciones] = useState<Record<string, string>>({});
  const [guardandoDevolucion, setGuardandoDevolucion] = useState(false);

  // Eliminación / deshacer
  const [deleteTarget, setDeleteTarget] = useState<FanzolatoRemito | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [deshacerTarget, setDeshacerTarget] = useState<GrupoDia | null>(null);
  const [deshaciendo, setDeshaciendo] = useState(false);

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

  // ── Agrupación por día ──────────────────────────────────────────────────────

  const dias = useMemo<GrupoDia[]>(() => {
    const porFecha = new Map<string, FanzolatoRemito[]>();
    for (const remito of remitos) {
      const lista = porFecha.get(remito.fecha) ?? [];
      lista.push(remito);
      porFecha.set(remito.fecha, lista);
    }

    return [...porFecha.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([fecha, delDia]) => {
        // Un mismo producto puede haber entrado en varios remitos del día
        const acumulado = new Map<string, ItemConsolidado>();
        for (const remito of delDia) {
          for (const item of remito.items ?? []) {
            const previo = acumulado.get(item.producto_nombre);
            if (previo) {
              previo.cantidad_recibida += Number(item.cantidad_recibida);
              previo.cantidad_devuelta += Number(item.cantidad_devuelta);
            } else {
              acumulado.set(item.producto_nombre, {
                producto_nombre:   item.producto_nombre,
                categoria:         item.categoria,
                unidad:            item.unidad,
                precio_unitario:   Number(item.precio_unitario),
                cantidad_recibida: Number(item.cantidad_recibida),
                cantidad_devuelta: Number(item.cantidad_devuelta),
              });
            }
          }
        }

        const conDevolucion = delDia.find((r) => r.devuelto_at);
        const consolidado = [...acumulado.values()].sort((a, b) =>
          a.producto_nombre.localeCompare(b.producto_nombre, 'es')
        );

        return {
          fecha,
          remitos:           delDia,
          consolidado,
          devuelta:          Boolean(conDevolucion),
          usuarioDevolucion: conDevolucion?.usuario_devolucion ?? null,
          devueltoAt:        conDevolucion?.devuelto_at ?? null,
          totalVendido: consolidado.reduce(
            (s, it) => s + (it.cantidad_recibida - it.cantidad_devuelta) * it.precio_unitario,
            0
          ),
        };
      });
  }, [remitos]);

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

  // ── Devolución del día ──────────────────────────────────────────────────────

  const abrirDevolucion = (dia: GrupoDia) => {
    setDevoluciones(
      Object.fromEntries(
        dia.consolidado.map((it) => [
          it.producto_nombre,
          it.cantidad_devuelta > 0 ? formatCantidad(it.cantidad_devuelta) : '',
        ])
      )
    );
    setDevolucionTarget(dia);
  };

  const guardarDevolucion = async () => {
    if (!devolucionTarget) return;

    for (const it of devolucionTarget.consolidado) {
      const valor = Number(devoluciones[it.producto_nombre] || 0);
      if (Number.isNaN(valor) || valor < 0) {
        showToast(`Cantidad inválida en "${it.producto_nombre}".`, 'error');
        return;
      }
      if (valor > it.cantidad_recibida) {
        showToast(`No podés devolver más de lo recibido en "${it.producto_nombre}".`, 'error');
        return;
      }
    }

    setGuardandoDevolucion(true);
    try {
      const res = await fetch('/api/fanzolato/remitos/devolucion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha:   devolucionTarget.fecha,
          usuario,
          items: devolucionTarget.consolidado.map((it) => ({
            producto_nombre:   it.producto_nombre,
            cantidad_devuelta: Number(devoluciones[it.producto_nombre] || 0),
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

  const deshacerDevolucion = async () => {
    if (!deshacerTarget) return;
    setDeshaciendo(true);
    try {
      const res = await fetch(
        `/api/fanzolato/remitos/devolucion?fecha=${deshacerTarget.fecha}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error();
      showToast('Devolución deshecha. El día quedó abierto para corregirla.', 'success');
      setDeshacerTarget(null);
      await fetchRemitos(fechas.desde, fechas.hasta);
    } catch {
      showToast('No se pudo deshacer la devolución.', 'error');
    } finally {
      setDeshaciendo(false);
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

  const totalDevolucionModal = useMemo(() => {
    if (!devolucionTarget) return 0;
    return devolucionTarget.consolidado.reduce(
      (s, it) => s + (Number(devoluciones[it.producto_nombre] || 0) * it.precio_unitario),
      0
    );
  }, [devolucionTarget, devoluciones]);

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

      {/* Lista agrupada por día */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
      ) : dias.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
          <p className="text-sm">Sin remitos registrados en este período</p>
        </div>
      ) : (
        <div className="space-y-6">
          {dias.map((dia) => (
            <div key={dia.fecha} className="space-y-2">

              {/* Encabezado del día — la devolución vive acá, no en el remito */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-200 pb-2 dark:border-zinc-700">
                <h3 className="text-sm font-bold capitalize text-zinc-900 dark:text-zinc-50">
                  {formatFechaLarga(dia.fecha)}
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    dia.devuelta
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                  }`}
                >
                  {dia.devuelta ? 'Devolución cargada' : 'Falta la devolución'}
                </span>

                {dia.devuelta && dia.usuarioDevolucion && dia.devueltoAt && (
                  <span className="text-xs text-zinc-400">
                    {dia.usuarioDevolucion} · {formatHora(dia.devueltoAt)}
                  </span>
                )}

                <span className="ml-auto text-sm font-bold text-brand">
                  {formatMoneda(dia.totalVendido)}
                </span>

                {canWrite && !dia.devuelta && (
                  <button
                    type="button"
                    onClick={() => abrirDevolucion(dia)}
                    className="flex items-center gap-2 rounded-xl border-2 border-zinc-200 px-3 py-1.5 text-xs font-bold text-zinc-700 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:text-zinc-200"
                  >
                    <PackageMinus className="h-4 w-4" />
                    Registrar devolución del día
                  </button>
                )}

                {canEditDelete && dia.devuelta && (
                  <button
                    type="button"
                    onClick={() => setDeshacerTarget(dia)}
                    title="Deshacer la devolución de este día"
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Remitos de esa jornada */}
              {dia.remitos.map((remito) => {
                const abierto = expandidos.has(remito.id);
                const items   = remito.items ?? [];

                return (
                  <div
                    key={remito.id}
                    className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
                  >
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
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300">
                              Turno {remito.turno}
                            </span>
                            <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                              {items.length} {items.length === 1 ? 'producto' : 'productos'}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-zinc-400">
                            Recibió {remito.usuario_recepcion} · {formatHora(remito.created_at)}
                          </p>
                        </div>
                      </button>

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
                                    {dia.devuelta
                                      ? `${formatCantidad(Number(it.cantidad_devuelta))} ${it.unidad}`
                                      : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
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
          ))}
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

      {/* ── Modal devolución del día ───────────────────────────────────────── */}
      {devolucionTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md bg-white shadow-xl dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">Devolución a Casa Central</h2>
                  <p className="text-xs capitalize text-zinc-400">
                    {formatFechaLarga(devolucionTarget.fecha)}
                    <span className="normal-case">
                      {' · '}todo lo que entró en el día
                      {devolucionTarget.remitos.length > 1
                        ? ` (${devolucionTarget.remitos.length} remitos)`
                        : ''}
                    </span>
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
                {devolucionTarget.consolidado.map((it) => {
                  const dev    = Number(devoluciones[it.producto_nombre] || 0);
                  const excede = dev > it.cantidad_recibida;
                  const queda  = it.cantidad_recibida - dev;
                  return (
                    <div
                      key={it.producto_nombre}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">{it.producto_nombre}</p>
                        <p className="text-xs text-zinc-400">
                          Llegaron {formatCantidad(it.cantidad_recibida)} {it.unidad}
                          {' · vendido '}
                          <span className={excede ? 'text-rose-500' : 'font-semibold text-zinc-500 dark:text-zinc-300'}>
                            {formatCantidad(queda)} {it.unidad}
                          </span>
                        </p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={it.cantidad_recibida}
                        step="any"
                        inputMode="decimal"
                        value={devoluciones[it.producto_nombre] ?? ''}
                        onChange={(e) =>
                          setDevoluciones((prev) => ({ ...prev, [it.producto_nombre]: e.target.value }))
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
                <div>
                  <p className="text-xs font-bold text-zinc-400">Devuelto · valorizado</p>
                  <p className="text-lg font-bold text-zinc-700 dark:text-zinc-200">{formatMoneda(totalDevolucionModal)}</p>
                  <p className="mt-1 max-w-xs text-xs text-zinc-400">
                    Se carga una sola vez por día. Al guardarla, la jornada queda cerrada.
                  </p>
                </div>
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

      <ConfirmationModal
        isOpen={deshacerTarget !== null}
        onClose={() => setDeshacerTarget(null)}
        onConfirm={deshacerDevolucion}
        title="Deshacer la devolución del día"
        message={
          deshacerTarget
            ? `Se borrarán las cantidades devueltas del ${formatFechaDisplay(deshacerTarget.fecha)} y la jornada volverá a quedar abierta para cargarla de nuevo. Lo recibido no se toca.`
            : ''
        }
        confirmText={deshaciendo ? 'Deshaciendo...' : 'Deshacer'}
        isDangerous
      />
    </div>
  );
}
