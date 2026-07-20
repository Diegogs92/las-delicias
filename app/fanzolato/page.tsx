'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  Minus,
  Pencil,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { buildFanzolatoResumen } from '@/lib/fanzolato/resumen';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { ArqueoSection } from './ArqueoSection';
import type {
  FanzolotoOperacion,
  FanzolotoTipo,
  FanzolotoSubtipo,
  FanzolotoTurno,
} from '@/types/database';
import type { SalonPrecio } from '@/app/precios/hooks/usePreciosCatalogo';
import type { Promocion } from '@/app/precios/hooks/usePromociones';

// ── Constantes ────────────────────────────────────────────────────────────────

const SUBTIPOS_EGRESO: { value: FanzolotoSubtipo; label: string }[] = [
  { value: 'compra_insumos',  label: 'Compra de insumos' },
  { value: 'pago_proveedor',  label: 'Pago a proveedor' },
  { value: 'devolucion',      label: 'Devolución' },
  { value: 'gastos_varios',   label: 'Gastos varios' },
];

const MEDIOS_VENTA = [
  'Efectivo',
  'Transferencia',
  'Débito',
  'Crédito',
  'Pedidos Ya - Efectivo',
  'Pedidos Ya - Tarjeta',
  'QR',
  'Factura A - Casa Central',
];

const MEDIOS_EGRESO = ['Efectivo', 'Transferencia', 'Débito', 'Crédito'];

const TURNOS: FanzolotoTurno[] = ['Mañana', 'Tarde'];

const LABEL_SUBTIPO: Record<string, string> = {
  venta:           'Venta',
  ingreso_manual:  'Ingreso',
  compra_insumos:  'Compra de insumos',
  pago_proveedor:  'Pago a proveedor',
  devolucion:      'Devolución',
  gastos_varios:   'Gastos varios',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const formatFecha = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));

const formatMoneda = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n);

const getProductoUnidad = (prod: SalonPrecio | null) => {
  if (!prod) return { label: 'u', step: 1, esDecimal: false };
  if (prod.permite_kg)  return { label: 'kg',  step: 0.5, esDecimal: true };
  if (prod.permite_gr)  return { label: 'gr',  step: 100, esDecimal: false };
  if (prod.permite_paq) return { label: 'paq', step: 1,   esDecimal: false };
  return { label: 'u', step: 1, esDecimal: false };
};

// ── Tipos internos ────────────────────────────────────────────────────────────

type WizardStep = 1 | 2 | 3;

type CartItem = {
  id: string | null;
  nombre: string;
  cantidad: number;
  unidad: string;
  precio_unitario: number;
  subtotal: number;
  tipo_item: 'producto' | 'promo';
  categoria?: string | null;
};

type SearchItem = {
  id: string | null;
  nombre: string;
  precio: number;
  unidad: string;
  step: number;
  esDecimal: boolean;
  tipo_item: 'producto' | 'promo';
  categoria?: string | null;
};

type WizardState = {
  tipo:                FanzolotoTipo;
  subtipo:             string;
  turno:               FanzolotoTurno | '';
  usuario:             string;
  esPedidosYa:         boolean;
  // Venta: cart
  items:               CartItem[];
  // Egreso / PedidosYa: importe manual
  importe:             string;
  notas:               string;
  // Pago
  medio:               string;
  medio2:              string;
  importe_medio1:      string;
  importe_medio2:      string;
  importe_redondeado:  string;
  descuentoCumple:     boolean;
};

const wizardVacio = (tipo: FanzolotoTipo, subtipo?: string): WizardState => ({
  tipo,
  subtipo:             subtipo ?? (tipo === 'ingreso' ? 'venta' : ''),
  turno:               '',
  usuario:             '',
  esPedidosYa:         false,
  items:               [],
  importe:             '',
  notas:               '',
  medio:               '',
  medio2:              '',
  importe_medio1:      '',
  importe_medio2:      '',
  importe_redondeado:  '',
  descuentoCumple:     false,
});

// ── Componente ────────────────────────────────────────────────────────────────

export default function FanzolotoPage() {
  const { isAdmin, isDeveloper, isEstudio, isEmpleado, sucursal, userName, username, logout } = useAuth();
  const canWrite      = isAdmin || isDeveloper || (isEmpleado && sucursal !== 'CC');
  const canEditDelete = isAdmin || isDeveloper;
  const canAccess     = canWrite || isEstudio;
  const { showToast, ToastContainer } = useToast();

  const [operaciones, setOperaciones]   = useState<FanzolotoOperacion[]>([]);
  const [productos, setProductos]       = useState<SalonPrecio[]>([]);
  const [promociones, setPromociones]   = useState<Promocion[]>([]);
  const [loading, setLoading]           = useState(true);
  const [saving, setSaving]             = useState(false);

  // Wizard
  const [wizardOpen, setWizardOpen]     = useState(false);
  const [step, setStep]                 = useState<WizardStep>(1);
  const [segundoMedio, setSegundoMedio] = useState(false);
  const [wiz, setWiz]                   = useState<WizardState>(wizardVacio('ingreso'));
  const [productoSearch, setProductoSearch] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [cantidadCart, setCantidadCart] = useState<Record<string, string>>({});
  const [montoCart, setMontoCart]       = useState<Record<string, string>>({});
  const [modoInput, setModoInput]       = useState<Record<string, 'cantidad' | 'monto'>>({});
  const [modoCarrito, setModoCarrito]   = useState<Record<number, 'cantidad' | 'monto'>>({});


  // Eliminar
  const [deletingId, setDeletingId]     = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FanzolotoOperacion | null>(null);

  // Editar
  type EditState = { medio: string; turno: string; notas: string; importe: string };
  const [editTarget, setEditTarget]   = useState<FanzolotoOperacion | null>(null);
  const [editForm, setEditForm]       = useState<EditState>({ medio: '', turno: '', notas: '', importe: '' });
  const [savingEdit, setSavingEdit]   = useState(false);

  // Cierre Z → Contabilidad
  const [cierreImpresion, setCierreImpresion] = useState<{
    fecha: string;
    primerTicket: number;
    ultimoTicket: number;
    sumaTickets: number;
    montoAlicuota105: number;
    montoAlicuota21: number;
  } | null>(null);

  useEffect(() => {
    if (!cierreImpresion) return;
    const timer = setTimeout(() => {
      window.print();
      setCierreImpresion(null);
    }, 100);
    return () => clearTimeout(timer);
  }, [cierreImpresion]);

  const [cierreModal, setCierreModal] = useState<{
    open: boolean;
    saving: boolean;
    confirmando: boolean;
    primerTicket: number | null;
    ultimoTicket: number | null;
    sumaTickets: number;
    montoAlicuota105: number;
    montoAlicuota21: number;
    loadingTickets: boolean;
    fechaCierre: string;
    facturasAnuladas: { nro_cbte: number; importe_total: number }[];
    fechaDesde: string | null;
  }>({
    open: false,
    saving: false,
    confirmando: false,
    primerTicket: null,
    ultimoTicket: null,
    sumaTickets: 0,
    montoAlicuota105: 0,
    montoAlicuota21: 0,
    loadingTickets: false,
    fechaCierre: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }),
    facturasAnuladas: [],
    fechaDesde: null,
  });

  // Cierres Z anteriores (reimpresión)
  type CierreRegistrado = { id: string; fecha: string; monto: number; detalle: string };
  const [cierresModal, setCierresModal] = useState<{ open: boolean; loading: boolean; printingFecha: string | null }>({
    open: false,
    loading: false,
    printingFecha: null,
  });
  const [cierresAnteriores, setCierresAnteriores] = useState<CierreRegistrado[]>([]);

  // Filtro
  const [filtroTipo, setFiltroTipo]     = useState<'todos' | FanzolotoTipo | 'anuladas'>('todos');
  const [fechasFiltro, setFechasFiltro] = useState(() => {
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
    return { desde: hoy, hasta: hoy };
  });

  // Tab activa
  const [tabActiva, setTabActiva]       = useState<'operaciones' | 'arqueo' | 'novedades' | 'envios_cc' | 'por_medio' | 'estadisticas'>('operaciones');

  // Envíos CC (leídos desde fanzolato_arqueos donde monto_enviado_cc IS NOT NULL)
  type EnvioCC = { id: string; fecha: string; turno: string; monto_enviado_cc: number; totalCaja?: number; created_at: string };
  const [enviosCC, setEnviosCC]               = useState<EnvioCC[]>([]);
  const [loadingEnvios, setLoadingEnvios]     = useState(false);
  const [envioDates, setEnvioDates]           = useState({ desde: new Date().toISOString().slice(0, 10), hasta: new Date().toISOString().slice(0, 10) });

  // Estadísticas
  type EstadisticasData = {
    promedioVentaDia: number;
    medioMasUsado: string | null;
    medioMasUsadoCount: number;
    productoMasVendido: string | null;
    productoMasVendidoCantidad: number;
    totalVentas: number;
    diasConVentas: number;
  };
  const [estadisticasDates, setEstadisticasDates] = useState({ desde: new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10), hasta: new Date().toISOString().slice(0, 10) });
  const [estadisticasData, setEstadisticasData]   = useState<EstadisticasData | null>(null);
  const [loadingEstadisticas, setLoadingEstadisticas] = useState(false);

  // Por medio
  const [fechaPorMedio, setFechaPorMedio]     = useState(() => new Date().toISOString().slice(0, 10));
  const [medioPorMedio, setMedioPorMedio]     = useState('Todos');
  const [turnoPorMedio, setTurnoPorMedio]     = useState<'Todos' | 'Mañana' | 'Tarde'>('Todos');
  const [opsPorMedio, setOpsPorMedio]         = useState<FanzolotoOperacion[]>([]);
  const [loadingPorMedio, setLoadingPorMedio] = useState(false);

  // Cierres Z
  type CierreZ = {
    id: string;
    fecha: string;
    monto: number;
    detalle: string;
    observaciones: string | null;
    created_at: string;
    primerTicket: number | null;
    ultimoTicket: number | null;
    sumaTotal: number;
  };

  // Novedades
  type Novedad = { id: string; created_at: string; fecha: string; turno: string; usuario: string; texto: string };
  const [novedades, setNovedades]       = useState<Novedad[]>([]);
  const [novedadTexto, setNovedadTexto] = useState('');
  const [savingNovedad, setSavingNovedad] = useState(false);
  const [loadingNovedades, setLoadingNovedades] = useState(false);
  const [fechaNovedades, setFechaNovedades] = useState(() => new Date().toISOString().slice(0, 10));

  // Facturas ARCA: set de operacion_id que tienen factura emitida
  type FacturaInfo = { id: string; operacion_id: string | null; nro_cbte: number | null; cae: string | null; estado: string; importe_total: number; anulada: boolean };
  const [facturasMap, setFacturasMap] = useState<Map<string, FacturaInfo>>(new Map());
  const [anulandoId, setAnulandoId] = useState<string | null>(null);
  const [confirmAnularId, setConfirmAnularId] = useState<string | null>(null);

  const fechaHoy = new Date().toISOString().slice(0, 10);

  const fetchEstadisticas = useCallback(async (desde: string, hasta: string) => {
    setLoadingEstadisticas(true);
    try {
      // Fuente única: lib/fanzolato/resumen.ts
      setEstadisticasData(await buildFanzolatoResumen(desde, hasta));
    } catch {
      showToast('Error al cargar estadísticas.', 'error');
    } finally {
      setLoadingEstadisticas(false);
    }
  }, [showToast]);

  const fetchOpsPorMedio = useCallback(async (fecha: string) => {
    setLoadingPorMedio(true);
    try {
      const res = await fetch(`/api/fanzolato/operaciones?fecha=${fecha}`);
      if (!res.ok) throw new Error();
      setOpsPorMedio(await res.json());
    } catch {
      showToast('No se pudieron cargar las operaciones.', 'error');
    } finally {
      setLoadingPorMedio(false);
    }
  }, [showToast]);

  const fetchEnviosCC = useCallback(async (desde: string, hasta: string) => {
    setLoadingEnvios(true);
    const { data } = await (supabase as any)
      .from('fanzolato_arqueos')
      .select('id, fecha, turno, monto_enviado_cc, created_at')
      .not('monto_enviado_cc', 'is', null)
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false });
    setEnviosCC((data as EnvioCC[]) ?? []);
    setLoadingEnvios(false);
  }, []);

  const fetchNovedades = useCallback(async (fecha?: string) => {
    setLoadingNovedades(true);
    try {
      const f = fecha ?? new Date().toISOString().slice(0, 10);
      const res = await fetch(`/api/fanzolato/novedades?fecha=${f}`);
      if (!res.ok) throw new Error();
      setNovedades(await res.json());
    } catch {
      showToast('No se pudieron cargar las novedades.', 'error');
    } finally {
      setLoadingNovedades(false);
    }
  }, [showToast]);

  const handleAgregarNovedad = async () => {
    if (!novedadTexto.trim() || !turnoSesion) return;
    setSavingNovedad(true);
    try {
      const res = await fetch('/api/fanzolato/novedades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turno: turnoSesion, usuario: userName ?? 'Usuario', texto: novedadTexto, fecha: fechaHoy }),
      });
      if (!res.ok) throw new Error();
      const nueva: Novedad = await res.json();
      setNovedades((prev) => [...prev, nueva]);
      setNovedadTexto('');
    } catch {
      showToast('No se pudo guardar la novedad.', 'error');
    } finally {
      setSavingNovedad(false);
    }
  };

  const handleEliminarNovedad = async (id: string) => {
    try {
      const res = await fetch(`/api/fanzolato/novedades?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setNovedades((prev) => prev.filter((n) => n.id !== id));
    } catch {
      showToast('No se pudo eliminar la novedad.', 'error');
    }
  };

  // Turno de sesión (persiste en sessionStorage durante la sesión del navegador)
  const [turnoSesion, setTurnoSesion]   = useState<FanzolotoTurno | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem('fanzolato_turno') as FanzolotoTurno | null;
    if (saved && (TURNOS as string[]).includes(saved)) {
      setTurnoSesion(saved);
    } else if (isAdmin || isDeveloper) {
      setTurnoSesion('Mañana');
    }
  }, [isAdmin, isDeveloper]);

  const seleccionarTurno = (turno: FanzolotoTurno) => {
    sessionStorage.setItem('fanzolato_turno', turno);
    setTurnoSesion(turno);
  };

  const limpiarTurno = () => {
    sessionStorage.removeItem('fanzolato_turno');
    setTurnoSesion(null);
  };

  // ── Datos ──────────────────────────────────────────────────────────────────

  const fetchProductos = useCallback(async () => {
    const [prodRes, promoRes] = await Promise.all([
      (supabase as any)
        .from('fanzolato_productos')
        .select('id, nombre, precio, activo, permite_kg, permite_gr, permite_un, permite_paq, categoria, codigo_barras')
        .eq('activo', true)
        .order('nombre'),
      (supabase as any)
        .from('promociones')
        .select('id, producto, cantidad, precio, destino')
        .eq('activo', true)
        .eq('destino', 'reventa')
        .order('producto'),
    ]);
    if (!prodRes.error)  setProductos((prodRes.data  ?? []) as SalonPrecio[]);
    if (!promoRes.error) setPromociones((promoRes.data ?? []) as Promocion[]);
  }, []);

  const fetchOperaciones = useCallback(async (desde?: string, hasta?: string) => {
    setLoading(true);
    try {
      const d = desde ?? fechaHoy;
      const h = hasta ?? fechaHoy;
      const res = await fetch(`/api/fanzolato/operaciones?desde=${d}&hasta=${h}`);
      if (!res.ok) throw new Error();
      setOperaciones(await res.json());
    } catch {
      showToast('No se pudieron cargar las operaciones.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, fechaHoy]);

  useEffect(() => {
    if (!canAccess) return;
    void fetchProductos();
    void fetchNovedades();
  }, [canAccess, fetchProductos, fetchNovedades]);

  const fetchFacturas = useCallback(async (desde: string, hasta: string) => {
    try {
      const res = await fetch(`/api/fanzolato/facturas?desde=${desde}&hasta=${hasta}`);
      if (!res.ok) return;
      const data: FacturaInfo[] = await res.json();
      const m = new Map<string, FacturaInfo>();
      for (const f of data) {
        if (f.operacion_id) m.set(f.operacion_id, f);
      }
      setFacturasMap(m);
    } catch { /* silencioso */ }
  }, []);

  useEffect(() => {
    if (!canAccess) return;
    void fetchOperaciones(fechasFiltro.desde, fechasFiltro.hasta);
    void fetchFacturas(fechasFiltro.desde, fechasFiltro.hasta);
  }, [canAccess, fechasFiltro, fetchOperaciones, fetchFacturas]);

  useEffect(() => {
    if (!canAccess || tabActiva !== 'envios_cc') return;
    void fetchEnviosCC(envioDates.desde, envioDates.hasta);
  }, [canAccess, tabActiva, envioDates, fetchEnviosCC]);

  useEffect(() => {
    if (!canAccess || tabActiva !== 'novedades') return;
    void fetchNovedades(fechaNovedades);
  }, [canAccess, tabActiva, fechaNovedades, fetchNovedades]);

  useEffect(() => {
    if (!canAccess || tabActiva !== 'por_medio') return;
    void fetchOpsPorMedio(fechaPorMedio);
  }, [canAccess, tabActiva, fechaPorMedio, fetchOpsPorMedio]);

  useEffect(() => {
    if (!canAccess || tabActiva !== 'estadisticas') return;
    void fetchEstadisticas(estadisticasDates.desde, estadisticasDates.hasta);
  }, [canAccess, tabActiva, estadisticasDates, fetchEstadisticas]);

  // ── Wizard helpers ─────────────────────────────────────────────────────────

  const openWizard = (tipo: FanzolotoTipo, subtipo?: string) => {
    const initial = wizardVacio(tipo, subtipo);
    if (userName) initial.usuario = userName;
    if (turnoSesion) initial.turno = turnoSesion;
    setWiz(initial);
    setProductoSearch('');
    setScanInput('');
    setCantidadCart({});
    setMontoCart({});
    setModoInput({});
    setSegundoMedio(false);
    setModoCarrito({});
    setStep(1);
    setWizardOpen(true);
  };

  const closeWizard = () => setWizardOpen(false);

  // Escaneo con pistola: la lectora "tipea" el código y manda Enter.
  // Buscamos el producto por codigo_barras y lo agregamos al carrito
  // (panel derecho) con cantidad 1; el cajero ajusta la cantidad ahí.
  const handleScan = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    const match = productos.find((p) => p.codigo_barras && p.codigo_barras === trimmed);
    if (match) {
      const { label, step: s, esDecimal } = getProductoUnidad(match);
      addToCart({
        id: match.id,
        nombre: match.nombre,
        precio: match.precio,
        unidad: label,
        step: s,
        esDecimal,
        tipo_item: 'producto',
        categoria: match.categoria,
      });
    } else {
      showToast('No se encontró un producto con ese código de barras.', 'error');
    }
    setScanInput('');
  };

  // Catálogo unificado: productos salon + promociones reventa, filtrado por búsqueda
  const searchItems = useMemo((): SearchItem[] => {
    const q = productoSearch.trim();
    const norm = q ? normalizeStr(q) : '';
    const prods: SearchItem[] = productos
      .filter((p) => !norm || normalizeStr(p.nombre).includes(norm))
      .map((p) => {
        const { label, step: s, esDecimal } = getProductoUnidad(p);
        return { id: p.id, nombre: p.nombre, precio: p.precio, unidad: label, step: s, esDecimal, tipo_item: 'producto', categoria: p.categoria };
      });
    const promos: SearchItem[] = promociones
      .filter((p) => !norm || normalizeStr(p.producto).includes(norm))
      .map((p) => ({ id: p.id, nombre: p.producto, precio: p.precio, unidad: 'u', step: 1, esDecimal: false, tipo_item: 'promo' }));
    return [...prods, ...promos];
  }, [productos, promociones, productoSearch]);

  const totalVenta = wiz.items.reduce((s, i) => s + i.subtotal, 0);
  const hayTorta   = wiz.items.some((i) => normalizeStr(i.nombre).includes('torta o imperial'));
  const totalConDescuento = wiz.esPedidosYa
    ? parseFloat(wiz.importe || '0')
    : wiz.descuentoCumple && hayTorta
    ? wiz.items.reduce((s, i) => {
        const esTorta = normalizeStr(i.nombre).includes('torta o imperial');
        return s + (esTorta ? Math.round(i.subtotal * 0.7) : i.subtotal);
      }, 0)
    : totalVenta;

  const addToCart = (item: SearchItem, cantOverride?: number) => {
    const cant = cantOverride ?? item.step;
    if (!(cant > 0)) return;
    const subtotal = Math.round(item.precio * cant);
    // Si ya existe el mismo ítem en el carrito, incrementar cantidad
    setWiz((prev) => {
      const idx = prev.items.findIndex((it) => it.id === item.id && it.nombre === item.nombre);
      if (idx !== -1) {
        const items = prev.items.map((it, i) => {
          if (i !== idx) return it;
          const newCant = parseFloat((it.cantidad + cant).toFixed(3));
          return { ...it, cantidad: newCant, subtotal: Math.round(it.precio_unitario * newCant) };
        });
        return { ...prev, items };
      }
      const cartItem: CartItem = {
        id: item.id, nombre: item.nombre, cantidad: cant,
        unidad: item.unidad, precio_unitario: item.precio, subtotal, tipo_item: item.tipo_item,
        categoria: item.categoria,
      };
      return { ...prev, items: [...prev.items, cartItem] };
    });
  };

  const removeFromCart = (idx: number) =>
    setWiz((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));

  const updateCartCantidad = (idx: number, delta: number) => {
    setWiz((prev) => {
      const items = prev.items.map((it, i) => {
        if (i !== idx) return it;
        const esDecimal = it.unidad === 'kg';
        const stepCant = esDecimal ? 0.5 : 1;
        const next = parseFloat(Math.max(stepCant, it.cantidad + delta).toFixed(3));
        return { ...it, cantidad: next, subtotal: Math.round(it.precio_unitario * next) };
      });
      return { ...prev, items };
    });
  };

  const updateCartPorMonto = (idx: number, montoStr: string) => {
    const monto = parseFloat(montoStr);
    setWiz((prev) => {
      const items = prev.items.map((it, i) => {
        if (i !== idx) return it;
        if (!monto || monto <= 0) return { ...it, subtotal: 0, cantidad: 0 };
        const esDecimal = it.unidad === 'kg';
        const cant = parseFloat((monto / it.precio_unitario).toFixed(esDecimal ? 3 : 0));
        return { ...it, cantidad: cant, subtotal: Math.round(monto) };
      });
      return { ...prev, items };
    });
  };

  // Validaciones por tipo y step
  const isIngresoManual = wiz.subtipo === 'ingreso_manual';
  const isVenta = wiz.tipo === 'ingreso' && !isIngresoManual;
  const totalSteps  = isIngresoManual ? 1 : 2;
  const stepLabels  = isIngresoManual
    ? ['Monto']
    : wiz.esPedidosYa
      ? ['Monto', 'Pago']
      : isVenta
        ? ['Productos', 'Pago']
        : ['Tipo de egreso', 'Importe'];

  const medio2Activo = segundoMedio;
  const importeMedio1Num = parseFloat(wiz.importe_medio1);
  const importeEgresoNum = parseFloat(wiz.importe);

  const canNext = (): boolean => {
    if (isIngresoManual) return importeEgresoNum > 0;
    if (isVenta) {
      if (step === 1) {
        if (wiz.esPedidosYa) return parseFloat(wiz.importe) > 0;
        return wiz.items.length > 0;
      }
      // step 2: pago
      if (!wiz.medio) return false;
      if (!medio2Activo) return true;
      return !!wiz.medio2 && importeMedio1Num > 0 && importeMedio1Num < totalConDescuento;
    } else {
      if (step === 1) return !!wiz.subtipo;
      return importeEgresoNum > 0;
    }
  };

  const handleNext = () => {
    if (!canNext()) return;
    if (step < totalSteps) setStep((s) => (s + 1) as WizardStep);
  };

  const handleBack = () => {
    if (step === 1) closeWizard();
    else setStep((s) => (s - 1) as WizardStep);
  };

  // ── Guardar ────────────────────────────────────────────────────────────────

  const handleGuardar = async () => {
    if (!canNext()) return;
    setSaving(true);
    const tipoActual = wiz.tipo;
    const subtipoActual = wiz.subtipo === 'ingreso_manual' ? 'ingreso_manual' : undefined;

    try {
      let payload: Record<string, unknown>;

      if (isIngresoManual) {
        payload = {
          tipo:           'ingreso',
          subtipo:        'ingreso_manual',
          turno:          wiz.turno,
          usuario:        wiz.usuario,
          importe:        importeEgresoNum,
          medio:          'Efectivo',
          notas:          wiz.notas || null,
          items:          null,
          cantidad:       null,
          produto_nombre: null,
        };
      } else if (isVenta && wiz.esPedidosYa) {
        const importe2 = medio2Activo ? Math.round(totalConDescuento - importeMedio1Num) : null;
        const importe_redondeado = wiz.importe_redondeado ? parseFloat(wiz.importe_redondeado) : null;
        payload = {
          tipo:               'ingreso',
          subtipo:            'venta',
          turno:              wiz.turno,
          usuario:            wiz.usuario,
          importe:            totalConDescuento,
          importe_redondeado,
          medio:              wiz.medio,
          medio2:             wiz.medio2 || null,
          importe2,
          notas:              wiz.notas || null,
          items:              null,
          cantidad:           null,
          produto_nombre:     null,
        };
      } else if (isVenta) {
        const importe2 = medio2Activo ? Math.round(totalConDescuento - importeMedio1Num) : null;
        const importe_redondeado = wiz.importe_redondeado ? parseFloat(wiz.importe_redondeado) : null;
        payload = {
          tipo:                 'ingreso',
          subtipo:              'venta',
          turno:                wiz.turno,
          usuario:              wiz.usuario,
          items:                wiz.items,
          importe:              totalConDescuento,
          importe_redondeado,
          medio:                wiz.medio,
          medio2:               wiz.medio2 || null,
          importe2,
          notas:                wiz.notas || null,
          cantidad:             null,
          produto_nombre:       null,
        };
      } else {
        payload = {
          tipo:           'egreso',
          subtipo:        wiz.subtipo,
          turno:          wiz.turno,
          usuario:        wiz.usuario,
          importe:        importeEgresoNum,
          medio:          'Efectivo',
          notas:          wiz.notas || null,
          items:          null,
          cantidad:       null,
          produto_nombre: null,
        };
      }

      const res = await fetch('/api/fanzolato/operaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Error al guardar');
      }
      const nueva: FanzolotoOperacion = await res.json();
      setOperaciones((prev) => [nueva, ...prev]);
      showToast('Operación registrada.', 'success');
      openWizard(tipoActual, subtipoActual); // C2: reabrir wizard del mismo tipo

      // Emitir factura ARCA + imprimir (solo ventas)
      if (nueva.tipo === 'ingreso' && nueva.subtipo === 'venta') {
        const medioFactura = nueva.medio ?? '';
        try {
          const fr = await fetch('/api/fanzolato/facturas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              operacion_id:  nueva.id,
              importe_total: nueva.importe_redondeado ?? nueva.importe,
              medio_pago:    medioFactura,
            }),
          });
          const f = fr.ok ? await fr.json() : null;

          if (f?.id && f?.cae) {
            setFacturasMap((prev) => new Map(prev).set(nueva.id, f));
            // Iframe oculto: con Chrome lanzado con --kiosk-printing imprime
            // silencioso a la impresora por defecto; sin el flag aparece el
            // diálogo nativo, pero nunca se muestra el PDF en pantalla.
            const iframe = document.createElement('iframe');
            iframe.style.position = 'fixed';
            iframe.style.right    = '0';
            iframe.style.bottom   = '0';
            iframe.style.width    = '0';
            iframe.style.height   = '0';
            iframe.style.border   = '0';
            iframe.style.opacity  = '0';
            iframe.src = `/api/fanzolato/facturas/${f.id}/pdf`;
            iframe.onload = () => {
              window.setTimeout(() => {
                try {
                  iframe.contentWindow?.focus();
                  iframe.contentWindow?.print();
                } catch { /* noop */ }
                // Quitar el iframe después de un margen para que el navegador
                // termine de enviar el trabajo a la impresora.
                window.setTimeout(() => iframe.remove(), 60_000);
              }, 400);
            };
            document.body.appendChild(iframe);
          } else {
            const motivo = f?.motivo === 'medio_excluido'
              ? 'Medio excluido de ARCA (no se factura).'
              : 'Falló la emisión de la factura.';
            showToast(motivo, f?.motivo === 'medio_excluido' ? 'success' : 'error');
          }
        } catch {
          showToast('La venta se registró, pero falló la emisión de factura.', 'error');
        }
      }
    } catch (err: any) {
      showToast(err.message ?? 'Error al guardar.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Eliminar ───────────────────────────────────────────────────────────────

  const handleConfirmarEliminar = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/fanzolato/operaciones?id=${deletingId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setOperaciones((prev) => prev.filter((o) => o.id !== deletingId));
      showToast('Operación eliminada.', 'success');
    } catch {
      showToast('No se pudo eliminar la operación.', 'error');
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  // ── Editar ─────────────────────────────────────────────────────────────────

  const openEdit = (op: FanzolotoOperacion) => {
    setEditTarget(op);
    setEditForm({
      medio:   op.medio,
      turno:   op.turno,
      notas:   op.notas ?? '',
      importe: String(op.importe_redondeado ?? op.importe),
    });
  };

  const handleGuardarEdicion = async () => {
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const importeNum = parseFloat(editForm.importe.replace(',', '.'));
      if (!Number.isFinite(importeNum) || importeNum <= 0) {
        showToast('Importe inválido.', 'error');
        return;
      }
      const res = await fetch(`/api/fanzolato/operaciones?id=${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medio:   editForm.medio,
          turno:   editForm.turno,
          notas:   editForm.notas,
          importe: importeNum,
          importe_redondeado: null,
        }),
      });
      if (!res.ok) throw new Error();
      const updated: FanzolotoOperacion = await res.json();
      setOperaciones((prev) => prev.map((o) => o.id === updated.id ? updated : o));
      showToast('Operación actualizada.', 'success');
      setEditTarget(null);
    } catch {
      showToast('No se pudo actualizar la operación.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  // ── Cierre Z → Contabilidad ───────────────────────────────────────────────

  const cargarDatosTicketsDia = async (fecha?: string) => {
    setCierreModal((prev) => ({ ...prev, loadingTickets: true }));
    try {
      const fechaBuscar = fecha ?? new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
      const res  = await fetch(`/api/fanzolato/cierre-z?fecha=${fechaBuscar}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error ?? 'Error desconocido');

      if (data.primerTicket === null) {
        setCierreModal((prev) => ({
          ...prev,
          primerTicket:     null,
          ultimoTicket:     null,
          sumaTickets:      0,
          montoAlicuota105: 0,
          montoAlicuota21:  0,
          loadingTickets:   false,
          facturasAnuladas: data.facturasAnuladas ?? [],
          fechaDesde:       data.fechaDesde ?? null,
        }));
        return;
      }

      setCierreModal((prev) => ({
        ...prev,
        primerTicket:     data.primerTicket,
        ultimoTicket:     data.ultimoTicket,
        sumaTickets:      data.sumaTickets,
        montoAlicuota105: data.alicuota105,
        montoAlicuota21:  data.alicuota21,
        loadingTickets:   false,
        facturasAnuladas: data.facturasAnuladas ?? [],
        fechaDesde:       data.fechaDesde ?? null,
      }));
    } catch (error) {
      console.error('Error cargando tickets del día:', error);
      showToast('No se pudieron cargar los tickets del día.', 'error');
      setCierreModal((prev) => ({ ...prev, loadingTickets: false }));
    }
  };

  const handleRegistrarCierre = () => {
    if (!Number.isFinite(cierreModal.sumaTickets) || cierreModal.sumaTickets <= 0) {
      showToast('No hay facturas para registrar el cierre.', 'error');
      return;
    }
    setCierreModal((prev) => ({ ...prev, confirmando: true }));
  };

  const handleConfirmarCierre = async () => {
    const monto = cierreModal.sumaTickets;
    setCierreModal((prev) => ({ ...prev, saving: true }));
    try {
      const fecha = cierreModal.fechaCierre;
      const [anio, mes] = fecha.split('-').map(Number);

      // Construir detalle con datos del día
      let detalle = 'Ingreso';
      if (cierreModal.primerTicket !== null && cierreModal.ultimoTicket !== null) {
        detalle = `Tickets #${cierreModal.primerTicket}-${cierreModal.ultimoTicket} | Total: ${formatMoneda(cierreModal.sumaTickets)}`;
      }

      const { error } = await (supabase as any).from('gastos').insert({
        fecha,
        anio,
        mes,
        concepto: 'Cierre Z Yerba Buena',
        detalle,
        forma_pago: '-',
        monto: Number(monto.toFixed(2)),
        observaciones: 'Registrado desde Fanzolato — Cierre Z',
      });
      if (error) throw error;
      showToast('Cierre Z registrado en Contabilidad.', 'success');
      if (cierreModal.primerTicket !== null && cierreModal.ultimoTicket !== null) {
        setCierreImpresion({
          fecha,
          primerTicket: cierreModal.primerTicket,
          ultimoTicket: cierreModal.ultimoTicket,
          sumaTickets: monto,
          montoAlicuota105: cierreModal.montoAlicuota105,
          montoAlicuota21: cierreModal.montoAlicuota21,
        });
      }
      setCierreModal({
        open: false,
        saving: false,
        confirmando: false,
        primerTicket: null,
        ultimoTicket: null,
        sumaTickets: 0,
        montoAlicuota105: 0,
        montoAlicuota21: 0,
        loadingTickets: false,
        fechaCierre: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }),
        facturasAnuladas: [],
        fechaDesde: null,
      });
    } catch {
      showToast('No se pudo registrar el cierre en Contabilidad.', 'error');
      setCierreModal((prev) => ({ ...prev, saving: false, confirmando: false }));
    }
  };

  // ── Cierres Z anteriores → reimpresión ─────────────────────────────────────

  const abrirCierresAnteriores = async () => {
    setCierresModal({ open: true, loading: true, printingFecha: null });
    try {
      const { data, error } = await (supabase as any)
        .from('gastos')
        .select('id, fecha, monto, detalle')
        .eq('concepto', 'Cierre Z Yerba Buena')
        .order('fecha', { ascending: false })
        .limit(60);
      if (error) throw error;
      setCierresAnteriores((data ?? []) as CierreRegistrado[]);
    } catch {
      showToast('No se pudieron cargar los cierres anteriores.', 'error');
      setCierresAnteriores([]);
    } finally {
      setCierresModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const imprimirCierreAnterior = async (fecha: string) => {
    setCierresModal((prev) => ({ ...prev, printingFecha: fecha }));
    try {
      const res  = await fetch(`/api/fanzolato/cierre-z?fecha=${fecha}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error desconocido');
      if (data.primerTicket === null) {
        showToast('No hay facturas para ese día.', 'error');
        return;
      }
      setCierreImpresion({
        fecha,
        primerTicket:     data.primerTicket,
        ultimoTicket:     data.ultimoTicket,
        sumaTickets:      data.sumaTickets,
        montoAlicuota105: data.alicuota105,
        montoAlicuota21:  data.alicuota21,
      });
    } catch {
      showToast('No se pudo preparar la impresión del cierre.', 'error');
    } finally {
      setCierresModal((prev) => ({ ...prev, printingFecha: null }));
    }
  };

  // ── Totales ────────────────────────────────────────────────────────────────

  const totales = useMemo(() => {
    const ef = (o: FanzolotoOperacion) => o.importe_redondeado ?? o.importe;
    const ingresos = operaciones.filter((o) => o.tipo === 'ingreso').reduce((s, o) => s + ef(o), 0);
    const egresos  = operaciones.filter((o) => o.tipo === 'egreso' ).reduce((s, o) => s + ef(o), 0);
    return { ingresos, egresos, balance: ingresos - egresos };
  }, [operaciones]);

  const operacionesFiltradas = useMemo(() => {
    if (filtroTipo === 'todos')    return operaciones;
    if (filtroTipo === 'anuladas') return operaciones.filter((o) => facturasMap.get(o.id)?.anulada === true);
    return operaciones.filter((o) => o.tipo === filtroTipo);
  }, [operaciones, filtroTipo, facturasMap]);

  const mediosDisponibles = useMemo(() => {
    const set = new Set<string>();
    opsPorMedio.forEach((o) => {
      if (o.medio) set.add(o.medio);
      if (o.medio2) set.add(o.medio2);
    });
    return ['Todos', ...Array.from(set).sort()];
  }, [opsPorMedio]);

  const opsFiltradasPorMedio = useMemo(
    () => opsPorMedio
      .filter((o) => turnoPorMedio === 'Todos' || o.turno === turnoPorMedio)
      .filter((o) => medioPorMedio === 'Todos' || o.medio === medioPorMedio || o.medio2 === medioPorMedio),
    [opsPorMedio, medioPorMedio, turnoPorMedio]
  );

  const totalesPorMedio = useMemo(() => {
    const ef = (o: FanzolotoOperacion) => o.importe_redondeado ?? o.importe;
    const ingresos = opsFiltradasPorMedio.filter((o) => o.tipo === 'ingreso').reduce((s, o) => s + ef(o), 0);
    const egresos  = opsFiltradasPorMedio.filter((o) => o.tipo === 'egreso' ).reduce((s, o) => s + ef(o), 0);
    return { ingresos, egresos, balance: ingresos - egresos };
  }, [opsFiltradasPorMedio]);

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!canAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-zinc-500 dark:text-zinc-400">Sin acceso.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <ToastContainer />

      {/* ── Selector de turno al inicio de sesión ───────────────────────────── */}
      {turnoSesion === null && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-8 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">¿De qué turno sos?</h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Seleccioná tu turno para empezar a operar en Fanzolato
              </p>
              <div className="mt-6 grid grid-cols-2 gap-4">
                {TURNOS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => seleccionarTurno(t)}
                    className="flex flex-col items-center justify-center gap-1 rounded-md border-2 border-zinc-200 bg-zinc-50 py-8 text-xl font-bold text-zinc-700 transition hover:border-primary hover:bg-orange-50 hover:text-primary active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Encabezado ──────────────────────────────────────────────────────── */}
      <div className="px-6 pt-4 pb-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Fanzolato</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Yerba Buena — registro de operaciones</p>
          </div>
          {turnoSesion && (
            <button
              type="button"
              onClick={limpiarTurno}
              className="flex items-center gap-2 rounded-md border-2 border-zinc-200 bg-zinc-50 px-4 py-2 text-sm font-bold text-zinc-700 transition hover:border-zinc-300 hover:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <span className="text-xs font-bold text-zinc-400">Turno</span>
              <span>{turnoSesion}</span>
              <span className="text-xs text-zinc-400">cambiar</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="module-subnav">
        {(['operaciones', 'arqueo', 'novedades', 'envios_cc', 'por_medio', 'estadisticas'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setTabActiva(tab)}
            className={`module-tab ${tabActiva === tab ? 'module-tab-active' : ''}`}
          >
            {tab === 'operaciones' ? 'Operaciones' : tab === 'arqueo' ? 'Arqueo de caja' : tab === 'novedades' ? 'Novedades del día' : tab === 'envios_cc' ? 'Envíos a CC' : tab === 'por_medio' ? 'Operaciones por medio de pago' : 'Estadísticas'}
          </button>
        ))}
      </div>

      {/* ── Contenido tab Arqueo ─────────────────────────────────────────────── */}
      {tabActiva === 'arqueo' && (
        <ArqueoSection
          showToast={showToast}
          turnoSesion={turnoSesion}
          isFanzolato={isEmpleado}
          isDeveloper={isDeveloper}
          onCierreTurno={(turno) => {
            const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
            try {
              localStorage.setItem('fanzolato_cierre', JSON.stringify({ username, fecha: today, turno }));
            } catch { /* ignore */ }
            logout();
          }}
        />
      )}

      {/* ── Contenido tab Novedades ──────────────────────────────────────────── */}
      {tabActiva === 'novedades' && (
        <div className="p-6 space-y-6">
          {/* Selector de fecha */}
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-zinc-400">Fecha</label>
            <div className="relative">
              <input
                type="date"
                value={fechaNovedades}
                onChange={(e) => setFechaNovedades(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold [&::-webkit-datetime-edit]:opacity-0 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
              />
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${fechaNovedades}T12:00:00`))}
              </span>
            </div>
            {fechaNovedades !== fechaHoy && (
              <button
                type="button"
                onClick={() => setFechaNovedades(fechaHoy)}
                className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-bold text-zinc-500 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
              >
                Hoy
              </button>
            )}
          </div>

          {/* Input nueva novedad — solo para el día actual */}
          {canWrite && turnoSesion && fechaNovedades === fechaHoy && (
            <div className="rounded-md border-2 border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-800">
              <p className="mb-3 text-xs font-bold text-zinc-400">Nueva anotación</p>
              <textarea
                value={novedadTexto}
                onChange={(e) => setNovedadTexto(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleAgregarNovedad(); }}
                placeholder="Escribí una novedad del turno..."
                rows={3}
                className="w-full resize-none rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-800 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-400">Ctrl+Enter para guardar</span>
                <button
                  type="button"
                  onClick={handleAgregarNovedad}
                  disabled={!novedadTexto.trim() || savingNovedad}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingNovedad ? 'Guardando...' : 'Agregar'}
                </button>
              </div>
            </div>
          )}

          {/* Lista de novedades */}
          {loadingNovedades ? (
            <div className="flex items-center justify-center py-12 text-zinc-400">Cargando...</div>
          ) : novedades.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
              <p className="text-sm">Sin novedades registradas {fechaNovedades === fechaHoy ? 'hoy' : 'en este día'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {novedades.map((n) => (
                <div key={n.id} className="rounded-md border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-800">
                  <div className="flex items-start justify-between gap-3">
                    <p className="flex-1 whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-100">{n.texto}</p>
                    {canWrite && fechaNovedades === fechaHoy && (
                      <button
                        type="button"
                        onClick={() => handleEliminarNovedad(n.id)}
                        className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-semibold dark:bg-zinc-700">{n.turno}</span>
                    <span>{n.usuario}</span>
                    <span>·</span>
                    <span>{new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(n.created_at))}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Contenido tab Envíos CC ─────────────────────────────────────────── */}
      {tabActiva === 'envios_cc' && (
        <div className="p-6 space-y-5">
          {/* Filtro de fechas */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-zinc-400">Desde</label>
              <input type="date" value={envioDates.desde}
                onChange={(e) => setEnvioDates((p) => ({ ...p, desde: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-zinc-400">Hasta</label>
              <input type="date" value={envioDates.hasta}
                onChange={(e) => setEnvioDates((p) => ({ ...p, hasta: e.target.value }))}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              />
            </div>
          </div>

          {/* Resumen del período */}
          {enviosCC.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
                <p className="text-xs font-bold text-zinc-400">Total enviado a CC</p>
                <p className="mt-1 text-2xl font-bold text-primary">{formatMoneda(enviosCC.reduce((s, e) => s + e.monto_enviado_cc, 0))}</p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
                <p className="text-xs font-bold text-zinc-400">Envíos registrados</p>
                <p className="mt-1 text-2xl font-bold text-zinc-700 dark:text-zinc-200">{enviosCC.length}</p>
              </div>
            </div>
          )}

          {/* Lista */}
          {loadingEnvios ? (
            <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
          ) : enviosCC.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
              <p className="text-sm">Sin envíos a CC registrados en este período</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                    {['Fecha', 'Mañana', 'Tarde', 'Total'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-[10px] font-semibold text-zinc-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {Object.values(
                    enviosCC.reduce<Record<string, { fecha: string; manana: number; tarde: number }>>((acc, e) => {
                      const g = acc[e.fecha] ?? (acc[e.fecha] = { fecha: e.fecha, manana: 0, tarde: 0 });
                      if (e.turno === 'Mañana') g.manana += e.monto_enviado_cc;
                      else if (e.turno === 'Tarde') g.tarde += e.monto_enviado_cc;
                      return acc;
                    }, {})
                  )
                    .sort((a, b) => a.fecha.localeCompare(b.fecha))
                    .map((g) => (
                      <tr key={g.fecha}>
                        <td className="whitespace-nowrap px-4 py-3 text-sm text-zinc-700 dark:text-zinc-200">
                          {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(g.fecha + 'T12:00:00'))}
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold text-zinc-600 dark:text-zinc-300">{g.manana > 0 ? formatMoneda(g.manana) : '—'}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-zinc-600 dark:text-zinc-300">{g.tarde > 0 ? formatMoneda(g.tarde) : '—'}</td>
                        <td className="px-4 py-3 text-sm font-bold text-primary">{formatMoneda(g.manana + g.tarde)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Contenido tab Estadísticas ──────────────────────────────────────── */}
      {tabActiva === 'estadisticas' && (
        <div className="p-6 space-y-6">
          {/* Selector de período */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-zinc-400">Desde</label>
              <div className="relative">
                <input
                  type="date"
                  value={estadisticasDates.desde}
                  onChange={(e) => setEstadisticasDates((p) => ({ ...p, desde: e.target.value }))}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold [&::-webkit-datetime-edit]:opacity-0 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${estadisticasDates.desde}T12:00:00`))}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-zinc-400">Hasta</label>
              <div className="relative">
                <input
                  type="date"
                  value={estadisticasDates.hasta}
                  onChange={(e) => setEstadisticasDates((p) => ({ ...p, hasta: e.target.value }))}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold [&::-webkit-datetime-edit]:opacity-0 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${estadisticasDates.hasta}T12:00:00`))}
                </span>
              </div>
            </div>
          </div>

          {loadingEstadisticas ? (
            <div className="flex items-center justify-center py-20 text-zinc-400">Calculando...</div>
          ) : !estadisticasData || estadisticasData.diasConVentas === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
              <p className="text-sm">Sin ventas en este período</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">

              {/* Promedio de venta por día */}
              <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-700 dark:bg-zinc-900">
                <p className="text-xs font-bold text-zinc-400">Monto promedio de venta por día</p>
                <p className="mt-3 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatMoneda(Math.round(estadisticasData.promedioVentaDia))}
                </p>
                <p className="mt-2 text-xs text-zinc-400">
                  {formatMoneda(estadisticasData.totalVentas)} en {estadisticasData.diasConVentas} día{estadisticasData.diasConVentas !== 1 ? 's' : ''} con ventas
                </p>
              </div>

              {/* Medio de pago más usado */}
              <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-700 dark:bg-zinc-900">
                <p className="text-xs font-bold text-zinc-400">Medio de pago más usado</p>
                {estadisticasData.medioMasUsado ? (
                  <>
                    <p className="mt-3 text-2xl font-bold text-primary dark:text-primary-light leading-tight">
                      {estadisticasData.medioMasUsado}
                    </p>
                    <p className="mt-2 text-xs text-zinc-400">
                      {estadisticasData.medioMasUsadoCount} transacción{estadisticasData.medioMasUsadoCount !== 1 ? 'es' : ''}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-zinc-400">Sin datos</p>
                )}
              </div>

              {/* Producto más vendido */}
              <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-700 dark:bg-zinc-900">
                <p className="text-xs font-bold text-zinc-400">Producto más vendido</p>
                {estadisticasData.productoMasVendido ? (
                  <>
                    <p className="mt-3 text-2xl font-bold text-blue-600 dark:text-blue-400 leading-tight">
                      {estadisticasData.productoMasVendido}
                    </p>
                    <p className="mt-2 text-xs text-zinc-400">
                      {estadisticasData.productoMasVendidoCantidad} unidad{estadisticasData.productoMasVendidoCantidad !== 1 ? 'es' : ''} vendida{estadisticasData.productoMasVendidoCantidad !== 1 ? 's' : ''}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-zinc-400">Sin datos de productos</p>
                )}
              </div>

            </div>
          )}
        </div>
      )}

      {/* ── Contenido tab Por medio ─────────────────────────────────────────── */}
      {tabActiva === 'por_medio' && (
        <div className="p-6 space-y-5">
          {/* Filtro fecha */}
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-zinc-400">Fecha</label>
            <div className="relative">
              <input
                type="date"
                value={fechaPorMedio}
                onChange={(e) => { setFechaPorMedio(e.target.value); setMedioPorMedio('Todos'); setTurnoPorMedio('Todos'); }}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold [&::-webkit-datetime-edit]:opacity-0 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800"
              />
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${fechaPorMedio}T12:00:00`))}
              </span>
            </div>
            {fechaPorMedio !== fechaHoy && (
              <button
                type="button"
                onClick={() => { setFechaPorMedio(fechaHoy); setMedioPorMedio('Todos'); }}
                className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-bold text-zinc-500 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
              >
                Hoy
              </button>
            )}
          </div>

          {/* Chips de turno */}
          <div className="flex gap-2">
            {(['Todos', 'Mañana', 'Tarde'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTurnoPorMedio(t)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  turnoPorMedio === t
                    ? t === 'Mañana' ? 'bg-sky-600 text-white' : t === 'Tarde' ? 'bg-violet-600 text-white' : 'bg-zinc-700 text-white dark:bg-zinc-200 dark:text-zinc-900'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Chips de medio */}
          {!loadingPorMedio && mediosDisponibles.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {mediosDisponibles.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMedioPorMedio(m)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    medioPorMedio === m
                      ? 'bg-primary text-white'
                      : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {/* Totales */}
          {!loadingPorMedio && opsFiltradasPorMedio.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
                <p className="text-xs font-bold text-zinc-400">Ingresos</p>
                <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">{formatMoneda(totalesPorMedio.ingresos)}</p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
                <p className="text-xs font-bold text-zinc-400">Egresos</p>
                <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">{formatMoneda(totalesPorMedio.egresos)}</p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-700 dark:bg-zinc-800">
                <p className="text-xs font-bold text-zinc-400">Balance</p>
                <p className={`mt-1 text-xl font-bold ${totalesPorMedio.balance >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-orange-600 dark:text-orange-400'}`}>
                  {formatMoneda(totalesPorMedio.balance)}
                </p>
              </div>
            </div>
          )}

          {/* Lista */}
          {loadingPorMedio ? (
            <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
          ) : opsFiltradasPorMedio.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
              <p className="text-sm">Sin operaciones para este filtro</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
              <table className="w-full">
                <thead>
                  <tr className="border-b-2 border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                    {['Hora', 'Tipo', 'Medio', 'Turno', 'Productos', 'Importe'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-zinc-400 dark:text-zinc-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {opsFiltradasPorMedio.map((op) => {
                    const importeEfectivo = op.importe_redondeado ?? op.importe;
                    const esVenta = op.tipo === 'ingreso' && op.subtipo === 'venta';
                    return (
                      <tr key={op.id} className={`transition-colors ${esVenta ? 'hover:bg-emerald-50/80 dark:hover:bg-emerald-950/20' : 'hover:bg-rose-50/80 dark:hover:bg-rose-950/20'}`}>
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-bold tabular-nums text-zinc-800 dark:text-zinc-100">
                          {new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(op.created_at))}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                            esVenta
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                          }`}>
                            {esVenta ? 'Venta' : LABEL_SUBTIPO[op.subtipo] ?? 'Egreso'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-zinc-700 dark:text-zinc-200">
                          {op.medio}{op.medio2 && <span className="text-zinc-400"> · {op.medio2}</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {op.turno}
                          </span>
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          {op.items && op.items.length > 0 ? (
                            <ul className="space-y-0.5">
                              {op.items.map((it, i) => (
                                <li key={i} className="text-sm text-zinc-700 dark:text-zinc-200">
                                  {it.nombre} <span className="text-xs text-zinc-400">× {it.cantidad}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-sm text-zinc-300 dark:text-zinc-600">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span className={`text-base font-bold tabular-nums ${esVenta ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                            {formatMoneda(importeEfectivo)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Contenido tab Cierres Z ──────────────────────────────────────────── */}
      {/* ── Contenido tab Operaciones ────────────────────────────────────────── */}
      {tabActiva === 'operaciones' && <>

      {/* ── Acciones principales ─────────────────────────────────────────────── */}
      {canWrite && (
        <>
        <div className="grid grid-cols-3 gap-3 p-6 pb-3">
          <button
            type="button"
            onClick={() => openWizard('ingreso')}
            className="group flex flex-col items-center justify-center gap-2 rounded-xl bg-emerald-600 py-5 font-semibold text-white shadow-md shadow-emerald-600/30 transition-all hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-600/40 hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm dark:bg-emerald-600 dark:shadow-emerald-900/50 dark:hover:bg-emerald-500"
          >
            <ArrowDownCircle className="h-7 w-7 transition-transform group-hover:scale-110" />
            <span className="text-base font-bold tracking-wide">Venta</span>
          </button>
          <button
            type="button"
            onClick={() => openWizard('ingreso', 'ingreso_manual')}
            className="group flex flex-col items-center justify-center gap-2 rounded-xl bg-sky-600 py-5 font-semibold text-white shadow-md shadow-sky-600/30 transition-all hover:bg-sky-700 hover:shadow-lg hover:shadow-sky-600/40 hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm dark:bg-sky-600 dark:shadow-sky-900/50 dark:hover:bg-sky-500"
          >
            <Wallet className="h-7 w-7 transition-transform group-hover:scale-110" />
            <span className="text-base font-bold tracking-wide">Ingreso</span>
          </button>
          <button
            type="button"
            onClick={() => openWizard('egreso')}
            className="group flex flex-col items-center justify-center gap-2 rounded-xl bg-rose-600 py-5 font-semibold text-white shadow-md shadow-rose-600/30 transition-all hover:bg-rose-700 hover:shadow-lg hover:shadow-rose-600/40 hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm dark:bg-rose-600 dark:shadow-rose-900/50 dark:hover:bg-rose-500"
          >
            <ArrowUpCircle className="h-7 w-7 transition-transform group-hover:scale-110" />
            <span className="text-base font-bold tracking-wide">Egreso</span>
          </button>
        </div>
        <div className="px-6 pb-3">
          <button
            type="button"
            onClick={() => {
              const hoyAr = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
              setCierreModal({
                open: true,
                saving: false,
                confirmando: false,
                primerTicket: null,
                ultimoTicket: null,
                sumaTickets: 0,
                montoAlicuota105: 0,
                montoAlicuota21: 0,
                loadingTickets: true,
                fechaCierre: hoyAr,
                facturasAnuladas: [],
                fechaDesde: null,
              });
              cargarDatosTicketsDia(hoyAr);
            }}
            className="group w-full flex flex-col items-center justify-center gap-1 rounded-xl bg-violet-600 py-4 font-semibold text-white shadow-md shadow-violet-600/30 transition-all hover:bg-violet-700 hover:shadow-lg hover:shadow-violet-600/40 hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm dark:bg-violet-700 dark:shadow-violet-900/50 dark:hover:bg-violet-600"
          >
            <span className="text-base font-bold tracking-wide">Cierre Z</span>
            <span className="text-xs font-normal opacity-75">→ Contabilidad</span>
          </button>
          <button
            type="button"
            onClick={abrirCierresAnteriores}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-violet-200 bg-white py-2.5 text-sm font-bold text-violet-700 transition hover:bg-violet-50 dark:border-violet-800 dark:bg-zinc-900 dark:text-violet-300 dark:hover:bg-violet-900/20"
          >
            <Printer className="h-4 w-4" />
            Reimprimir cierres anteriores
          </button>
        </div>
        </>
      )}

      {/* ── Resumen ──────────────────────────────────────────────────────────── */}
      <div className={`grid grid-cols-3 gap-3 ${canWrite ? 'px-6 pb-6' : 'p-6'}`}>
        <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Ingresos</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{formatMoneda(totales.ingresos)}</p>
        </div>
        <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Egresos</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">{formatMoneda(totales.egresos)}</p>
        </div>
        <div className="rounded-md border border-zinc-200 bg-white p-4 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Balance</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${totales.balance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {formatMoneda(totales.balance)}
          </p>
        </div>
      </div>

      {/* ── Filtros ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 px-6 pb-4">
        <div className="module-subnav">
          {(['todos', 'ingreso', 'egreso', 'anuladas'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFiltroTipo(t)}
              className={`module-tab ${filtroTipo === t ? 'module-tab-active' : ''}`}
            >
              {t === 'todos' ? 'Todos' : t === 'ingreso' ? 'Ingresos' : t === 'egreso' ? 'Egresos' : 'Anuladas'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-zinc-400">Desde</label>
          <input
            type="date"
            value={fechasFiltro.desde}
            onChange={(e) => setFechasFiltro((p) => ({ ...p, desde: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-zinc-400">Hasta</label>
          <input
            type="date"
            value={fechasFiltro.hasta}
            onChange={(e) => setFechasFiltro((p) => ({ ...p, hasta: e.target.value }))}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-semibold text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
        </div>
        {(fechasFiltro.desde !== fechaHoy || fechasFiltro.hasta !== fechaHoy) && (
          <button
            type="button"
            onClick={() => setFechasFiltro({ desde: fechaHoy, hasta: fechaHoy })}
            className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-bold text-zinc-500 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
          >
            Hoy
          </button>
        )}
      </div>

      {/* ── Tabla ────────────────────────────────────────────────────────────── */}
      <div className="px-6 pb-10">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-zinc-400">Cargando...</div>
        ) : operacionesFiltradas.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-16 text-zinc-400 dark:border-zinc-700">
            <p className="text-sm">
              {filtroTipo === 'anuladas'
                ? 'No se han encontrado facturas anuladas en el día de la fecha'
                : 'Sin operaciones registradas'}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
            <table className="w-full">
              <thead>
                <tr className="border-b-2 border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                  {[
                    { label: 'Hora',      cls: 'w-24' },
                    { label: 'Tipo',      cls: 'w-32' },
                    { label: 'Medio',     cls: 'w-32' },
                    { label: 'Turno',     cls: 'w-24' },
                    { label: 'Usuario',   cls: 'w-32' },
                    { label: 'Productos', cls: '' },
                    { label: 'Importe',   cls: 'w-36 text-right' },
                    { label: '',          cls: 'w-32' },
                  ].map((h) => (
                    <th key={h.label} className={`px-4 py-3 text-left text-xs font-semibold text-zinc-400 dark:text-zinc-500 ${h.cls}`}>
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {operacionesFiltradas.map((op) => {
                  const importeEfectivo = op.importe_redondeado ?? op.importe;
                  const tieneRedondeo = op.importe_redondeado != null && op.importe_redondeado !== op.importe;
                  const esVenta = op.tipo === 'ingreso' && op.subtipo === 'venta';
                  const facturaOp = facturasMap.get(op.id);
                  return (
                  <tr key={op.id} className={`group transition-colors ${esVenta ? 'hover:bg-emerald-50/80 dark:hover:bg-emerald-950/20' : 'hover:bg-rose-50/80 dark:hover:bg-rose-950/20'}`}>

                    {/* Hora */}
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">
                          {new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(op.created_at))}
                        </span>
                        <span className="text-xs tabular-nums text-zinc-400">
                          {new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit' }).format(new Date(op.created_at))}
                        </span>
                      </div>
                    </td>

                    {/* Tipo — badge pill */}
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                        esVenta
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}>
                        {esVenta ? 'Venta' : LABEL_SUBTIPO[op.subtipo] ?? 'Egreso'}
                      </span>
                    </td>

                    {/* Medio */}
                    <td className="px-4 py-3">
                      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{op.medio}</span>
                      {op.medio2 && <span className="text-sm text-zinc-400"> · {op.medio2}</span>}
                    </td>

                    {/* Turno — chip */}
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {op.turno}
                      </span>
                    </td>

                    {/* Usuario */}
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="text-sm text-zinc-500 dark:text-zinc-400">{op.usuario}</span>
                    </td>

                    {/* Productos */}
                    <td className="max-w-xs px-4 py-3">
                      {op.items && op.items.length > 0 ? (
                        <ul className="space-y-1">
                          {op.items.map((it, i) => (
                            <li key={i} className="flex items-baseline gap-1.5">
                              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{it.nombre}</span>
                              <span className="shrink-0 text-xs text-zinc-400">× {it.cantidad} {it.unidad}</span>
                            </li>
                          ))}
                        </ul>
                      ) : op.producto_nombre ? (
                        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{op.producto_nombre}</span>
                      ) : (
                        <span className="text-sm text-zinc-300 dark:text-zinc-600">—</span>
                      )}
                    </td>

                    {/* Importe */}
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="flex flex-col items-end gap-0.5">
                        <span className={`text-base font-semibold tabular-nums ${esVenta ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {formatMoneda(importeEfectivo)}
                        </span>
                        {tieneRedondeo && (
                          <span className="text-xs tabular-nums text-zinc-400 line-through">{formatMoneda(op.importe)}</span>
                        )}
                      </div>
                    </td>

                    {/* Acciones */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Badge factura */}
                        {facturaOp?.estado === 'emitida' && !facturaOp.anulada && (
                          <button
                            onClick={() => window.open(`/api/fanzolato/facturas/${facturaOp.id}/pdf`, '_blank')}
                            title={`Factura B N° ${facturaOp.nro_cbte} · CAE ${facturaOp.cae}`}
                            className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:hover:bg-sky-900/60"
                          >
                            <FileCheck className="h-3.5 w-3.5" />
                            Factura
                          </button>
                        )}
                        {/* Badge anulada */}
                        {facturaOp?.anulada && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-600 dark:bg-red-900/40 dark:text-red-400">
                            <X className="h-3.5 w-3.5" />
                            Anulada
                          </span>
                        )}
                        {/* Anular factura — solo admin/developer */}
                        {canEditDelete && facturaOp?.estado === 'emitida' && !facturaOp.anulada && (
                          confirmAnularId === facturaOp.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                onClick={async () => {
                                  setConfirmAnularId(null);
                                  setAnulandoId(facturaOp.id);
                                  try {
                                    const res = await fetch(`/api/fanzolato/facturas/${facturaOp.id}/anular`, { method: 'POST' });
                                    if (res.ok) {
                                      setFacturasMap(prev => {
                                        const next = new Map(prev);
                                        const f = next.get(op.id);
                                        if (f) next.set(op.id, { ...f, anulada: true });
                                        return next;
                                      });
                                    }
                                  } finally {
                                    setAnulandoId(null);
                                  }
                                }}
                                className="rounded-full bg-red-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-600"
                              >Sí</button>
                              <button
                                onClick={() => setConfirmAnularId(null)}
                                className="rounded-full bg-zinc-200 px-2.5 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-600 dark:text-zinc-200"
                              >No</button>
                            </span>
                          ) : (
                            <button
                              onClick={() => setConfirmAnularId(facturaOp.id)}
                              title="Emitir Nota de Crédito B (anular)"
                              disabled={anulandoId === facturaOp.id}
                              className="rounded-lg p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:bg-zinc-100 hover:text-red-600 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-red-400 disabled:opacity-40"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )
                        )}
                        {/* Editar / Eliminar */}
                        {canEditDelete && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(op)}
                              className="rounded-lg p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:bg-zinc-100 hover:text-sky-600 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-sky-400"
                              title="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setDeleteTarget(op); setDeletingId(op.id); }}
                              className="rounded-lg p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:bg-zinc-100 hover:text-rose-600 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                              title="Eliminar"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cierre tab operaciones */}
      </>}

      {/* ══════════════════════════════════════════════════════════════════════
          WIZARD MODAL
      ══════════════════════════════════════════════════════════════════════ */}
      {wizardOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={closeWizard}
          >
            <div
              className={`flex max-h-[90dvh] min-h-0 w-full flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900 ${isVenta && !wiz.esPedidosYa && step === 1 ? 'max-w-4xl' : 'max-w-xl'}`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className={`flex items-center justify-between px-6 py-5 ${
                isIngresoManual
                  ? 'bg-sky-50 dark:bg-sky-900/20'
                  : wiz.tipo === 'ingreso'
                    ? 'bg-emerald-50 dark:bg-emerald-900/20'
                    : 'bg-rose-50 dark:bg-rose-900/20'
              }`}>
                <div className="flex items-center gap-3">
                  {isIngresoManual
                    ? <Wallet className="h-8 w-8 text-sky-700 dark:text-sky-300" />
                    : wiz.tipo === 'ingreso'
                      ? <ArrowDownCircle className="h-8 w-8 text-emerald-700 dark:text-emerald-300" />
                      : <ArrowUpCircle className="h-8 w-8 text-rose-700 dark:text-rose-300" />
                  }
                  <div>
                    <h3 className={`text-2xl font-bold ${
                      isIngresoManual
                        ? 'text-sky-800 dark:text-sky-200'
                        : wiz.tipo === 'ingreso'
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-rose-800 dark:text-rose-200'
                    }`}>
                      {isIngresoManual ? 'INGRESO' : wiz.tipo === 'ingreso' ? 'VENTA' : 'EGRESO'}
                    </h3>
                    <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                      Paso {step} de {totalSteps} — {stepLabels[step - 1]}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={closeWizard} className="rounded-full p-3 text-zinc-500 hover:bg-black/10 dark:text-zinc-400">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Progress bar */}
              <div className="flex gap-1.5 px-6 py-3">
                {Array.from({ length: totalSteps }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      i < step
                        ? isIngresoManual ? 'bg-sky-500' : wiz.tipo === 'ingreso' ? 'bg-emerald-500' : 'bg-rose-500'
                        : 'bg-zinc-200 dark:bg-zinc-700'
                    }`}
                  />
                ))}
              </div>

              {/* Body */}
              <div className={`min-h-0 flex-1 ${isVenta && !wiz.esPedidosYa && step === 1 ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overflow-x-hidden px-6 py-4'}`}>

                {/* ══ VENTA PedidosYa: Paso 1 — Solo monto ════════════════ */}
                {isVenta && wiz.esPedidosYa && step === 1 && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-3 rounded-md border-2 border-orange-300 bg-orange-50 px-4 py-3 dark:border-orange-700/50 dark:bg-orange-900/20">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-lg font-bold text-white">PY</span>
                      <div>
                        <p className="text-sm font-bold text-orange-800 dark:text-orange-200">Venta por PedidosYa</p>
                        <p className="text-xs text-orange-600 dark:text-orange-400">Solo monto, sin detalle de productos</p>
                      </div>
                      <button type="button" onClick={() => setWiz((p) => ({ ...p, esPedidosYa: false, importe: '' }))}
                        className="ml-auto text-xs font-bold text-orange-500 hover:text-orange-700 underline">
                        Cancelar
                      </button>
                    </div>
                    <div>
                      <label className="mb-2 block text-xs font-bold text-zinc-400">Monto de la venta</label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-zinc-400">$</span>
                        <input type="number" min="0" step="1" placeholder="0" autoFocus
                          value={wiz.importe}
                          onChange={(e) => setWiz((p) => ({ ...p, importe: e.target.value }))}
                          className="h-16 w-full rounded-md border-2 border-zinc-200 bg-white pl-12 pr-4 text-center text-3xl font-bold text-zinc-800 focus:border-orange-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    </div>
                    <input type="text" value={wiz.notas}
                      onChange={(e) => setWiz((p) => ({ ...p, notas: e.target.value }))}
                      placeholder="Notas (opcional)..."
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 text-sm text-zinc-700 focus:border-orange-400 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                )}

                {/* ══ VENTA: Paso 1 — Carrito (dos paneles) ════════════════ */}
                {isVenta && !wiz.esPedidosYa && step === 1 && (
                  <div className="flex flex-1 min-h-0">

                    {/* Panel izquierdo: selección de productos */}
                    <div className="flex flex-1 flex-col min-h-0 min-w-0 border-r border-zinc-200 dark:border-zinc-700">
                      
                      {/* Cabecera del panel izquierdo (fija) */}
                      <div className="flex shrink-0 flex-col gap-3 p-5 pb-3">
                        {/* Botón PedidosYa */}
                        <button type="button"
                          onClick={() => setWiz((p) => ({ ...p, esPedidosYa: true, items: [], importe: '' }))}
                          className="flex shrink-0 items-center gap-3 rounded-md border-2 border-dashed border-orange-300 bg-orange-50 px-4 py-3 text-left transition hover:border-orange-400 hover:bg-orange-100 dark:border-orange-700/50 dark:bg-orange-900/10 dark:hover:bg-orange-900/20"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-sm font-bold text-white">PY</span>
                          <div>
                            <p className="text-sm font-bold text-orange-800 dark:text-orange-200">Venta por PedidosYa</p>
                            <p className="text-xs text-orange-500 dark:text-orange-400">Solo monto, sin detalle de productos</p>
                          </div>
                        </button>

                        {/* Escaneo con pistola */}
                        <div className="relative shrink-0">
                          <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />
                          <input
                            type="text"
                            value={scanInput}
                            onChange={(e) => setScanInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleScan(scanInput);
                              }
                            }}
                            placeholder="Escaneá un código de barras..."
                            autoFocus
                            className="h-10 w-full rounded-xl border-2 border-emerald-300 bg-emerald-50/50 py-2 pl-9 pr-8 text-sm text-zinc-700 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-emerald-700/50 dark:bg-emerald-900/10 dark:text-zinc-100"
                          />
                          {scanInput && (
                            <button type="button" onClick={() => setScanInput('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-600">
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {/* Buscador */}
                        <div className="relative shrink-0">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            value={productoSearch}
                            onChange={(e) => setProductoSearch(e.target.value)}
                            placeholder="Filtrar productos..."
                            className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 py-2 pl-9 pr-8 text-sm text-zinc-700 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                          />
                          {productoSearch && (
                            <button type="button" onClick={() => setProductoSearch('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-600">
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Lista de productos (con scroll) */}
                      <div className="flex-1 overflow-y-auto min-h-0 px-5 pb-5">
                        <div className="flex flex-col gap-2">
                          {searchItems.length === 0 ? (
                            <p className="py-6 text-center text-sm text-zinc-400">Sin resultados.</p>
                          ) : searchItems.map((item, i) => {
                            const esPromo = item.tipo_item === 'promo';
                            const enCarrito = wiz.items.find((it) => it.id === item.id && it.nombre === item.nombre);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => addToCart(item)}
                                className={`relative flex flex-col items-start rounded-xl border-2 p-3 text-left transition active:scale-[0.97] ${
                                  esPromo
                                    ? 'border-amber-300 bg-amber-50 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-600/50 dark:bg-amber-900/20 dark:hover:bg-amber-900/30'
                                    : 'border-zinc-200 bg-white hover:border-emerald-300 hover:bg-emerald-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-emerald-700 dark:hover:bg-emerald-900/20'
                                }`}
                              >
                                {esPromo && (
                                  <span className="mb-1 inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                                    <Tag className="h-2.5 w-2.5" />PROMO
                                  </span>
                                )}
                                <p className={`w-full truncate text-sm font-bold leading-tight ${esPromo ? 'text-amber-900 dark:text-amber-200' : 'text-zinc-800 dark:text-white'}`}>
                                  {item.nombre}
                                </p>
                                <p className={`mt-1 text-xs ${esPromo ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-500'}`}>
                                  {formatMoneda(item.precio)} / {item.unidad}
                                </p>
                                {enCarrito && (
                                  <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                                    {enCarrito.cantidad}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Panel derecho: carrito */}
                    <div className="flex flex-1 flex-col min-h-0 min-w-0">
                      {wiz.items.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-zinc-300 dark:text-zinc-600">
                          <ShoppingCart className="h-12 w-12" />
                          <p className="text-center text-sm font-medium text-zinc-400">Tocá un producto para agregarlo al carrito</p>
                        </div>
                      ) : (
                        <>
                          {/* Lista del carrito (con scroll) */}
                          <div className="flex-1 overflow-y-auto min-h-0 p-5 pb-3">
                            <div className="flex flex-col gap-3">
                              <div className="rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-700/40 dark:bg-emerald-900/10">
                                <div className="divide-y divide-emerald-100 dark:divide-emerald-800/40">
                                  {wiz.items.map((it, i) => {
                                    const esDecimal = it.unidad === 'kg';
                                    const stepCant = esDecimal ? 0.5 : 1;
                                    const modo = modoCarrito[i] ?? 'cantidad';
                                    return (
                                      <div key={i} className="px-3 py-2.5">
                                        {/* Nombre + total + eliminar */}
                                        <div className="flex items-center gap-2">
                                          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">{it.nombre}</p>
                                          <span className="shrink-0 text-sm font-bold text-emerald-700 dark:text-emerald-400">{formatMoneda(it.subtotal)}</span>
                                          <button type="button" onClick={() => removeFromCart(i)}
                                            className="shrink-0 rounded-lg p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30">
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>

                                        {/* Toggle + input */}
                                        <div className="mt-2 flex items-center gap-2">
                                          <div className="flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 text-xs font-bold dark:border-zinc-600">
                                            <button type="button"
                                              onClick={() => setModoCarrito((p) => ({ ...p, [i]: 'cantidad' }))}
                                              className={`px-2.5 py-1.5 transition ${modo === 'cantidad' ? 'bg-emerald-500 text-white' : 'bg-white text-zinc-500 hover:bg-zinc-50 dark:bg-zinc-800 dark:text-zinc-400'}`}>
                                              Cantidad
                                            </button>
                                            <button type="button"
                                              onClick={() => setModoCarrito((p) => ({ ...p, [i]: 'monto' }))}
                                              className={`px-2.5 py-1.5 transition ${modo === 'monto' ? 'bg-emerald-500 text-white' : 'bg-white text-zinc-500 hover:bg-zinc-50 dark:bg-zinc-800 dark:text-zinc-400'}`}>
                                              Monto $
                                            </button>
                                          </div>

                                          {modo === 'cantidad' ? (
                                            <div className="flex flex-1 items-center gap-1">
                                              <button type="button" onClick={() => updateCartCantidad(i, -stepCant)}
                                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300 bg-white text-zinc-600 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-zinc-800">
                                                <Minus className="h-3.5 w-3.5" />
                                              </button>
                                              <input
                                                type="number" min={stepCant} step={stepCant}
                                                value={it.cantidad || ''}
                                                onChange={(e) => {
                                                  const v = esDecimal ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
                                                  if (v > 0) updateCartCantidad(i, v - it.cantidad);
                                                }}
                                                className="h-8 w-14 rounded-lg border border-emerald-300 bg-white text-center text-sm font-bold text-zinc-800 focus:outline-none dark:border-emerald-700 dark:bg-zinc-800 dark:text-zinc-100"
                                              />
                                              <button type="button" onClick={() => updateCartCantidad(i, stepCant)}
                                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300 bg-white text-zinc-600 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-zinc-800">
                                                <Plus className="h-3.5 w-3.5" />
                                              </button>
                                              <span className="text-xs text-zinc-400">{it.unidad}</span>
                                            </div>
                                          ) : (
                                            <div className="flex flex-1 items-center gap-2">
                                              <div className="relative flex-1">
                                                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-400">$</span>
                                                <input
                                                  type="number" min="0" step="1" placeholder="0" autoFocus
                                                  value={it.subtotal || ''}
                                                  onChange={(e) => updateCartPorMonto(i, e.target.value)}
                                                  className="h-8 w-full rounded-lg border border-emerald-300 bg-white pl-7 pr-3 text-right text-sm font-bold text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-emerald-700 dark:bg-zinc-800 dark:text-zinc-100"
                                                />
                                              </div>
                                              {it.cantidad > 0 && (
                                                <span className="shrink-0 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                                  = {it.cantidad} {it.unidad}
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Sección inferior del carrito (fija) */}
                          <div className="flex shrink-0 flex-col gap-3 px-5 pb-5 pt-0">
                            <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-100 px-4 py-3 dark:border-emerald-800/40 dark:bg-emerald-900/30">
                              <span className="text-sm font-bold text-zinc-700 dark:text-zinc-200">Total</span>
                              <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatMoneda(totalVenta)}</span>
                            </div>

                            {/* Notas */}
                            <input type="text" value={wiz.notas}
                              onChange={(e) => setWiz((prev) => ({ ...prev, notas: e.target.value }))}
                              placeholder="Notas (opcional)..."
                              className="h-10 w-full shrink-0 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 text-sm text-zinc-700 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                            />
                          </div>
                        </>
                      )}
                    </div>

                  </div>
                )}

                {/* ══ VENTA: Paso 2 — Pago ════════════════════════════════ */}
                {isVenta && step === 2 && (
                  <div className="space-y-4">
                    {/* Descuento cumpleaños — solo visible si hay torta en el carrito */}
                    {wiz.items.some((i) => normalizeStr(i.nombre).includes('torta o imperial')) && (
                      <label className="flex cursor-pointer items-center gap-3 rounded-md border-2 border-dashed border-amber-300 bg-amber-50 px-4 py-3 transition hover:bg-amber-100 dark:border-amber-600/50 dark:bg-amber-900/20 dark:hover:bg-amber-900/30">
                        <input
                          type="checkbox"
                          checked={wiz.descuentoCumple}
                          onChange={(e) => setWiz((prev) => ({ ...prev, descuentoCumple: e.target.checked }))}
                          className="h-5 w-5 accent-amber-500"
                        />
                        <div className="flex-1">
                          <p className="text-sm font-bold text-amber-800 dark:text-amber-200">Descuento por cumpleaños</p>
                          <p className="text-xs text-amber-600 dark:text-amber-400">30% de descuento en tortas</p>
                        </div>
                      </label>
                    )}

                    <div className="rounded-md bg-emerald-50 px-4 py-3 text-center dark:bg-emerald-900/20">
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Total a cobrar</p>
                      {wiz.descuentoCumple && hayTorta && (
                        <p className="text-base font-semibold text-zinc-400 line-through dark:text-zinc-500">{formatMoneda(totalVenta)}</p>
                      )}
                      <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300">{formatMoneda(totalConDescuento)}</p>
                      {wiz.importe_redondeado && parseFloat(wiz.importe_redondeado) > 0 && (
                        <p className="mt-1 text-sm font-semibold text-blue-600 dark:text-blue-400">
                          Redondeado: {formatMoneda(parseFloat(wiz.importe_redondeado))}
                        </p>
                      )}
                    </div>

                    {/* Redondeo — monto personalizado */}
                    <div>
                      <label className="mb-1.5 text-xs font-bold text-zinc-400">Redondeo (opcional)</label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg font-bold text-zinc-400">$</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder={formatMoneda(totalConDescuento)}
                          value={wiz.importe_redondeado}
                          onChange={(e) => setWiz((prev) => ({ ...prev, importe_redondeado: e.target.value }))}
                          className="h-11 w-full rounded-xl border-2 border-zinc-200 bg-white pl-9 pr-4 text-sm font-bold text-zinc-800 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">Ingresá el monto que desees cobrar</p>
                    </div>

                    <div>
                      <p className="mb-1.5 text-xs font-bold text-zinc-400">Medio de pago 1</p>
                      <select
                        value={wiz.medio}
                        onChange={(e) => setWiz((prev) => ({ ...prev, medio: e.target.value, medio2: prev.medio2 === e.target.value ? '' : prev.medio2 }))}
                        className="h-11 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">Seleccioná un medio...</option>
                        {MEDIOS_VENTA.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>

                    {/* Segundo medio */}
                    <div>
                      <button type="button"
                        onClick={() => { setSegundoMedio((v) => !v); setWiz((prev) => ({ ...prev, medio2: '', importe_medio1: '', importe_medio2: '' })); }}
                        className={`w-full rounded-xl border-2 py-2.5 text-sm font-bold transition ${
                          medio2Activo
                            ? 'border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-700 dark:text-zinc-200'
                            : 'border-dashed border-zinc-300 bg-transparent text-zinc-400 hover:border-zinc-400 hover:text-zinc-600 dark:border-zinc-600 dark:hover:border-zinc-500'
                        }`}
                      >
                        {medio2Activo ? '✕ Quitar segundo medio' : '+ Agregar segundo medio de pago'}
                      </button>
                    </div>

                    {medio2Activo && (
                      <div className="space-y-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-700">
                        <div>
                          <p className="mb-1.5 text-xs font-bold text-zinc-400">Medio de pago 2</p>
                          <select
                            value={wiz.medio2.trim()}
                            onChange={(e) => setWiz((prev) => ({ ...prev, medio2: e.target.value }))}
                            className="h-11 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                          >
                            <option value="">Seleccioná un medio...</option>
                            {MEDIOS_VENTA.filter((m) => m !== wiz.medio).map((m) => <option key={m} value={m}>{m}</option>)}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <p className="mb-1 text-xs font-semibold text-zinc-400">{wiz.medio || 'Medio 1'}</p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-zinc-400">$</span>
                              <input type="number" min="0" step="1" placeholder="0"
                                value={wiz.importe_medio1}
                                onChange={(e) => setWiz((prev) => ({ ...prev, importe_medio1: e.target.value }))}
                                className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white pl-7 pr-2 text-right text-sm font-bold text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                              />
                            </div>
                          </div>
                          <div>
                            <p className="mb-1 text-xs font-semibold text-zinc-400">{wiz.medio2.trim() || 'Medio 2'}</p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-zinc-400">$</span>
                              <input type="text" readOnly
                                value={importeMedio1Num > 0 && importeMedio1Num < totalConDescuento ? formatMoneda(totalConDescuento - importeMedio1Num) : ''}
                                placeholder="auto"
                                className="h-10 w-full cursor-default rounded-xl border-2 border-zinc-200 bg-zinc-100 pl-7 pr-2 text-right text-sm font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ══ INGRESO manual: Monto + comentario ═════════════════ */}
                {isIngresoManual && step === 1 && (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-2 text-xs font-bold text-zinc-400">Monto en efectivo</p>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-zinc-400">$</span>
                        <input type="number" min="0.01" step="0.01" placeholder="0"
                          value={wiz.importe}
                          onChange={(e) => setWiz((prev) => ({ ...prev, importe: e.target.value }))}
                          autoFocus
                          className="h-16 w-full rounded-md border-2 border-zinc-200 bg-white pl-12 pr-4 text-center text-3xl font-bold text-zinc-800 focus:border-sky-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-xs font-bold text-zinc-400">Comentario</p>
                      <input type="text" value={wiz.notas}
                        onChange={(e) => setWiz((prev) => ({ ...prev, notas: e.target.value }))}
                        placeholder="¿De dónde viene este ingreso?"
                        className="h-12 w-full rounded-md border-2 border-zinc-200 bg-white px-4 text-base text-zinc-700 focus:border-sky-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                )}

                {/* ══ EGRESO: Paso 1 — Subtipo ════════════════════════════ */}
                {!isVenta && !isIngresoManual && step === 1 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-zinc-400">¿Qué tipo de egreso?</p>
                    {SUBTIPOS_EGRESO.map((s) => (
                      <button key={s.value} type="button"
                        onClick={() => setWiz((prev) => ({ ...prev, subtipo: s.value }))}
                        className={`w-full rounded-md border-2 px-5 py-4 text-left text-base font-bold transition active:scale-[0.98] ${
                          wiz.subtipo === s.value
                            ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-white dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-200'
                        }`}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* ══ EGRESO: Paso 2 — Importe + Notas ═══════════════════ */}
                {!isVenta && !isIngresoManual && step === 2 && (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-2 text-xs font-bold text-zinc-400">Importe</p>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-zinc-400">$</span>
                        <input type="number" min="0.01" step="0.01" placeholder="0"
                          value={wiz.importe}
                          onChange={(e) => setWiz((prev) => ({ ...prev, importe: e.target.value }))}
                          autoFocus
                          className="h-16 w-full rounded-md border-2 border-zinc-200 bg-white pl-12 pr-4 text-center text-3xl font-bold text-zinc-800 focus:border-rose-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-xs font-bold text-zinc-400">Notas (opcional)</p>
                      <input type="text" value={wiz.notas}
                        onChange={(e) => setWiz((prev) => ({ ...prev, notas: e.target.value }))}
                        placeholder="Observaciones..."
                        className="h-12 w-full rounded-md border-2 border-zinc-200 bg-white px-4 text-base text-zinc-700 focus:border-rose-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                )}

              </div>

              {/* Footer — navegación */}
              <div className="flex items-center gap-3 border-t border-zinc-200 px-6 py-4 dark:border-zinc-700">
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border-2 border-zinc-200 bg-zinc-50 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>

                {step < totalSteps ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!canNext()}
                    className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-md text-base font-bold transition ${
                      canNext()
                        ? wiz.tipo === 'ingreso'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]'
                          : 'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-zinc-200 text-zinc-400 dark:bg-zinc-700 dark:text-zinc-500'
                    }`}
                  >
                    Siguiente <ChevronRight className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGuardar}
                    disabled={!canNext() || saving}
                    className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-md text-base font-bold transition ${
                      canNext() && !saving
                        ? isIngresoManual
                          ? 'bg-sky-600 text-white hover:bg-sky-700 active:scale-[0.98]'
                          : wiz.tipo === 'ingreso'
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]'
                            : 'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-zinc-200 text-zinc-400 dark:bg-zinc-700 dark:text-zinc-500'
                    }`}
                  >
                    {saving ? 'Guardando...' : 'Confirmar'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Modal editar ─────────────────────────────────────────────────────── */}
      {editTarget && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setEditTarget(null)}
          >
            <div
              className="w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-5 dark:border-zinc-700">
                <h2 className="text-base font-bold text-zinc-800 dark:text-white">Editar operación</h2>
                <button onClick={() => setEditTarget(null)} className="rounded-lg p-1 text-zinc-400 hover:text-zinc-600">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4 px-6 py-5">
                {/* Importe */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Importe</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editForm.importe}
                    onChange={(e) => setEditForm((f) => ({ ...f, importe: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
                  />
                </div>
                {/* Medio */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Medio de pago</label>
                  <select
                    value={editForm.medio}
                    onChange={(e) => setEditForm((f) => ({ ...f, medio: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
                  >
                    {MEDIOS_VENTA.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                {/* Turno */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Turno</label>
                  <select
                    value={editForm.turno}
                    onChange={(e) => setEditForm((f) => ({ ...f, turno: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
                  >
                    {TURNOS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                {/* Notas */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Notas</label>
                  <textarea
                    value={editForm.notas}
                    onChange={(e) => setEditForm((f) => ({ ...f, notas: e.target.value }))}
                    rows={2}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex gap-3 border-t border-zinc-100 px-6 py-4 dark:border-zinc-700">
                <button
                  onClick={() => setEditTarget(null)}
                  className="flex-1 rounded-md border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 dark:border-zinc-600 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleGuardarEdicion}
                  disabled={savingEdit}
                  className="flex-1 rounded-md bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Modal eliminar ───────────────────────────────────────────────────── */}
      {deletingId && deleteTarget && (
        <ConfirmationModal
          isOpen
          title="Eliminar operación"
          message={`¿Eliminar la operación de ${formatMoneda(deleteTarget.importe)} (${deleteTarget.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'})?`}
          confirmText="Eliminar"
          isDangerous
          onConfirm={handleConfirmarEliminar}
          onClose={() => { setDeletingId(null); setDeleteTarget(null); }}
        />
      )}

      {/* ── Modal Cierre X / Cierre Z ────────────────────────────────────────── */}
      {cierreModal.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4 dark:border-zinc-800">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">Cierre Z — Fanzolato</h2>
                <button
                  type="button"
                  onClick={() => setCierreModal((p) => ({ ...p, open: false }))}
                  disabled={cierreModal.saving}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="px-6 py-5 space-y-4">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Resumen del cierre del día. Se registrará automáticamente en <strong>Contabilidad</strong>.
                </p>

                {/* Selector de fecha — solo developer */}
                {isDeveloper && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">Fecha (dev):</label>
                    <input
                      type="date"
                      value={cierreModal.fechaCierre}
                      onChange={(e) => {
                        const nuevaFecha = e.target.value;
                        setCierreModal((prev) => ({
                          ...prev,
                          fechaCierre:      nuevaFecha,
                          primerTicket:     null,
                          ultimoTicket:     null,
                          sumaTickets:      0,
                          montoAlicuota105: 0,
                          montoAlicuota21:  0,
                          loadingTickets:   true,
                          facturasAnuladas: [],
                        }));
                        void cargarDatosTicketsDia(nuevaFecha);
                      }}
                      className="flex-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
                    />
                  </div>
                )}

                {/* Aviso de arrastre de días sin cierre Z */}
                {!cierreModal.loadingTickets && cierreModal.fechaDesde && (() => {
                  const desde = new Date(`${cierreModal.fechaDesde}T00:00:00`);
                  const diaSiguienteDesde = new Date(desde);
                  diaSiguienteDesde.setDate(diaSiguienteDesde.getDate() + 1);
                  const inicioRango = diaSiguienteDesde.toLocaleDateString('sv-SE');
                  return inicioRango !== cierreModal.fechaCierre ? (
                    <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200">
                      Este cierre incluye operaciones desde el <span className="font-bold">{inicioRango}</span> porque no hubo Cierre Z en los días anteriores.
                    </div>
                  ) : null;
                })()}

                {/* Resumen de tickets del día */}
                {cierreModal.loadingTickets ? (
                  <div className="rounded-lg bg-zinc-50 p-3 text-center text-sm text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    Cargando datos de tickets...
                  </div>
                ) : cierreModal.primerTicket !== null && cierreModal.ultimoTicket !== null ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-900/20">
                    <p className="mb-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Resumen del día
                    </p>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-emerald-700 dark:text-emerald-300">Primer ticket:</span>
                        <span className="font-bold text-emerald-900 dark:text-emerald-100">#{cierreModal.primerTicket}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-emerald-700 dark:text-emerald-300">Último ticket:</span>
                        <span className="font-bold text-emerald-900 dark:text-emerald-100">#{cierreModal.ultimoTicket}</span>
                      </div>
                      {(cierreModal.montoAlicuota105 > 0 || cierreModal.montoAlicuota21 > 0) && (
                        <div className="border-t border-emerald-200 pt-1 dark:border-emerald-700 space-y-1">
                          {cierreModal.montoAlicuota105 > 0 && (
                            <div className="flex justify-between">
                              <span className="text-emerald-600 dark:text-emerald-400">Alícuota 10,5%:</span>
                              <span className="font-medium text-emerald-800 dark:text-emerald-200">{formatMoneda(cierreModal.montoAlicuota105)}</span>
                            </div>
                          )}
                          {cierreModal.montoAlicuota21 > 0 && (
                            <div className="flex justify-between">
                              <span className="text-emerald-600 dark:text-emerald-400">Alícuota 21%:</span>
                              <span className="font-medium text-emerald-800 dark:text-emerald-200">{formatMoneda(cierreModal.montoAlicuota21)}</span>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="border-t border-emerald-200 pt-1 dark:border-emerald-700">
                        <div className="flex justify-between">
                          <span className="text-emerald-700 dark:text-emerald-300">Total facturado:</span>
                          <span className="font-bold text-emerald-900 dark:text-emerald-100">{formatMoneda(cierreModal.sumaTickets)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-zinc-50 p-3 text-center text-sm text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    No hay facturas emitidas en el día
                  </div>
                )}

                {/* Facturas anuladas del día */}
                {cierreModal.facturasAnuladas.length > 0 ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
                    <p className="mb-2 text-xs font-bold text-red-700 dark:text-red-300">
                      Operaciones anuladas (NC emitida)
                    </p>
                    <div className="space-y-1 text-sm">
                      {cierreModal.facturasAnuladas.map((fa) => (
                        <div key={fa.nro_cbte} className="flex justify-between">
                          <span className="text-red-700 dark:text-red-300">Ticket #{fa.nro_cbte}</span>
                          <span className="font-medium text-red-900 dark:text-red-100 line-through opacity-70">{formatMoneda(fa.importe_total)}</span>
                        </div>
                      ))}
                      <div className="border-t border-red-200 pt-1 dark:border-red-700">
                        <div className="flex justify-between">
                          <span className="font-bold text-red-700 dark:text-red-300">Total anulado:</span>
                          <span className="font-bold text-red-900 dark:text-red-100 line-through opacity-70">
                            {formatMoneda(cierreModal.facturasAnuladas.reduce((s, f) => s + f.importe_total, 0))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-zinc-50 p-3 text-center text-sm text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    No se han encontrado facturas anuladas en el día de la fecha
                  </div>
                )}
              </div>
              <div className="flex gap-3 border-t border-zinc-100 px-6 py-4 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCierreModal((p) => ({ ...p, open: false }))}
                  disabled={cierreModal.saving}
                  className="flex-1 rounded-xl border-2 border-zinc-200 bg-white py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleRegistrarCierre}
                  disabled={cierreModal.saving || cierreModal.primerTicket === null || cierreModal.sumaTickets <= 0}
                  className="flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-white transition hover:bg-primary-dark dark:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cierreModal.saving ? 'Guardando...' : 'Registrar Cierre Z'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Modal Cierres Z anteriores ──────────────────────────────────────────── */}
      {cierresModal.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
            <div className="flex max-h-[80vh] w-full max-w-md flex-col rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4 dark:border-zinc-800">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">Reimprimir Cierre Z</h2>
                <button
                  type="button"
                  onClick={() => setCierresModal((p) => ({ ...p, open: false }))}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {cierresModal.loading ? (
                  <div className="rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    Cargando cierres...
                  </div>
                ) : cierresAnteriores.length === 0 ? (
                  <div className="rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    No hay cierres Z registrados.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cierresAnteriores.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-900 dark:text-white">{c.fecha}</p>
                          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{c.detalle}</p>
                          <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{formatMoneda(c.monto)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => imprimirCierreAnterior(c.fecha)}
                          disabled={cierresModal.printingFecha !== null}
                          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Printer className="h-4 w-4" />
                          {cierresModal.printingFecha === c.fecha ? 'Preparando...' : 'Imprimir'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Impresión Cierre Z ──────────────────────────────────────────────────── */}
      {cierreImpresion && (
        <ModalPortal>
        <div id="cierre-z-print" className="hidden print:block bg-white p-10 text-black">
          <div className="max-w-sm mx-auto text-center space-y-4">
            <h1 className="text-2xl font-bold">Cierre Z — Fanzolato</h1>
            <p className="text-sm text-gray-500">{cierreImpresion.fecha}</p>
            <div className="border border-gray-300 rounded-xl p-6 text-left space-y-3 mt-4">
              <div className="flex justify-between text-sm">
                <span>Primer ticket:</span>
                <span className="font-bold">#{cierreImpresion.primerTicket}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Último ticket:</span>
                <span className="font-bold">#{cierreImpresion.ultimoTicket}</span>
              </div>
              {(cierreImpresion.montoAlicuota105 > 0 || cierreImpresion.montoAlicuota21 > 0) && (
                <div className="border-t border-gray-200 pt-3 space-y-1">
                  {cierreImpresion.montoAlicuota105 > 0 && (
                    <div className="flex justify-between text-sm">
                      <span>Alícuota 10,5%:</span>
                      <span>{formatMoneda(cierreImpresion.montoAlicuota105)}</span>
                    </div>
                  )}
                  {cierreImpresion.montoAlicuota21 > 0 && (
                    <div className="flex justify-between text-sm">
                      <span>Alícuota 21%:</span>
                      <span>{formatMoneda(cierreImpresion.montoAlicuota21)}</span>
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-between text-sm border-t border-gray-200 pt-3">
                <span className="font-bold">Total facturado:</span>
                <span className="font-bold text-lg">{formatMoneda(cierreImpresion.sumaTickets)}</span>
              </div>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* ── Modal de confirmación Cierre Z ────────────────────────────────────── */}
      {cierreModal.open && cierreModal.confirmando && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4 dark:border-zinc-800">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">Confirmar Cierre Z</h2>
              </div>
              <div className="px-6 py-5 space-y-4">
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  ¿Confirmas registrar el Cierre Z en Contabilidad?
                </p>
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 dark:border-violet-800 dark:bg-violet-900/20">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-violet-700 dark:text-violet-300">Primer ticket:</span>
                      <span className="font-bold text-violet-900 dark:text-violet-100">#{cierreModal.primerTicket}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-violet-700 dark:text-violet-300">Último ticket:</span>
                      <span className="font-bold text-violet-900 dark:text-violet-100">#{cierreModal.ultimoTicket}</span>
                    </div>
                    {(cierreModal.montoAlicuota105 > 0 || cierreModal.montoAlicuota21 > 0) && (
                      <div className="border-t border-violet-200 pt-2 dark:border-violet-700 space-y-1">
                        {cierreModal.montoAlicuota105 > 0 && (
                          <div className="flex justify-between">
                            <span className="text-violet-600 dark:text-violet-400">Alícuota 10,5%:</span>
                            <span className="font-medium text-violet-800 dark:text-violet-200">{formatMoneda(cierreModal.montoAlicuota105)}</span>
                          </div>
                        )}
                        {cierreModal.montoAlicuota21 > 0 && (
                          <div className="flex justify-between">
                            <span className="text-violet-600 dark:text-violet-400">Alícuota 21%:</span>
                            <span className="font-medium text-violet-800 dark:text-violet-200">{formatMoneda(cierreModal.montoAlicuota21)}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="border-t border-violet-200 pt-2 dark:border-violet-700">
                      <div className="flex justify-between">
                        <span className="text-violet-700 dark:text-violet-300">Total a registrar:</span>
                        <span className="font-bold text-violet-900 dark:text-violet-100">{formatMoneda(cierreModal.sumaTickets)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex gap-3 border-t border-zinc-100 px-6 py-4 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCierreModal((p) => ({ ...p, confirmando: false }))}
                  disabled={cierreModal.saving}
                  className="flex-1 rounded-xl border-2 border-zinc-200 bg-white py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarCierre}
                  disabled={cierreModal.saving}
                  className="flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-white transition hover:bg-primary-dark dark:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cierreModal.saving ? 'Registrando...' : 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
