'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Moon, Search, ShoppingCart, Store, Sun, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import { useTheme } from '@/hooks/useTheme';

type SalonProductRow = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  activo?: boolean | null;
  [key: string]: any;
};

type CatalogItem = {
  id: string;
  nombre: string;
  precio: number;
  categoria: string;
  imagenUrl: string | null;
  stockByBranch: Record<SucursalTienda, number>;
};

type VentaItem = {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
};

type VentaRegistro = {
  id: string;
  createdAt: string;
  total: number;
  totalUnidades: number;
  canal: 'manual';
  estado: 'pendiente_comprobante' | 'confirmada';
  items: VentaItem[];
  clienteNombre: string;
  modalidadEntrega: 'takeaway' | 'delivery';
  medioPago: 'transferencia' | 'efectivo';
  sucursal: SucursalTienda;
  direccionEntrega: string | null;
  ubicacionPin: string | null;
};

type SucursalTienda = 'fanzolato' | 'don_bosco';
type SucursalRow = {
  codigo: string;
  nombre: string;
  direccion: string | null;
  activo: boolean;
};
type SucursalOption = {
  key: SucursalTienda;
  codigo: string;
  nombre: string;
  direccion: string;
};

const IMAGE_COLUMNS = ['imagen_url', 'image_url', 'foto_url'] as const;
const STOCK_COLUMNS = ['stock', 'cantidad_stock', 'cantidad_disponible'] as const;
const SUCURSAL_COLUMNS = {
  fanzolato: 'stock_fanzolato',
  don_bosco: 'stock_don_bosco',
} as const;
const SUCURSAL_DEFAULTS: Record<SucursalTienda, SucursalOption> = {
  fanzolato: {
    key: 'fanzolato',
    codigo: 'YB',
    nombre: 'Yerba Buena',
    direccion: 'Fanzolato y Avellaneda, Yerba Buena',
  },
  don_bosco: {
    key: 'don_bosco',
    codigo: 'DB',
    nombre: 'Don Bosco',
    direccion: 'Don Bosco 1715, San Miguel de Tucuman',
  },
};
const LOCAL_IMAGE_MAP_KEY = 'tienda_virtual_salon_image_map_v1';
const LOCAL_STOCK_MAP_KEY = 'tienda_virtual_salon_stock_map_v1';
const WHATSAPP_PHONE = '+543815151163';
const TRANSFER_ALIAS = 'DIEGOGS92';

export default function TiendaVirtualClientesPage() {
  const { showToast, ToastContainer } = useToast();
  const { isDark, toggleTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<SucursalTienda | null>(null);
  const [showBranchSelector, setShowBranchSelector] = useState(true);
  const [showBranchDropdown, setShowBranchDropdown] = useState(false);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [branchOptions, setBranchOptions] = useState<SucursalOption[]>([
    SUCURSAL_DEFAULTS.fanzolato,
    SUCURSAL_DEFAULTS.don_bosco,
  ]);
  const [clienteNombre, setClienteNombre] = useState('');
  const [modalidadEntrega, setModalidadEntrega] = useState<'takeaway' | 'delivery' | null>(null);
  const [medioPago, setMedioPago] = useState<'transferencia' | 'efectivo' | null>(null);
  const [direccionEntrega, setDireccionEntrega] = useState('');

  const [imageColumn, setImageColumn] = useState<string | null>(null);
  const [stockColumn, setStockColumn] = useState<string | null>(null);
  const [stockFanzolatoColumn, setStockFanzolatoColumn] = useState<string | null>(null);
  const [stockDonBoscoColumn, setStockDonBoscoColumn] = useState<string | null>(null);

  const [localImageMap, setLocalImageMap] = useState<Record<string, string>>({});
  const [localStockMap, setLocalStockMap] = useState<Record<string, number>>({});
  const branchDropdownRef = useRef<HTMLDivElement | null>(null);

  const branchLabel = useCallback((branch: SucursalTienda) => {
    const option = branchOptions.find((item) => item.key === branch);
    return option?.nombre ?? SUCURSAL_DEFAULTS[branch].nombre;
  }, [branchOptions]);

  const branchAddress = useCallback((branch: SucursalTienda) => {
    const option = branchOptions.find((item) => item.key === branch);
    return option?.direccion ?? SUCURSAL_DEFAULTS[branch].direccion;
  }, [branchOptions]);

  const branchMapUrl = useCallback((address: string) => {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  }, []);

  const loadLocalImageMap = useCallback(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_IMAGE_MAP_KEY);
      if (!raw) return {};
      return (JSON.parse(raw) as Record<string, string>) ?? {};
    } catch {
      return {};
    }
  }, []);

  const loadLocalStockMap = useCallback(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_STOCK_MAP_KEY);
      if (!raw) return {};
      return (JSON.parse(raw) as Record<string, number>) ?? {};
    } catch {
      return {};
    }
  }, []);

  const detectColumn = useCallback(async (table: string, columns: readonly string[]) => {
    for (const col of columns) {
      const { error } = await supabase.from(table).select(`id, ${col}`).limit(1);
      if (!error) return col;
    }
    return null;
  }, []);

  const branchFromCode = useCallback((codigo: string): SucursalTienda | null => {
    const normalized = codigo.trim().toUpperCase();
    if (normalized === 'YB' || normalized === 'FANZOLATO') return 'fanzolato';
    if (normalized === 'DB' || normalized === 'DON_BOSCO') return 'don_bosco';
    return null;
  }, []);

  const loadBranchOptions = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('sucursales')
        .select('codigo, nombre, direccion, activo')
        .eq('activo', true)
        .order('nombre', { ascending: true });

      if (error) throw error;

      const rows = (data ?? []) as SucursalRow[];
      if (rows.length === 0) return;

      const next: Partial<Record<SucursalTienda, SucursalOption>> = {};
      rows.forEach((row) => {
        const key = branchFromCode(String(row.codigo || ''));
        if (!key) return;
        next[key] = {
          key,
          codigo: String(row.codigo || SUCURSAL_DEFAULTS[key].codigo).toUpperCase(),
          nombre: String(row.nombre || SUCURSAL_DEFAULTS[key].nombre),
          direccion: String(row.direccion || SUCURSAL_DEFAULTS[key].direccion),
        };
      });

      setBranchOptions([
        next.fanzolato ?? SUCURSAL_DEFAULTS.fanzolato,
        next.don_bosco ?? SUCURSAL_DEFAULTS.don_bosco,
      ]);
    } catch (error) {
      console.error('Error cargando sucursales para tienda virtual:', error);
    }
  }, [branchFromCode]);

  const fetchCatalogo = useCallback(
    async (
      detectedImageColumn: string | null,
      detectedStockColumn: string | null,
      detectedStockFanzolatoColumn: string | null,
      detectedStockDonBoscoColumn: string | null,
      imageMap: Record<string, string>,
      stockMap: Record<string, number>
    ) => {
      try {
        setLoading(true);
        const columns = ['id', 'nombre', 'precio', 'categoria', 'activo'];
        if (detectedImageColumn) columns.push(detectedImageColumn);
        if (detectedStockColumn) columns.push(detectedStockColumn);
        if (detectedStockFanzolatoColumn) columns.push(detectedStockFanzolatoColumn);
        if (detectedStockDonBoscoColumn) columns.push(detectedStockDonBoscoColumn);

        const { data, error } = await supabase
          .from('reventa_productos_salon')
          .select(columns.join(', '))
          .eq('activo', true)
          .order('nombre', { ascending: true });

        if (error) throw error;

        const rows = (data || []) as SalonProductRow[];
        const mapped: CatalogItem[] = rows.map((row) => {
          const dbStock = detectedStockColumn ? Number(row[detectedStockColumn] ?? 0) : 0;
          const fallbackStock = Number(stockMap[row.id] ?? 0);
          const stockFallback = Math.max(0, detectedStockColumn ? dbStock : fallbackStock);
          const stockFanzolato = detectedStockFanzolatoColumn
            ? Math.max(0, Number(row[detectedStockFanzolatoColumn] ?? 0))
            : stockFallback;
          const stockDonBosco = detectedStockDonBoscoColumn
            ? Math.max(0, Number(row[detectedStockDonBoscoColumn] ?? 0))
            : stockFallback;
          return {
            id: row.id,
            nombre: String(row.nombre || ''),
            precio: Number(row.precio || 0),
            categoria: String(row.categoria || 'Sin categoria'),
            imagenUrl: detectedImageColumn ? (row[detectedImageColumn] as string | null) ?? null : null,
            stockByBranch: {
              fanzolato: stockFanzolato,
              don_bosco: stockDonBosco,
            },
          };
        });

        setCatalogo(mapped);
      } catch (error) {
        console.error('Error cargando catalogo publico:', error);
        showToast('No se pudo cargar el catalogo.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const imageMap = loadLocalImageMap();
    const stockMap = loadLocalStockMap();
    setLocalImageMap(imageMap);
    setLocalStockMap(stockMap);
    void loadBranchOptions();

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_STOCK_MAP_KEY || event.key === LOCAL_IMAGE_MAP_KEY) {
        const nextImageMap = loadLocalImageMap();
        const nextStockMap = loadLocalStockMap();
        setLocalImageMap(nextImageMap);
        setLocalStockMap(nextStockMap);
        void fetchCatalogo(
          imageColumn,
          stockColumn,
          stockFanzolatoColumn,
          stockDonBoscoColumn,
          nextImageMap,
          nextStockMap
        );
      }
    };

    window.addEventListener('storage', onStorage);

    void (async () => {
      const detectedImage = await detectColumn('reventa_productos_salon', IMAGE_COLUMNS);
      const detectedStock = await detectColumn('reventa_productos_salon', STOCK_COLUMNS);
      const detectedStockFanzolato = await detectColumn('reventa_productos_salon', [SUCURSAL_COLUMNS.fanzolato]);
      const detectedStockDonBosco = await detectColumn('reventa_productos_salon', [SUCURSAL_COLUMNS.don_bosco]);
      setImageColumn(detectedImage);
      setStockColumn(detectedStock);
      setStockFanzolatoColumn(detectedStockFanzolato);
      setStockDonBoscoColumn(detectedStockDonBosco);
      await fetchCatalogo(
        detectedImage,
        detectedStock,
        detectedStockFanzolato,
        detectedStockDonBosco,
        imageMap,
        stockMap
      );
    })();

    return () => window.removeEventListener('storage', onStorage);
  }, [
    detectColumn,
    fetchCatalogo,
    imageColumn,
    stockColumn,
    stockFanzolatoColumn,
    stockDonBoscoColumn,
    loadLocalImageMap,
    loadLocalStockMap,
    loadBranchOptions,
  ]);

  useEffect(() => {
    if (!showBranchDropdown) return;
    const onClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(target)) {
        setShowBranchDropdown(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [showBranchDropdown]);

  const filteredCatalogo = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogo;
    return catalogo.filter((p) => p.nombre.toLowerCase().includes(q) || p.categoria.toLowerCase().includes(q));
  }, [catalogo, query]);

  const cartItems = useMemo(
    () =>
      Object.entries(carrito)
        .map(([id, qty]) => {
          const item = catalogo.find((p) => p.id === id);
          if (!item || qty <= 0) return null;
          return { ...item, qty };
        })
        .filter(Boolean) as Array<CatalogItem & { qty: number }>,
    [carrito, catalogo]
  );

  const totalCarrito = useMemo(() => cartItems.reduce((acc, item) => acc + item.precio * item.qty, 0), [cartItems]);
  const totalUnidadesCarrito = useMemo(() => cartItems.reduce((acc, item) => acc + item.qty, 0), [cartItems]);
  const currentBranch: SucursalTienda = selectedBranch ?? 'fanzolato';

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  const addToCart = (productId: string) => {
    if (!selectedBranch) {
      setShowBranchSelector(true);
      showToast('Antes de agregar, elegi una sucursal.', 'info');
      return;
    }
    const product = catalogo.find((p) => p.id === productId);
    if (!product) return;
    const branchStock = product.stockByBranch[selectedBranch] ?? 0;

    const current = carrito[productId] || 0;
    if (current >= branchStock) {
      showToast('Este producto ya no tiene mas stock disponible.', 'info');
      return;
    }

    setCarrito((prev) => ({ ...prev, [productId]: current + 1 }));
  };

  const removeFromCart = (productId: string) => {
    setCarrito((prev) => {
      const current = prev[productId] || 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: current - 1 };
    });
  };

  const createPendingOrder = async (items: Array<CatalogItem & { qty: number }>) => {
    if (!modalidadEntrega || !medioPago) {
      throw new Error('Falta modalidad o medio de pago.');
    }
    const totalUnidades = items.reduce((acc, item) => acc + item.qty, 0);
    const registro: VentaRegistro = {
      id: `ped-${Date.now()}`,
      createdAt: new Date().toISOString(),
      total: items.reduce((acc, item) => acc + item.precio * item.qty, 0),
      totalUnidades,
      canal: 'manual',
      estado: 'pendiente_comprobante',
      clienteNombre: clienteNombre.trim(),
      modalidadEntrega,
      medioPago,
      sucursal: currentBranch,
      direccionEntrega: modalidadEntrega === 'delivery' ? direccionEntrega.trim() || null : null,
      ubicacionPin: null,
      items: items.map((item) => ({
        id: item.id,
        nombre: item.nombre,
        precio: item.precio,
        cantidad: item.qty,
        subtotal: item.precio * item.qty,
      })),
    };

    const response = await fetch('/api/tienda-virtual/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order: registro }),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json?.ok || !json?.order) {
      throw new Error(String(json?.error || 'No se pudo guardar el pedido.'));
    }
    return json.order as VentaRegistro;
  };

  const openWhatsApp = (message: string) => {
    const phone = WHATSAPP_PHONE.replace(/\D/g, '');
    const text = encodeURIComponent(message);
    const appUrl = `whatsapp://send?phone=${phone}&text=${text}`;
    const webUrl = `https://wa.me/${phone}?text=${text}`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);

    if (isMobile) {
      window.location.href = appUrl;
      window.setTimeout(() => {
        window.open(webUrl, '_blank', 'noopener,noreferrer');
      }, 1200);
      return;
    }

    window.open(webUrl, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (modalidadEntrega === 'delivery' && medioPago === 'efectivo') {
      setMedioPago(null);
    }
  }, [medioPago, modalidadEntrega]);

  const changeBranch = (nextBranch: SucursalTienda) => {
    if (nextBranch === selectedBranch) return;
    if (cartItems.length > 0) {
      const proceed = window.confirm('Si cambias la sucursal, se vaciara tu carrito actual. Queres continuar?');
      if (!proceed) return;
      setCarrito({});
    }
    setSelectedBranch(nextBranch);
    setShowBranchSelector(false);
    setShowBranchDropdown(false);
  };

  const confirmarCompra = async () => {
    if (cartItems.length === 0) {
      showToast('Tu carrito esta vacio.', 'info');
      return;
    }
    if (!clienteNombre.trim()) {
      showToast('Escribi tu nombre para continuar.', 'error');
      return;
    }
    if (!modalidadEntrega) {
      showToast('Selecciona una modalidad para continuar.', 'error');
      return;
    }
    if (modalidadEntrega === 'delivery' && !direccionEntrega.trim()) {
      showToast('Para delivery, agrega una direccion.', 'error');
      return;
    }
    if (!medioPago) {
      showToast('Selecciona un medio de pago para continuar.', 'error');
      return;
    }
    if (modalidadEntrega === 'delivery' && medioPago === 'efectivo') {
      showToast('Efectivo solo esta disponible para retiro en sucursal.', 'error');
      return;
    }

    for (const item of cartItems) {
      const branchStock = item.stockByBranch[currentBranch] ?? 0;
      if (item.qty > branchStock) {
        showToast(`Stock insuficiente para ${item.nombre}.`, 'error');
        return;
      }
    }

    setConfirming(true);
    try {
      const pedido = await createPendingOrder(cartItems);
      const lines = cartItems.map((item) => {
        const subtotal = item.precio * item.qty;
        return `- ${item.nombre} x${item.qty} (${formatCurrency(item.precio)} c/u) = ${formatCurrency(subtotal)}`;
      });
      const message = [
        `¡Hola, Soy ${clienteNombre.trim()}! Quiero realizar el siguiente pedido por favor:`,
        ...lines,
        `- Total productos: ${pedido.totalUnidades}`,
        `- Total: ${formatCurrency(pedido.total)}`,
        modalidadEntrega === 'takeaway'
          ? `Voy a retirarlo por la sucursal de ${branchLabel(currentBranch)}.`
          : 'Quiero recibirlo por delivery.',
        `Medio de pago: ${
          modalidadEntrega === 'delivery'
            ? 'Transferencia'
            : medioPago === 'efectivo'
              ? 'Efectivo al retirar'
              : 'Transferencia'
        }.`,
        ...(modalidadEntrega === 'delivery'
          ? [
              `Direccion: ${direccionEntrega.trim() || '-'}`,
            ]
          : []),
        '¡Muchas gracias!',
      ].join('\n');

      setCarrito({});
      setShowConfirmModal(false);
      setClienteNombre('');
      setModalidadEntrega(null);
      setMedioPago(null);
      setDireccionEntrega('');
      showToast(`Pedido ${pedido.id} generado. Enviando mensaje por WhatsApp...`, 'success');
      openWhatsApp(message);
    } catch (error) {
      console.error('Error generando pedido de tienda virtual:', error);
      showToast('No se pudo enviar el pedido.', 'error');
    } finally {
      setConfirming(false);
    }
  };

  const openCheckout = () => {
    setModalidadEntrega(null);
    setMedioPago(null);
    setShowMobileCart(false);
    setShowConfirmModal(true);
  };

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-6 px-3 pb-8 pt-6 sm:px-6 lg:px-8">
      <ToastContainer />

      <header className="module-hero flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-primary dark:text-amber-300 sm:text-3xl">
            <img src="/logo-las-delicias.svg" alt="Las Delicias" className="h-[80px] w-[80px] rounded-full object-contain" />
            <span>Hace tu pedido online en Las Delicias</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Elegi tus productos y finaliza tu pedido por WhatsApp en minutos.</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div ref={branchDropdownRef} className="relative">
            <div className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <span className="px-3">
                <span className="hidden sm:inline">Sucursal:</span> {branchLabel(currentBranch)}
              </span>
              <button
                type="button"
                onClick={() => setShowBranchDropdown((prev) => !prev)}
                aria-label="Desplegar sucursales"
                className="inline-flex h-full items-center border-l border-slate-200 px-2.5 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${showBranchDropdown ? 'rotate-180' : ''}`} />
              </button>
            </div>
            {showBranchDropdown && (
              <div className="absolute right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {branchOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => changeBranch(option.key)}
                    className={`w-full px-3 py-2.5 text-left text-sm transition ${
                      currentBranch === option.key
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p>{option.nombre}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{option.direccion}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {isDark ? 'Modo claro' : 'Modo oscuro'}
          </button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Estas comprando en</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {branchLabel(currentBranch)} - {branchAddress(currentBranch)}
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o categoria"
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Cargando productos...</p>
          ) : filteredCatalogo.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No encontramos productos con esa busqueda.</p>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {filteredCatalogo.map((item) => {
                const inCart = carrito[item.id] || 0;
                const stockActivo = item.stockByBranch[currentBranch] ?? 0;
                const agotado = stockActivo <= 0;
                return (
                  <article
                    key={item.id}
                    className="group rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="mb-2 aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      {item.imagenUrl ? (
                        <img
                          src={item.imagenUrl}
                          alt={item.nombre}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105 group-hover:brightness-110"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-400">
                          <Store className="h-8 w-8" />
                        </div>
                      )}
                    </div>
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.nombre}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.categoria}</p>
                    <p className="mt-1 text-sm font-black text-primary">{formatCurrency(item.precio)}</p>
                    <p className={`mt-1 text-xs font-semibold ${agotado ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {agotado ? 'Sin stock' : `Disponible: ${stockActivo}`}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          -
                        </button>
                        <span className="min-w-[28px] text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{inCart}</span>
                        <button
                          type="button"
                          onClick={() => addToCart(item.id)}
                          disabled={agotado}
                          className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="hidden xl:block xl:sticky xl:top-6 xl:h-fit">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-slate-500">
                  <ShoppingCart className="h-4 w-4" />
                  Tu carrito
                </h2>
                <p className="text-sm text-slate-500">Revisa tu pedido antes de enviarlo.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {totalUnidadesCarrito} productos
              </span>
            </div>

            {cartItems.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">Todavia no agregaste productos a tu carrito.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.nombre}</p>
                      <p className="text-xs text-slate-500">
                        {item.qty} x {formatCurrency(item.precio)}
                      </p>
                    </div>
                    <p className="text-sm font-black text-primary">{formatCurrency(item.precio * item.qty)}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
              <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Total</span>
              <span className="text-base font-black text-slate-900 dark:text-white">{formatCurrency(totalCarrito)}</span>
            </div>

            <button
              type="button"
              onClick={openCheckout}
              disabled={cartItems.length === 0}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              Finalizar pedido
            </button>
          </section>
        </aside>
      </div>

      <button
        type="button"
        onClick={() => setShowMobileCart(true)}
        className="fixed bottom-4 right-4 z-[80] inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-emerald-700 xl:hidden"
      >
        <ShoppingCart className="h-4 w-4" />
        <span>Carrito</span>
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{totalUnidadesCarrito}</span>
      </button>

      {showMobileCart && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm xl:hidden"
            onClick={() => setShowMobileCart(false)}
          >
            <div
              className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-slate-500">
                    <ShoppingCart className="h-4 w-4" />
                    Tu carrito
                  </h2>
                  <p className="text-sm text-slate-500">Revisa tu pedido antes de enviarlo.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMobileCart(false)}
                  className="rounded-full border border-slate-200 p-1.5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  aria-label="Cerrar carrito"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {cartItems.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">Todavia no agregaste productos a tu carrito.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {cartItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.nombre}</p>
                        <p className="text-xs text-slate-500">
                          {item.qty} x {formatCurrency(item.precio)}
                        </p>
                      </div>
                      <p className="text-sm font-black text-primary">{formatCurrency(item.precio * item.qty)}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Total</span>
                <span className="text-base font-black text-slate-900 dark:text-white">{formatCurrency(totalCarrito)}</span>
              </div>

              <button
                type="button"
                onClick={openCheckout}
                disabled={cartItems.length === 0}
                className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                Finalizar pedido
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {showBranchSelector && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => {
              if (selectedBranch) setShowBranchSelector(false);
            }}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Elegi tu sucursal</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {selectedBranch
                  ? 'Podes cambiarla cuando quieras.'
                  : 'Para empezar, selecciona la sucursal desde donde queres comprar.'}
              </p>

              <div className="mt-4 grid gap-2">
                {branchOptions.map((option) => (
                  <div
                    key={option.key}
                    className={`rounded-lg border px-4 py-3 transition ${
                      currentBranch === option.key
                        ? 'border-primary bg-primary/10'
                        : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => changeBranch(option.key)}
                      className="w-full text-left"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{option.nombre}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-300">{option.direccion}</p>
                    </button>
                    <div className="mt-2">
                      <a
                        href={branchMapUrl(option.direccion)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Ver en el mapa
                      </a>
                    </div>
                  </div>
                ))}
              </div>

              {selectedBranch && (
                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowBranchSelector(false)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {showConfirmModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => (confirming ? null : setShowConfirmModal(false))}
          >
            <div
              className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Finalizar pedido</h3>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Nombre del cliente
                  </label>
                  <input
                    type="text"
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    placeholder="Escribe tu nombre"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Modalidad
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalidadEntrega('takeaway');
                        setMedioPago(null);
                      }}
                      disabled={!clienteNombre.trim()}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        modalidadEntrega === 'takeaway'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      Retiro en sucursal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalidadEntrega('delivery');
                        setMedioPago(null);
                      }}
                      disabled={!clienteNombre.trim()}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        modalidadEntrega === 'delivery'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      Delivery
                    </button>
                  </div>
                </div>

                {modalidadEntrega && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                      Medio de pago
                    </label>
                    <div className={`grid gap-2 ${modalidadEntrega === 'takeaway' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setMedioPago('transferencia');
                      }}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        medioPago === 'transferencia'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        Transferencia
                      </button>
                      {modalidadEntrega === 'takeaway' && (
                        <button
                          type="button"
                          onClick={() => setMedioPago('efectivo')}
                          className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                            medioPago === 'efectivo'
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          Efectivo
                      </button>
                    )}
                  </div>
                  {medioPago === 'transferencia' && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Para confirmar tu compra, realiza una transferencia al alias <strong>"{TRANSFER_ALIAS}"</strong>.
                    </p>
                  )}
                </div>
                )}

                {modalidadEntrega === 'delivery' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                        Direccion
                      </label>
                      <input
                        type="text"
                        value={direccionEntrega}
                        onChange={(e) => setDireccionEntrega(e.target.value)}
                        placeholder="Calle, numero, referencia"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => setShowConfirmModal(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void confirmarCompra()}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                >
                  {confirming ? 'Procesando...' : 'Enviar pedido por WhatsApp'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}

