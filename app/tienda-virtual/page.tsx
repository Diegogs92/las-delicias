'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, Search, ShoppingCart, Store, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';

type TiendaTab = 'catalogo' | 'clientes';

type SalonProductRow = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  activo?: boolean | null;
  updated_at?: string | null;
  [key: string]: any;
};

type CatalogItem = {
  id: string;
  nombre: string;
  precio: number;
  categoria: string;
  imagenUrl: string | null;
};

const IMAGE_COLUMNS = ['imagen_url', 'image_url', 'foto_url'] as const;
const LOCAL_IMAGE_MAP_KEY = 'tienda_virtual_salon_image_map_v1';
const WHATSAPP_PEDIDOS = '543815151163';

export default function TiendaVirtualPage() {
  const { isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;

  const [tab, setTab] = useState<TiendaTab>('catalogo');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [imageColumn, setImageColumn] = useState<string | null>(null);
  const [localImageMap, setLocalImageMap] = useState<Record<string, string>>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<CatalogItem | null>(null);
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [categoria, setCategoria] = useState('');
  const [imagenFile, setImagenFile] = useState<File | null>(null);
  const [imagenPreview, setImagenPreview] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadLocalImageMap = useCallback(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_IMAGE_MAP_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, string>;
      return parsed ?? {};
    } catch {
      return {};
    }
  }, []);

  const persistLocalImageMap = useCallback((map: Record<string, string>) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_IMAGE_MAP_KEY, JSON.stringify(map));
  }, []);

  const detectImageColumn = useCallback(async () => {
    for (const col of IMAGE_COLUMNS) {
      const { error } = await supabase.from('reventa_productos_salon').select(`id, ${col}`).limit(1);
      if (!error) return col;
    }
    return null;
  }, []);

  const fetchCatalogo = useCallback(
    async (detectedColumn: string | null, localMap: Record<string, string>) => {
      try {
        setLoading(true);
        const baseSelect = 'id, nombre, precio, categoria, activo, updated_at';
        const select = detectedColumn ? `${baseSelect}, ${detectedColumn}` : baseSelect;
        const { data, error } = await supabase
          .from('reventa_productos_salon')
          .select(select)
          .eq('activo', true)
          .order('nombre', { ascending: true });

        if (error) throw error;

        const rows = (data || []) as SalonProductRow[];
        const mapped: CatalogItem[] = rows.map((row) => ({
          id: row.id,
          nombre: String(row.nombre || ''),
          precio: Number(row.precio || 0),
          categoria: String(row.categoria || 'Sin categoría'),
          imagenUrl: detectedColumn ? (row[detectedColumn] as string | null) ?? localMap[row.id] ?? null : localMap[row.id] ?? null,
        }));
        setCatalogo(mapped);
      } catch (error) {
        console.error('Error cargando catálogo de tienda virtual:', error);
        showToast('No se pudo cargar el catálogo.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const initialLocalMap = loadLocalImageMap();
    setLocalImageMap(initialLocalMap);
    void (async () => {
      const detected = await detectImageColumn();
      setImageColumn(detected);
      await fetchCatalogo(detected, initialLocalMap);
    })();
  }, [detectImageColumn, fetchCatalogo, loadLocalImageMap]);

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

  const totalCarrito = useMemo(
    () => cartItems.reduce((acc, item) => acc + item.precio * item.qty, 0),
    [cartItems]
  );

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  const openCreateModal = () => {
    setEditando(null);
    setNombre('');
    setPrecio('');
    setCategoria('');
    setImagenFile(null);
    setImagenPreview(null);
    setFormOpen(true);
  };

  const openEditModal = (item: CatalogItem) => {
    setEditando(item);
    setNombre(item.nombre);
    setPrecio(String(item.precio || ''));
    setCategoria(item.categoria || '');
    setImagenFile(null);
    setImagenPreview(item.imagenUrl);
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditando(null);
    setImagenFile(null);
  };

  const saveImageReference = async (productId: string, imageUrl: string) => {
    if (imageColumn) {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ [imageColumn]: imageUrl })
        .eq('id', productId);
      if (error) throw error;
      return;
    }

    const nextMap = { ...localImageMap, [productId]: imageUrl };
    setLocalImageMap(nextMap);
    persistLocalImageMap(nextMap);
  };

  const uploadImage = async (productId: string) => {
    if (!imagenFile) return;
    const ext = imagenFile.name.split('.').pop() || 'jpg';
    const filePath = `tienda-virtual/salon_${productId}_${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('empleados-fotos').upload(filePath, imagenFile, { upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('empleados-fotos').getPublicUrl(filePath);
    await saveImageReference(productId, data.publicUrl);
  };

  const submitProducto = async (e: FormEvent) => {
    e.preventDefault();
    const nombreClean = nombre.trim();
    const categoriaClean = categoria.trim() || 'General';
    const precioNum = Math.round(Number(precio));

    if (!nombreClean) {
      showToast('Ingresa un nombre válido.', 'error');
      return;
    }
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      showToast('Ingresa un precio válido.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editando) {
        const { error } = await supabaseAny
          .from('reventa_productos_salon')
          .update({
            nombre: nombreClean,
            precio: precioNum,
            categoria: categoriaClean,
          })
          .eq('id', editando.id);
        if (error) throw error;

        if (imagenFile) {
          await uploadImage(editando.id);
        }
        showToast('Producto actualizado.', 'success');
      } else {
        const payload: Record<string, any> = {
          nombre: nombreClean,
          precio: precioNum,
          categoria: categoriaClean,
          activo: true,
          permite_gr: false,
          permite_kg: false,
          permite_un: true,
          permite_paq: false,
        };
        const { data, error } = await supabaseAny
          .from('reventa_productos_salon')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        const newId = data?.id as string | undefined;

        if (newId && imagenFile) {
          await uploadImage(newId);
        }
        showToast('Producto creado.', 'success');
      }

      closeFormModal();
      await fetchCatalogo(imageColumn, loadLocalImageMap());
    } catch (error) {
      console.error('Error guardando producto en tienda virtual:', error);
      showToast('No se pudo guardar el producto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const eliminarProducto = async (item: CatalogItem) => {
    const ok = window.confirm(`¿Eliminar "${item.nombre}" del catálogo?`);
    if (!ok) return;

    setDeletingId(item.id);
    try {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ activo: false })
        .eq('id', item.id);
      if (error) throw error;
      showToast('Producto eliminado.', 'success');
      await fetchCatalogo(imageColumn, loadLocalImageMap());
    } catch (error) {
      console.error('Error eliminando producto de tienda virtual:', error);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const addToCart = (productId: string) => {
    setCarrito((prev) => ({ ...prev, [productId]: (prev[productId] || 0) + 1 }));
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

  const solicitarPorWhatsApp = () => {
    if (cartItems.length === 0) {
      showToast('El carrito está vacío.', 'info');
      return;
    }

    const lines = cartItems.map((item) => {
      const subtotal = item.precio * item.qty;
      return `- ${item.nombre} x${item.qty} (${formatCurrency(item.precio)} c/u) = ${formatCurrency(subtotal)}`;
    });
    const totalUnidades = cartItems.reduce((acc, item) => acc + item.qty, 0);
    const message = [
      'Hola! Quiero solicitar este pedido:',
      '',
      ...lines,
      '',
      `Total productos: ${totalUnidades}`,
      `Total estimado: ${formatCurrency(totalCarrito)}`,
    ].join('\n');

    const url = `https://wa.me/${WHATSAPP_PEDIDOS}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (!isDeveloper) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-slate-500">Acceso restringido.</p>
      </div>
    );
  }

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-6">
      <ToastContainer />

      <header className="module-hero flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Tienda virtual</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Catálogo de salón, gestión interna y armado de pedidos por WhatsApp.
          </p>
        </div>
      </header>

      <div className="inline-flex max-w-full rounded-xl border border-slate-200 bg-white/80 p-1 dark:border-slate-700 dark:bg-slate-900/70">
        <button
          type="button"
          onClick={() => setTab('catalogo')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'catalogo' ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Catálogo
        </button>
        <button
          type="button"
          onClick={() => setTab('clientes')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'clientes' ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Clientes
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o categoría..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          {tab === 'catalogo' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary-dark"
            >
              <Plus className="h-4 w-4" />
              Agregar producto
            </button>
          )}
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Cargando catálogo...</p>
        ) : filteredCatalogo.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No hay productos para mostrar.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCatalogo.map((item) => (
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

                {tab === 'catalogo' ? (
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminarProducto(item)}
                      disabled={deletingId === item.id}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-900/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingId === item.id ? 'Eliminando...' : 'Eliminar'}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        -
                      </button>
                      <span className="min-w-[28px] text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {carrito[item.id] || 0}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(item.id)}
                        className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(item.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-dark"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Agregar
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {tab === 'clientes' && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-slate-500">Carrito</h2>
              <p className="text-sm text-slate-500">Seleccioná productos y enviá el pedido por WhatsApp.</p>
            </div>
            <button
              type="button"
              onClick={solicitarPorWhatsApp}
              disabled={cartItems.length === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4" />
              Solicitar pedido por WhatsApp
            </button>
          </div>

          {cartItems.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Todavía no agregaste productos.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.nombre}</p>
                    <p className="text-xs text-slate-500">{item.qty} x {formatCurrency(item.precio)}</p>
                  </div>
                  <p className="text-sm font-black text-primary">{formatCurrency(item.precio * item.qty)}</p>
                </div>
              ))}
              <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Total</span>
                <span className="text-base font-black text-slate-900 dark:text-white">{formatCurrency(totalCarrito)}</span>
              </div>
            </div>
          )}
        </section>
      )}

      {formOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={closeFormModal}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {editando ? 'Editar producto' : 'Nuevo producto'}
                </h3>
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={submitProducto} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Nombre</label>
                  <input
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Precio</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={precio}
                      onChange={(e) => setPrecio(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Categoría</label>
                    <input
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Imagen
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setImagenFile(file);
                      if (!file) return;
                      setImagenPreview(URL.createObjectURL(file));
                    }}
                    className="w-full text-sm text-slate-500 file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary hover:file:bg-primary/20"
                  />
                  {imagenPreview && (
                    <div className="mt-2 h-28 w-40 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                      <img src={imagenPreview} alt="Vista previa" className="h-full w-full object-cover" />
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeFormModal}
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                  >
                    {saving ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
