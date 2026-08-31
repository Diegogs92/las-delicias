'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Coins,
  PackageCheck,
  PackageMinus,
  PackageOpen,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { DashboardKpi } from '@/components/DashboardKpi';
import { hoyIsoLocal } from '@/lib/fechas';
import type { FanzolatoRemito, FanzolotoTurno } from '@/types/database';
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

/** Facturas y paquetes se cuentan de a uno; kilos y gramos admiten fracción. */
const esUnidadEntera = (unidad: string) => unidad === 'u' || unidad === 'paq';

const formatCantidadUnidad = (n: number, unidad: string) =>
  esUnidadEntera(unidad) ? String(Math.round(n)) : formatCantidad(n);

/**
 * Sumar unidades de distinta medida da un número sin significado (66 facturas
 * más 0,2 kg no son 66,2 de nada), así que cada medida se cuenta por separado.
 */
const resumenUnidades = (porUnidad: Map<string, number>) =>
  [...porUnidad.entries()]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([unidad, n]) => `${formatCantidadUnidad(n, unidad)} ${unidad}`)
    .join(' · ');

const formatFechaDisplay = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    .format(new Date(`${iso}T12:00:00`));

const formatFechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: '2-digit', month: 'long' })
    .format(new Date(`${iso}T12:00:00`));

const formatHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

const isoSumandoDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Nadie quiere tipear dos fechas para mirar el día de hoy. */
const PRESETS: { label: string; rango: (hoy: string) => { desde: string; hasta: string } }[] = [
  { label: 'Hoy',      rango: (hoy) => ({ desde: hoy, hasta: hoy }) },
  { label: 'Ayer',     rango: (hoy) => ({ desde: isoSumandoDias(hoy, -1), hasta: isoSumandoDias(hoy, -1) }) },
  { label: '7 días',   rango: (hoy) => ({ desde: isoSumandoDias(hoy, -6), hasta: hoy }) },
  { label: 'Este mes', rango: (hoy) => ({ desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }) },
];

const getProductoUnidad = (prod: SalonPrecio) => {
  if (prod.permite_kg)  return 'kg';
  if (prod.permite_gr)  return 'gr';
  if (prod.permite_paq) return 'paq';
  return 'u';
};

type CantidadesItem = {
  cantidad_recibida: number | string;
  cantidad_devuelta: number | string;
  precio_unitario:   number | string;
};

/* El punto de color agrupa la lista de un vistazo: las tres pizzas comparten
   color aunque estén separadas por otros productos. El color sale de un hash
   del nombre de la categoría y no de su posición, así una categoría conserva
   su color aunque cambie el surtido del día o el orden de la lista. */
const COLORES_CATEGORIA = [
  'bg-amber-500',
  'bg-sky-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-teal-500',
  'bg-orange-500',
  'bg-indigo-500',
];

const colorCategoria = (categoria: string | null) => {
  if (!categoria) return 'bg-zinc-300 dark:bg-zinc-600';
  let hash = 0;
  for (let i = 0; i < categoria.length; i += 1) {
    hash = (hash * 31 + categoria.charCodeAt(i)) >>> 0;
  }
  return COLORES_CATEGORIA[hash % COLORES_CATEGORIA.length];
};

const vendido = (item: CantidadesItem) =>
  Number(item.cantidad_recibida) - Number(item.cantidad_devuelta);

const valorizado = (item: CantidadesItem) =>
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
  esHoy:              boolean;
  remitos:            FanzolatoRemito[];
  consolidado:        ItemConsolidado[];
  devuelta:           boolean;
  usuarioDevolucion:  string | null;
  devueltoAt:         string | null;
  recibidasPorUnidad: Map<string, number>;
  devueltasPorUnidad: Map<string, number>;
  totalRecibido:      number;
  totalVendido:       number;
  totalDevuelto:      number;
};

const agruparPorUnidad = (
  items: ItemConsolidado[],
  cantidad: (it: ItemConsolidado) => number
) => {
  const mapa = new Map<string, number>();
  for (const it of items) mapa.set(it.unidad, (mapa.get(it.unidad) ?? 0) + cantidad(it));
  return mapa;
};

interface RemitosSectionProps {
  productos:    SalonPrecio[];
  turnoSesion:  FanzolotoTurno | null;
  usuario:      string;
  canWrite:     boolean;
  canEditDelete: boolean;
  showToast:    (mensaje: string, tipo?: 'success' | 'error' | 'info') => void;
}

/**
 * Agrupa remitos por jornada y consolida sus productos. Vive fuera del
 * componente porque se usa dos veces: sobre lo que se ve (que puede estar
 * filtrado) y sobre el día completo, que es lo único válido para devolver.
 */
const agruparPorDia = (remitos: FanzolatoRemito[], fechaHoy: string): GrupoDia[] => {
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
        esHoy:             fecha === fechaHoy,
        remitos:           delDia,
        consolidado,
        devuelta:          Boolean(conDevolucion),
        usuarioDevolucion: conDevolucion?.usuario_devolucion ?? null,
        devueltoAt:        conDevolucion?.devuelto_at ?? null,
        recibidasPorUnidad: agruparPorUnidad(consolidado, (it) => it.cantidad_recibida),
        devueltasPorUnidad: agruparPorUnidad(consolidado, (it) => it.cantidad_devuelta),
        totalRecibido:      consolidado.reduce((s, it) => s + it.cantidad_recibida * it.precio_unitario, 0),
        totalVendido:       consolidado.reduce((s, it) => s + valorizado(it), 0),
        totalDevuelto:      consolidado.reduce((s, it) => s + it.cantidad_devuelta * it.precio_unitario, 0),
      };
    });
};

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

  // Filtro por producto: vale para toda la sección, así que recorta los remitos
  // antes de agruparlos y todo lo derivado (totales, barras, detalle) lo respeta.
  const [filtroProducto, setFiltroProducto] = useState('');
  const [busquedaFiltro, setBusquedaFiltro] = useState('');
  const [filtroAbierto, setFiltroAbierto]   = useState(false);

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

  // ── Filtro por producto ─────────────────────────────────────────────────────

  const productosDelPeriodo = useMemo(() => {
    const nombres = new Set<string>();
    for (const remito of remitos) {
      for (const item of remito.items ?? []) nombres.add(item.producto_nombre);
    }
    return [...nombres].sort((a, b) => a.localeCompare(b, 'es'));
  }, [remitos]);

  const sugerenciasFiltro = useMemo(() => {
    const q = normalizeStr(busquedaFiltro.trim());
    const base = q
      ? productosDelPeriodo.filter((n) => normalizeStr(n).includes(q))
      : productosDelPeriodo;
    return base.slice(0, 8);
  }, [busquedaFiltro, productosDelPeriodo]);

  const remitosVisibles = useMemo(() => {
    if (!filtroProducto) return remitos;
    return remitos
      .map((remito) => ({
        ...remito,
        items: (remito.items ?? []).filter((it) => it.producto_nombre === filtroProducto),
      }))
      .filter((remito) => remito.items.length > 0);
  }, [remitos, filtroProducto]);

  const limpiarFiltroProducto = () => {
    setFiltroProducto('');
    setBusquedaFiltro('');
  };

  // ── Agrupación por día ──────────────────────────────────────────────────────

  const dias = useMemo(() => agruparPorDia(remitosVisibles, fechaHoy), [remitosVisibles, fechaHoy]);

  /**
   * La devolución es de la jornada entera: si se carga desde una vista filtrada,
   * los productos ocultos quedarían en cero y el día se cerraría igual.
   */
  const diasCompletos = useMemo(
    () => (filtroProducto ? agruparPorDia(remitos, fechaHoy) : dias),
    [filtroProducto, remitos, fechaHoy, dias]
  );

  const diasSinDevolucion = useMemo(() => dias.filter((d) => !d.devuelta), [dias]);

  // ── Totales del período ─────────────────────────────────────────────────────

  // Lo vendido solo se conoce en los días ya cerrados con su devolución: en un
  // día abierto todavía puede entrar mercadería o volver a Casa Central.
  const totales = useMemo(() => {
    const recibidasPorUnidad = new Map<string, number>();
    const devueltasPorUnidad = new Map<string, number>();
    let valorRecibido = 0, valorRecibidoCerrado = 0, valorVendido = 0, valorDevuelto = 0;
    let diasAbiertos = 0;

    const acumular = (destino: Map<string, number>, origen: Map<string, number>) => {
      for (const [unidad, n] of origen) destino.set(unidad, (destino.get(unidad) ?? 0) + n);
    };

    for (const dia of dias) {
      acumular(recibidasPorUnidad, dia.recibidasPorUnidad);
      valorRecibido += dia.totalRecibido;
      if (!dia.devuelta) {
        diasAbiertos += 1;
        continue;
      }
      acumular(devueltasPorUnidad, dia.devueltasPorUnidad);
      valorRecibidoCerrado += dia.totalRecibido;
      valorVendido         += dia.totalVendido;
      valorDevuelto        += dia.totalDevuelto;
    }

    // El porcentaje también va sobre plata: mezclar kilos con unidades lo falsea.
    const pctVendido = valorRecibidoCerrado > 0
      ? Math.round((valorVendido / valorRecibidoCerrado) * 100)
      : 0;

    return {
      recibidasPorUnidad,
      devueltasPorUnidad,
      valorRecibido,
      valorVendido,
      valorDevuelto,
      diasAbiertos,
      pctVendido,
    };
  }, [dias]);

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
    const conDecimales = borrador.find(
      (l) => esUnidadEntera(l.unidad) && !Number.isInteger(Number(l.cantidad))
    );
    if (conDecimales) {
      showToast(
        `"${conDecimales.producto_nombre}" se cuenta de a ${conDecimales.unidad}: no lleva decimales.`,
        'error'
      );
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

  const abrirDevolucion = (diaVisible: GrupoDia) => {
    const dia = diasCompletos.find((d) => d.fecha === diaVisible.fecha) ?? diaVisible;
    setDevoluciones(
      Object.fromEntries(
        dia.consolidado.map((it) => [
          it.producto_nombre,
          it.cantidad_devuelta > 0 ? formatCantidadUnidad(it.cantidad_devuelta, it.unidad) : '',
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
      if (esUnidadEntera(it.unidad) && !Number.isInteger(valor)) {
        showToast(
          `"${it.producto_nombre}" se cuenta de a ${it.unidad}: no lleva decimales.`,
          'error'
        );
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

  const totalVendidoModal = useMemo(() => {
    if (!devolucionTarget) return 0;
    return devolucionTarget.consolidado.reduce((s, it) => {
      const dev = Number(devoluciones[it.producto_nombre] || 0);
      return s + Math.max(0, it.cantidad_recibida - dev) * it.precio_unitario;
    }, 0);
  }, [devolucionTarget, devoluciones]);

  const totalDevolucionModal = useMemo(() => {
    if (!devolucionTarget) return 0;
    return devolucionTarget.consolidado.reduce(
      (s, it) => s + (Number(devoluciones[it.producto_nombre] || 0) * it.precio_unitario),
      0
    );
  }, [devolucionTarget, devoluciones]);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4 p-6">
      {/* Rango: atajos primero, fechas sueltas después */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-800">
          {PRESETS.map((preset) => {
            const rango  = preset.rango(fechaHoy);
            const activo = fechas.desde === rango.desde && fechas.hasta === rango.hasta;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => setFechas(rango)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  activo
                    ? 'bg-brand text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={fechas.desde}
            onChange={(e) => setFechas((p) => ({ ...p, desde: e.target.value }))}
            className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
          <span className="text-xs font-bold text-zinc-400">a</span>
          <input
            type="date"
            value={fechas.hasta}
            onChange={(e) => setFechas((p) => ({ ...p, hasta: e.target.value }))}
            className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
        </div>

        {filtroProducto ? (
          <span className="flex h-9 items-center gap-1 rounded-full border border-brand/30 bg-brand/10 pl-3 pr-1 text-xs font-bold text-brand">
            <span className="max-w-[14rem] truncate">{filtroProducto}</span>
            <button
              type="button"
              onClick={limpiarFiltroProducto}
              title="Ver todos los productos"
              className="rounded-full p-1 transition hover:bg-brand/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={busquedaFiltro}
              onChange={(e) => setBusquedaFiltro(e.target.value)}
              onFocus={() => setFiltroAbierto(true)}
              onBlur={() => setFiltroAbierto(false)}
              placeholder="Filtrar por producto"
              className="h-9 w-52 rounded-full border border-zinc-200 bg-white pl-8 pr-3 text-sm font-semibold text-zinc-700 placeholder:font-normal placeholder:text-zinc-400 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            />
            {filtroAbierto && sugerenciasFiltro.length > 0 && (
              <div className="absolute z-20 mt-1 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-800">
                {sugerenciasFiltro.map((nombre) => (
                  <button
                    key={nombre}
                    type="button"
                    // onMouseDown corre antes que el blur del input, si no la
                    // lista se cierra y el click nunca llega.
                    onMouseDown={() => {
                      setFiltroProducto(nombre);
                      setBusquedaFiltro('');
                      setFiltroAbierto(false);
                    }}
                    className="block w-full truncate px-3 py-1.5 text-left text-sm text-zinc-700 transition hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    {nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {canWrite && (
          <button
            type="button"
            onClick={abrirRecepcion}
            className="ml-auto flex h-9 items-center gap-2 rounded-full bg-brand px-4 text-sm font-bold text-white transition hover:bg-orange-700"
          >
            <PackageCheck className="h-4 w-4" />
            Registrar recepción
          </button>
        )}
      </div>

      {/* Lo pendiente califica todo el período: va arriba, no adentro del día */}
      {canWrite && diasSinDevolucion.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-900/20">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
            {diasSinDevolucion.length === 1
              ? `Falta la devolución del ${formatFechaDisplay(diasSinDevolucion[0].fecha)}.`
              : `Faltan ${diasSinDevolucion.length} devoluciones en este período.`}{' '}
            <span className="font-normal text-amber-700/80 dark:text-amber-300/80">
              Hasta cargarla no se sabe cuánto se vendió.
            </span>
          </p>
          <button
            type="button"
            onClick={() => abrirDevolucion(diasSinDevolucion[diasSinDevolucion.length - 1])}
            className="ml-auto flex h-9 shrink-0 items-center gap-2 rounded-full bg-amber-500 px-4 text-xs font-bold text-white transition hover:bg-amber-600"
          >
            <PackageMinus className="h-4 w-4" />
            {diasSinDevolucion.length === 1 ? 'Cargarla' : 'Cargar la más vieja'}
          </button>
        </div>
      )}

      {/* Cuánto */}
      {remitosVisibles.length > 0 && (
        <div className="stagger grid grid-cols-2 gap-3 xl:grid-cols-4">
          <DashboardKpi
            label="RECIBIDO"
            value={formatMoneda(totales.valorRecibido)}
            meta={resumenUnidades(totales.recibidasPorUnidad) || 'Sin mercadería'}
            icon={PackageCheck}
          />
          <DashboardKpi
            label="DEVUELTO"
            value={formatMoneda(totales.valorDevuelto)}
            meta={resumenUnidades(totales.devueltasPorUnidad) || 'No volvió nada'}
            icon={PackageMinus}
            accent="rose"
          />
          <DashboardKpi
            label="VENDIDO"
            value={formatMoneda(totales.valorVendido)}
            meta={
              totales.diasAbiertos > 0
                ? `No incluye ${totales.diasAbiertos} ${totales.diasAbiertos === 1 ? 'jornada abierta' : 'jornadas abiertas'}`
                : 'Todas las jornadas cerradas'
            }
            icon={Coins}
            accent="emerald"
          />
          <DashboardKpi
            label="SE VENDIÓ"
            value={`${totales.pctVendido}%`}
            meta="del valor que llegó en jornadas cerradas"
            icon={TrendingUp}
            accent="amber"
          />
        </div>
      )}

      {/* Una tarjeta por jornada: la devolución es del día, así que el día manda */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
      ) : dias.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 py-14 text-center dark:border-zinc-700">
          <PackageOpen className="mb-3 h-8 w-8 text-zinc-300 dark:text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-300">
            {filtroProducto
              ? `"${filtroProducto}" no se movió en este período`
              : 'Sin movimientos en este período'}
          </p>
          {filtroProducto ? (
            <button
              type="button"
              onClick={limpiarFiltroProducto}
              className="mt-3 rounded-full border border-zinc-200 px-4 py-1.5 text-xs font-bold text-zinc-500 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:text-zinc-400"
            >
              Ver todos los productos
            </button>
          ) : (
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Cada vez que llega el camión de Casa Central se registra una recepción. Al cerrar
              el día se carga una sola devolución: la diferencia es lo que se vendió.
            </p>
          )}
        </div>
      ) : (
        <div className="stagger space-y-4">
          {dias.map((dia) => {
            const detalleAbierto = expandidos.has(`recepciones:${dia.fecha}`);
            const pctDia = dia.totalRecibido > 0
              ? (dia.totalVendido / dia.totalRecibido) * 100
              : 0;

            return (
              <div
                key={dia.fecha}
                className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
              >
                {/* Encabezado de la jornada */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold capitalize text-zinc-900 dark:text-zinc-50">
                        {formatFechaLarga(dia.fecha)}
                      </h3>
                      {dia.esHoy && (
                        <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                          Hoy
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {dia.devuelta && dia.usuarioDevolucion && dia.devueltoAt
                        ? `Cerrada por ${dia.usuarioDevolucion} · ${formatHora(dia.devueltoAt)}`
                        : 'Jornada abierta · todavía puede entrar o volver mercadería'}
                    </p>
                  </div>

                  <div className="ml-auto flex items-center gap-3">
                    {dia.devuelta ? (
                      <div className="text-right">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Vendido
                        </p>
                        <p className="text-lg font-bold tabular-nums text-brand">
                          {formatMoneda(dia.totalVendido)}
                        </p>
                      </div>
                    ) : canWrite ? (
                      <button
                        type="button"
                        onClick={() => abrirDevolucion(dia)}
                        className="flex h-9 items-center gap-2 rounded-full bg-amber-500 px-4 text-xs font-bold text-white transition hover:bg-amber-600"
                      >
                        <PackageMinus className="h-4 w-4" />
                        Cargar devolución
                      </button>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        Sin devolución
                      </span>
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
                </div>

                {/* Cuánto de lo que llegó se vendió, de un vistazo */}
                {dia.devuelta && dia.totalRecibido > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3">
                    <div className="h-1.5 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-rose-200 dark:bg-rose-900/40">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${pctDia}%` }} />
                    </div>
                    <p className="shrink-0 text-xs font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                      Se vendió el {Math.round(pctDia)}% de {formatMoneda(dia.totalRecibido)}
                      {dia.totalDevuelto > 0 && (
                        <>
                          <span className="text-zinc-300 dark:text-zinc-600"> · </span>
                          <span className="text-rose-500 dark:text-rose-400">
                            volvieron {resumenUnidades(dia.devueltasPorUnidad)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                )}

                {/* Producto por producto. La cantidad manda: va primera, en columna
                    alineada, para que el ojo baje por los números y no por el texto.
                    El punto de color es la categoría. En el día cerrado la fila suma
                    la barra de proporción vendida: naranja lo vendido, rosa lo que
                    volvió al camión. */}
                <div className="stagger-filas border-t border-zinc-100 dark:border-white/5">
                  {dia.consolidado.map((it) => {
                    const vendidoItem = vendido(it);
                    const pctItem = it.cantidad_recibida > 0
                      ? (vendidoItem / it.cantidad_recibida) * 100
                      : 0;
                    // El titular de la fila cambia con el estado del día: mientras la
                    // jornada está abierta lo único que se sabe es lo que llegó; una
                    // vez cargada la devolución, lo que importa es lo que se vendió.
                    const cantidadTitular = dia.devuelta ? vendidoItem : it.cantidad_recibida;

                    return (
                      <div
                        key={it.producto_nombre}
                        className="relative flex items-center gap-3 overflow-hidden border-b border-zinc-100 px-4 py-2.5 last:border-0 dark:border-white/5"
                      >
                        {dia.devuelta && (
                          <>
                            <span
                              aria-hidden
                              className="absolute inset-y-0 left-0 w-full bg-rose-500/8 dark:bg-rose-500/10"
                            />
                            <span
                              aria-hidden
                              className="barra-proporcion absolute inset-y-0 left-0 w-full bg-brand/10"
                              style={{ '--barra-escala': pctItem / 100 } as CSSProperties}
                            />
                          </>
                        )}

                        {/* Ancho fijo: es lo que alinea los números en una columna. */}
                        <p className="relative w-24 shrink-0 text-right text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                          {formatCantidadUnidad(cantidadTitular, it.unidad)}
                          <span className="ml-1 text-xs font-semibold text-zinc-400">
                            {it.unidad}
                          </span>
                        </p>

                        <span
                          className={`relative h-2 w-2 shrink-0 rounded-full ${colorCategoria(it.categoria)}`}
                          title={it.categoria || 'Sin categoría'}
                        />

                        <div className="relative min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-700 dark:text-zinc-200">
                            {it.producto_nombre}
                          </p>
                          {/* Mientras la jornada está abierta no hay desglose que
                              contar: lo que llegó ya es el número de la izquierda. */}
                          {dia.devuelta && (
                            <p className="mt-0.5 text-xs tabular-nums text-zinc-400">
                              Llegaron {formatCantidadUnidad(it.cantidad_recibida, it.unidad)} {it.unidad}
                              {' · volvieron '}
                              {formatCantidadUnidad(it.cantidad_devuelta, it.unidad)} {it.unidad}
                            </p>
                          )}
                        </div>

                        {dia.devuelta && (
                          <p className="relative shrink-0 text-right text-xs font-semibold tabular-nums text-brand">
                            {formatMoneda(valorizado(it))}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Las recepciones son el respaldo del día, no el titular */}
                <button
                  type="button"
                  onClick={() => toggleExpandido(`recepciones:${dia.fecha}`)}
                  className="flex w-full items-center gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-2.5 text-left text-xs font-bold text-zinc-500 transition hover:text-zinc-800 dark:border-white/5 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {detalleAbierto
                    ? <ChevronDown className="h-4 w-4 shrink-0" />
                    : <ChevronRight className="h-4 w-4 shrink-0" />}
                  {dia.remitos.length} {dia.remitos.length === 1 ? 'recepción' : 'recepciones'}
                  <span className="truncate font-normal text-zinc-400">
                    · {dia.remitos.map((r) => `${r.turno} ${formatHora(r.created_at)}`).join(' · ')}
                  </span>
                </button>

                {detalleAbierto && (
                  <div className="space-y-2 border-t border-zinc-100 bg-zinc-50 p-4 dark:border-white/5 dark:bg-zinc-900/40">
                    {dia.remitos.map((remito) => (
                      <div
                        key={remito.id}
                        className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300">
                            Turno {remito.turno}
                          </span>
                          <span className="truncate text-xs text-zinc-400">
                            {remito.usuario_recepcion} · {formatHora(remito.created_at)}
                          </span>
                          {canEditDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(remito)}
                              title="Eliminar esta recepción"
                              className="ml-auto rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {remito.notas && (
                          <p className="mt-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-500 dark:bg-zinc-900/50 dark:text-zinc-400">
                            {remito.notas}
                          </p>
                        )}

                        <div className="mt-2 space-y-1">
                          {(remito.items ?? []).map((it) => (
                            <div key={it.id} className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="truncate text-zinc-700 dark:text-zinc-200">
                                {it.producto_nombre}
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums text-zinc-500 dark:text-zinc-300">
                                {formatCantidadUnidad(Number(it.cantidad_recibida), it.unidad)} {it.unidad}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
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
                          step={esUnidadEntera(l.unidad) ? '1' : 'any'}
                          inputMode={esUnidadEntera(l.unidad) ? 'numeric' : 'decimal'}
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
                      {filtroProducto ? ', no solo el producto filtrado' : ''}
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

              <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-2.5 dark:border-white/5">
                <p className="text-xs text-zinc-400">
                  Cargá lo que se lleva el camión. Lo que no devolvés, se vendió.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setDevoluciones(
                      Object.fromEntries(
                        devolucionTarget.consolidado.map((it) => [it.producto_nombre, ''])
                      )
                    )
                  }
                  className="shrink-0 rounded-full border border-zinc-200 px-3 py-1 text-xs font-bold text-zinc-500 transition hover:border-brand hover:text-brand dark:border-zinc-700 dark:text-zinc-400"
                >
                  No volvió nada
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
                      className={`rounded-xl border bg-white px-3 py-2.5 dark:bg-zinc-800 ${
                        excede
                          ? 'border-rose-400 dark:border-rose-700'
                          : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                            {it.producto_nombre}
                          </p>
                          <p className="text-xs tabular-nums text-zinc-400">
                            Llegaron {formatCantidadUnidad(it.cantidad_recibida, it.unidad)} {it.unidad}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setDevoluciones((prev) => ({
                              ...prev,
                              [it.producto_nombre]: String(it.cantidad_recibida),
                            }))
                          }
                          className="shrink-0 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-500 transition hover:border-rose-400 hover:text-rose-500 dark:border-zinc-700 dark:text-zinc-400"
                        >
                          Todo
                        </button>

                        <input
                          type="number"
                          min="0"
                          max={it.cantidad_recibida}
                          step={esUnidadEntera(it.unidad) ? '1' : 'any'}
                          inputMode={esUnidadEntera(it.unidad) ? 'numeric' : 'decimal'}
                          value={devoluciones[it.producto_nombre] ?? ''}
                          onChange={(e) =>
                            setDevoluciones((prev) => ({ ...prev, [it.producto_nombre]: e.target.value }))
                          }
                          placeholder="0"
                          className={`w-24 shrink-0 rounded-xl border-2 bg-zinc-50 px-3 py-1.5 text-right text-sm font-bold tabular-nums focus:outline-none dark:bg-zinc-900 dark:text-zinc-100 ${
                            excede
                              ? 'border-rose-400 focus:border-rose-500'
                              : 'border-zinc-200 focus:border-brand dark:border-zinc-700'
                          }`}
                        />
                        <span className="w-7 shrink-0 text-xs font-bold text-zinc-400">{it.unidad}</span>
                      </div>

                      <p className="mt-1.5 text-xs tabular-nums text-zinc-400">
                        {excede ? (
                          <span className="font-semibold text-rose-500">
                            No podés devolver más de lo que llegó.
                          </span>
                        ) : (
                          <>
                            Queda vendido{' '}
                            <span className="font-bold text-zinc-700 dark:text-zinc-200">
                              {formatCantidadUnidad(queda, it.unidad)} {it.unidad}
                            </span>
                            <span className="text-zinc-300 dark:text-zinc-600"> · </span>
                            <span className="font-semibold text-brand">
                              {formatMoneda(queda * it.precio_unitario)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-5 py-4 dark:border-zinc-700">
                <div className="flex items-center gap-6">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Devuelvo
                    </p>
                    <p className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatMoneda(totalDevolucionModal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Vendí
                    </p>
                    <p className="text-lg font-bold tabular-nums text-brand">
                      {formatMoneda(totalVendidoModal)}
                    </p>
                  </div>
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
                    {guardandoDevolucion ? 'Guardando...' : 'Cerrar la jornada'}
                  </button>
                </div>
              </div>

              <p className="border-t border-zinc-100 px-5 py-2 text-center text-xs text-zinc-400 dark:border-white/5">
                Se carga una sola vez por día. Al guardarla, la jornada queda cerrada.
              </p>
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
