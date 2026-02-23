'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Moon, Search, Store, Sun } from 'lucide-react';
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
  stock: number;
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
  canal: 'telegram';
  estado: 'pendiente_comprobante' | 'confirmada';
  items: VentaItem[];
};

const IMAGE_COLUMNS = ['imagen_url', 'image_url', 'foto_url'] as const;
const STOCK_COLUMNS = ['stock', 'cantidad_stock', 'cantidad_disponible'] as const;
const LOCAL_IMAGE_MAP_KEY = 'tienda_virtual_salon_image_map_v1';
const LOCAL_STOCK_MAP_KEY = 'tienda_virtual_salon_stock_map_v1';
const TELEGRAM_PHONE_FALLBACK = '+543815151163';
const TRANSFER_ALIAS = 'DIEGOGS92';
const TELEGRAM_BOT_USERNAME = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || '';

export default function TiendaVirtualClientesPage() {
  const { showToast, ToastContainer } = useToast();
  const { isDark, toggleTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [imageColumn, setImageColumn] = useState<string | null>(null);
  const [stockColumn, setStockColumn] = useState<string | null>(null);

  const [localImageMap, setLocalImageMap] = useState<Record<string, string>>({});
  const [localStockMap, setLocalStockMap] = useState<Record<string, number>>({});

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

  const fetchCatalogo = useCallback(
    async (
      detectedImageColumn: string | null,
      detectedStockColumn: string | null,
      imageMap: Record<string, string>,
      stockMap: Record<string, number>
    ) => {
      try {
        setLoading(true);
        const columns = ['id', 'nombre', 'precio', 'categoria', 'activo'];
        if (detectedImageColumn) columns.push(detectedImageColumn);
        if (detectedStockColumn) columns.push(detectedStockColumn);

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
          return {
            id: row.id,
            nombre: String(row.nombre || ''),
            precio: Number(row.precio || 0),
            categoria: String(row.categoria || 'Sin categoria'),
            imagenUrl: detectedImageColumn
              ? (row[detectedImageColumn] as string | null) ?? imageMap[row.id] ?? null
              : imageMap[row.id] ?? null,
            stock: Math.max(0, detectedStockColumn ? dbStock : fallbackStock),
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

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_STOCK_MAP_KEY || event.key === LOCAL_IMAGE_MAP_KEY) {
        const nextImageMap = loadLocalImageMap();
        const nextStockMap = loadLocalStockMap();
        setLocalImageMap(nextImageMap);
        setLocalStockMap(nextStockMap);
        void fetchCatalogo(imageColumn, stockColumn, nextImageMap, nextStockMap);
      }
    };

    window.addEventListener('storage', onStorage);

    void (async () => {
      const detectedImage = await detectColumn('reventa_productos_salon', IMAGE_COLUMNS);
      const detectedStock = await detectColumn('reventa_productos_salon', STOCK_COLUMNS);
      setImageColumn(detectedImage);
      setStockColumn(detectedStock);
      await fetchCatalogo(detectedImage, detectedStock, imageMap, stockMap);
    })();

    return () => window.removeEventListener('storage', onStorage);
  }, [detectColumn, fetchCatalogo, imageColumn, stockColumn, loadLocalImageMap, loadLocalStockMap]);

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

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  const addToCart = (productId: string) => {
    const product = catalogo.find((p) => p.id === productId);
    if (!product) return;

    const current = carrito[productId] || 0;
    if (current >= product.stock) {
      showToast('No hay mas stock disponible para ese producto.', 'info');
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
    const totalUnidades = items.reduce((acc, item) => acc + item.qty, 0);
    const registro: VentaRegistro = {
      id: `ped-${Date.now()}`,
      createdAt: new Date().toISOString(),
      total: items.reduce((acc, item) => acc + item.precio * item.qty, 0),
      totalUnidades,
      canal: 'telegram',
      estado: 'pendiente_comprobante',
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

  const openTelegram = (message: string, orderId: string) => {
    const encoded = encodeURIComponent(message);
    const botName = TELEGRAM_BOT_USERNAME.trim().replace('@', '');
    const fallbackShare = `https://t.me/share/url?url=&text=${encoded}`;

    if (botName) {
      const deepLink = `https://t.me/${botName}?start=${encodeURIComponent(orderId)}`;
      window.open(deepLink, '_blank', 'noopener,noreferrer');
      setTimeout(() => {
        window.open(fallbackShare, '_blank', 'noopener,noreferrer');
      }, 250);
      return;
    }

    const direct = `tg://resolve?phone=${TELEGRAM_PHONE_FALLBACK.replace(/\D/g, '')}&text=${encoded}`;
    window.location.href = direct;
    setTimeout(() => {
      window.open(fallbackShare, '_blank', 'noopener,noreferrer');
    }, 450);
  };

  const confirmarCompraTelegram = async () => {
    if (cartItems.length === 0) {
      showToast('El carrito esta vacio.', 'info');
      return;
    }

    for (const item of cartItems) {
      if (item.qty > item.stock) {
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

      const totalUnidades = cartItems.reduce((acc, item) => acc + item.qty, 0);
      const message = [
        'Hola! Quiero realizar este pedido:',
        '',
        `Codigo de pedido: ${pedido.id}`,
        '',
        ...lines,
        '',
        `Total productos: ${totalUnidades}`,
        `Total estimado: ${formatCurrency(totalCarrito)}`,
        '',
        `Alias de transferencia: ${TRANSFER_ALIAS}`,
        `Comprobante por Telegram: ${TELEGRAM_BOT_USERNAME ? `@${TELEGRAM_BOT_USERNAME.replace('@', '')}` : TELEGRAM_PHONE_FALLBACK}`,
        'Importante: enviar comprobante en PDF o imagen y aclarar el monto exacto transferido.',
      ].join('\n');

      setCarrito({});
      setShowConfirmModal(false);
      showToast('Pedido enviado. Queda pendiente hasta validar comprobante y monto en Telegram.', 'success');
      openTelegram(message, pedido.id);
    } catch (error) {
      console.error('Error enviando pedido de tienda virtual:', error);
      showToast('No se pudo enviar el pedido.', 'error');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-6 px-3 pb-8 pt-6 sm:px-6 lg:px-8">
      <ToastContainer />

      <header className="module-hero flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Tienda virtual</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Catalogo online y compra por Telegram.</p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {isDark ? 'Modo claro' : 'Modo oscuro'}
        </button>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o categoria..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Cargando catalogo...</p>
          ) : filteredCatalogo.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No hay productos para mostrar.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCatalogo.map((item) => {
                const inCart = carrito[item.id] || 0;
                const agotado = item.stock <= 0;
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="mb-2 aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      {item.imagenUrl ? (
                        <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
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
                      {agotado ? 'Sin stock' : `Disponible: ${item.stock}`}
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

        <aside className="xl:sticky xl:top-6 xl:h-fit">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-slate-500">Carrito</h2>
                <p className="text-sm text-slate-500">Se actualiza al agregar productos.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {totalUnidadesCarrito} items
              </span>
            </div>

            {cartItems.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">Todavia no agregaste productos.</p>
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
              onClick={() => setShowConfirmModal(true)}
              disabled={cartItems.length === 0}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4" />
              Confirmar compra
            </button>
          </section>
        </aside>
      </div>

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
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Enviar pedido</h3>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                Realiza una transferencia a este alias: <strong>"{TRANSFER_ALIAS}"</strong> y envia el comprobante en PDF o imagen por Telegram a <strong>{TELEGRAM_BOT_USERNAME ? `@${TELEGRAM_BOT_USERNAME.replace('@', '')}` : TELEGRAM_PHONE_FALLBACK}</strong>. La compra queda pendiente hasta validar que el comprobante fue recibido y que el monto coincide.
              </p>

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
                  onClick={() => void confirmarCompraTelegram()}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                >
                  {confirming ? 'Procesando...' : 'Enviar pedido por Telegram'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
