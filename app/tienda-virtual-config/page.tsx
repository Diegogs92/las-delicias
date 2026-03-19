'use client';

import { FormEvent, type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Eye, Pencil, Printer, Search, Store, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';

type TiendaTab = 'catalogo' | 'ventas';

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
  stockByBranch: Record<SucursalTienda, number>;
};

type ProductPhotoOption = {
  name: string;
  url: string;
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
  costoEnvio: number;
  totalUnidades: number;
  canal: 'telegram';
  estado: 'pendiente_comprobante' | 'confirmada' | 'rechazada';
  comprobanteRecibido: boolean;
  comprobanteMonto: number | null;
  comprobanteRecibidoAt: string | null;
  confirmadoAt: string | null;
  comprobanteArchivoTipo?: 'imagen' | 'pdf' | null;
  comprobanteArchivoId?: string | null;
  comprobanteArchivoUrl?: string | null;
  clienteNombre?: string;
  modalidadEntrega?: 'takeaway' | 'delivery';
  medioPago?: 'transferencia' | 'efectivo';
  sucursal?: SucursalTienda;
  direccionEntrega?: string | null;
  ubicacionPin?: string | null;
  items: VentaItem[];
};

type SucursalTienda = 'fanzolato' | 'don_bosco';

type Presentacion = {
  id: string;
  producto_id: string;
  nombre: string;
  cantidad: number | null;
  unidad_medida: string | null;
  precio: number;
  activo: boolean;
  orden: number;
};

const IMAGE_COLUMNS = ['imagen_url', 'image_url', 'foto_url'] as const;
const STOCK_COLUMNS = ['stock', 'cantidad_stock', 'cantidad_disponible'] as const;
const SUCURSAL_STOCK_COLUMNS = {
  fanzolato: 'stock_fanzolato',
  don_bosco: 'stock_don_bosco',
} as const;
const SUCURSAL_LABELS: Record<SucursalTienda, string> = {
  fanzolato: 'Yerba Buena',
  don_bosco: 'Don Bosco',
};
const LOCAL_IMAGE_MAP_KEY = 'tienda_virtual_salon_image_map_v1';
const LOCAL_STOCK_MAP_KEY = 'tienda_virtual_salon_stock_map_v1';

export default function TiendaVirtualConfigPage() {
  const { isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;

  const [tab, setTab] = useState<TiendaTab>('catalogo');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);

  const [imageColumn, setImageColumn] = useState<string | null>(null);
  const [stockColumn, setStockColumn] = useState<string | null>(null);
  const [stockFanzolatoColumn, setStockFanzolatoColumn] = useState<string | null>(null);
  const [stockDonBoscoColumn, setStockDonBoscoColumn] = useState<string | null>(null);

  const [localImageMap, setLocalImageMap] = useState<Record<string, string>>({});
  const [localStockMap, setLocalStockMap] = useState<Record<string, number>>({});

  const [ventas, setVentas] = useState<VentaRegistro[]>([]);
  const [selectedVenta, setSelectedVenta] = useState<VentaRegistro | null>(null);
  const [ventaToDelete, setVentaToDelete] = useState<VentaRegistro | null>(null);
  const [confirmingVenta, setConfirmingVenta] = useState(false);
  const [deletingVentaId, setDeletingVentaId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<CatalogItem | null>(null);
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [categoria, setCategoria] = useState('');
  const [photoOptions, setPhotoOptions] = useState<ProductPhotoOption[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState('');
  const [imagenPreview, setImagenPreview] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [deliveryCostInput, setDeliveryCostInput] = useState('0');
  const [savingDeliveryCost, setSavingDeliveryCost] = useState(false);

  // Presentaciones
  const [presentacionesModalProduct, setPresentacionesModalProduct] = useState<CatalogItem | null>(null);
  const [presentaciones, setPresentaciones] = useState<Presentacion[]>([]);
  const [loadingPresentaciones, setLoadingPresentaciones] = useState(false);
  const [savingPresentacion, setSavingPresentacion] = useState(false);
  const [editingPresentacion, setEditingPresentacion] = useState<Presentacion | null>(null);
  const [pNombre, setPNombre] = useState('');
  const [pCantidad, setPCantidad] = useState('');
  const [pUnidad, setPUnidad] = useState('');
  const [pPrecio, setPPrecio] = useState('');

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  const formatThousands = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) return '';
    return Number(digits).toLocaleString('es-AR');
  };

  const loadDeliveryCost = useCallback(async () => {
    try {
      const response = await fetch('/api/tienda-virtual/settings', { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) return;
      const cost = Math.max(0, Math.round(Number(json?.settings?.deliveryCost || 0)));
      setDeliveryCostInput(String(cost));
    } catch (error) {
      console.error('Error cargando costo de envio:', error);
    }
  }, []);

  const loadProductPhotos = useCallback(async () => {
    setLoadingPhotos(true);
    try {
      const response = await fetch('/api/tienda-virtual/fotos', { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo cargar el listado de fotos.'));
      }
      const fotos = Array.isArray(json?.photos) ? (json.photos as ProductPhotoOption[]) : [];
      setPhotoOptions(fotos);
    } catch (error) {
      console.error('Error cargando fotos para tienda virtual:', error);
      setPhotoOptions([]);
    } finally {
      setLoadingPhotos(false);
    }
  }, []);

  const saveDeliveryCost = async () => {
    const cost = Math.max(0, Math.round(Number(deliveryCostInput.replace(/\D/g, '') || 0)));
    setSavingDeliveryCost(true);
    try {
      const response = await fetch('/api/tienda-virtual/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deliveryCost: cost }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo guardar el costo de envio.'));
      }
      setDeliveryCostInput(String(cost));
      showToast('Costo de envio actualizado.', 'success');
    } catch (error) {
      console.error('Error guardando costo de envio:', error);
      showToast('No se pudo guardar el costo de envio.', 'error');
    } finally {
      setSavingDeliveryCost(false);
    }
  };

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const printVentaTicket = (venta: VentaRegistro) => {
    if (typeof window === 'undefined') return;

    const detalleItems = venta.items
      .map((item) => {
        return `<tr><td>${escapeHtml(item.nombre)}</td><td class="qty">x${item.cantidad}</td><td class="amt">${escapeHtml(
          formatCurrency(item.subtotal)
        )}</td></tr>`;
      })
      .join('');

    const fecha = new Date(venta.createdAt).toLocaleString('es-AR');
    const sucursalLabel = venta.sucursal ? SUCURSAL_LABELS[venta.sucursal] : '-';
    const modalidadTexto =
      venta.modalidadEntrega === 'delivery' ? 'Delivery' : `Retiro en ${sucursalLabel}`;
    const medioPagoTexto = venta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia';
    const costoEnvio = venta.modalidadEntrega === 'delivery' ? Math.max(0, Number(venta.costoEnvio || 0)) : 0;
    const totalFinal = Number(venta.total || 0) + costoEnvio;
    const deliveryExtra =
      venta.modalidadEntrega === 'delivery'
        ? `<p><strong>Direccion:</strong> ${escapeHtml(venta.direccionEntrega || '-')}</p><p><strong>Pin:</strong> ${escapeHtml(
            venta.ubicacionPin || '-'
          )}</p>`
        : '';

    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>Ticket ${escapeHtml(
      venta.id
    )}</title><style>@page{size:58mm auto;margin:3mm}body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111827;margin:0}.center{text-align:center}.muted{color:#6b7280}.sep{border-top:1px dashed #9ca3af;margin:8px 0}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.qty{text-align:center;width:34px}.amt{text-align:right;white-space:nowrap;width:72px}.total{font-weight:700;font-size:13px}</style></head><body><div class="center"><div><strong>LAS DELICIAS</strong></div><div class="muted">Ticket de venta confirmada</div></div><div class="sep"></div><p><strong>Pedido:</strong> ${escapeHtml(
      venta.id
    )}</p><p><strong>Fecha:</strong> ${escapeHtml(fecha)}</p><p><strong>Cliente:</strong> ${escapeHtml(
      venta.clienteNombre || '-'
    )}</p><p><strong>Modalidad:</strong> ${escapeHtml(modalidadTexto)}</p><p><strong>Medio de pago:</strong> ${escapeHtml(medioPagoTexto)}</p>${deliveryExtra}<div class="sep"></div><table>${detalleItems}</table><div class="sep"></div><p><strong>Total productos:</strong> ${
      venta.totalUnidades
    }</p>${costoEnvio > 0 ? `<p><strong>Costo envio:</strong> ${escapeHtml(formatCurrency(costoEnvio))}</p>` : ''}<p class="total"><strong>Total:</strong> ${escapeHtml(
      formatCurrency(totalFinal)
    )}</p><div class="sep"></div><p class="center">Venta confirmada</p></body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(cleanup, 700);
        }
      }, 120);
    };

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
  };

  const normalizeVenta = (venta: any): VentaRegistro => {
    const items = Array.isArray(venta?.items)
      ? venta.items.map((item: any) => ({
          id: String(item?.id || ''),
          nombre: String(item?.nombre || ''),
          precio: Number(item?.precio || 0),
          cantidad: Number(item?.cantidad || 0),
          subtotal: Number(item?.subtotal || 0),
        }))
      : [];

    const total = Number(venta?.total || 0);
    const totalUnidades =
      Number(venta?.totalUnidades) ||
      items.reduce((acc, item) => acc + Number(item.cantidad || 0), 0);

    const estadoRaw = String(venta?.estado || '').toLowerCase();
    const estado: VentaRegistro['estado'] =
      estadoRaw === 'pendiente_comprobante' || estadoRaw === 'confirmada' || estadoRaw === 'rechazada'
        ? (estadoRaw as VentaRegistro['estado'])
        : 'confirmada';
    const modalidadEntrega: VentaRegistro['modalidadEntrega'] =
      venta?.modalidadEntrega === 'delivery' ? 'delivery' : 'takeaway';
    const medioPago: VentaRegistro['medioPago'] =
      modalidadEntrega === 'delivery'
        ? 'transferencia'
        : venta?.medioPago === 'efectivo'
          ? 'efectivo'
          : 'transferencia';

    return {
      id: String(venta?.id || `vta-${Date.now()}`),
      createdAt: String(venta?.createdAt || new Date().toISOString()),
      total,
      costoEnvio: Math.max(0, Number(venta?.costoEnvio || 0)),
      totalUnidades,
      canal: 'telegram',
      clienteNombre: venta?.clienteNombre ? String(venta.clienteNombre) : '',
      modalidadEntrega,
      medioPago,
      sucursal: venta?.sucursal === 'don_bosco' ? 'don_bosco' : 'fanzolato',
      direccionEntrega: venta?.direccionEntrega ? String(venta.direccionEntrega) : null,
      ubicacionPin: venta?.ubicacionPin ? String(venta.ubicacionPin) : null,
      estado,
      comprobanteRecibido: Boolean(venta?.comprobanteRecibido ?? estado === 'confirmada'),
      comprobanteMonto: venta?.comprobanteMonto == null ? null : Number(venta.comprobanteMonto),
      comprobanteRecibidoAt: venta?.comprobanteRecibidoAt ? String(venta.comprobanteRecibidoAt) : null,
      confirmadoAt: venta?.confirmadoAt ? String(venta.confirmadoAt) : estado === 'confirmada' ? String(venta?.createdAt || new Date().toISOString()) : null,
      comprobanteArchivoUrl: venta?.comprobanteArchivoUrl ? String(venta.comprobanteArchivoUrl) : null,
      items,
    };
  };

  const loadVentas = useCallback(async () => {
    try {
      const response = await fetch('/api/tienda-virtual/orders', { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudieron cargar las ventas.'));
      }
      const normalized = Array.isArray(json?.orders) ? json.orders.map(normalizeVenta) : [];
      setVentas(normalized);
    } catch (error) {
      console.error('Error cargando ventas de tienda virtual:', error);
      setVentas([]);
    }
  }, []);

  const clearVentas = async () => {
    const ok = window.confirm('Eliminar todo el historial de ventas?');
    if (!ok) return;
    try {
      const response = await fetch('/api/tienda-virtual/orders', { method: 'DELETE' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo limpiar el historial.'));
      }
      setVentas([]);
      showToast('Historial eliminado.', 'success');
    } catch (error) {
      console.error('Error limpiando historial de ventas:', error);
      showToast('No se pudo limpiar el historial.', 'error');
    }
  };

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

  const loadLocalStockMap = useCallback(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_STOCK_MAP_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, number>;
      return parsed ?? {};
    } catch {
      return {};
    }
  }, []);

  const persistLocalImageMap = useCallback((map: Record<string, string>) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_IMAGE_MAP_KEY, JSON.stringify(map));
  }, []);

  const persistLocalStockMap = useCallback((map: Record<string, number>) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_STOCK_MAP_KEY, JSON.stringify(map));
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
      detectedStockFanzolatoColumn: string | null,
      detectedStockDonBoscoColumn: string | null,
      imageMap: Record<string, string>,
      stockMap: Record<string, number>
    ) => {
      try {
        setLoading(true);
        const columns = ['id', 'nombre', 'precio', 'categoria', 'activo', 'updated_at'];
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
        console.error('Error cargando catalogo de tienda virtual:', error);
        showToast('No se pudo cargar el catalogo.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const syncLocalImageMapToDb = useCallback(
    async (detectedImageColumn: string | null, imageMap: Record<string, string>) => {
      if (!detectedImageColumn) return;
      const entries = Object.entries(imageMap).filter(([, url]) => Boolean(url));
      if (entries.length === 0) return;

      await Promise.all(
        entries.map(async ([productId, imageUrl]) => {
          const { error } = await supabaseAny
            .from('reventa_productos_salon')
            .update({ [detectedImageColumn]: imageUrl })
            .eq('id', productId);
          if (error) throw error;
        })
      );
    },
    [supabaseAny]
  );

  useEffect(() => {
    const initialImageMap = loadLocalImageMap();
    const initialStockMap = loadLocalStockMap();
    setLocalImageMap(initialImageMap);
    setLocalStockMap(initialStockMap);
    void loadVentas();
    void loadDeliveryCost();
    void loadProductPhotos();

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_IMAGE_MAP_KEY || event.key === LOCAL_STOCK_MAP_KEY) {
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
      const detectedStockFanzolato = await detectColumn('reventa_productos_salon', [SUCURSAL_STOCK_COLUMNS.fanzolato]);
      const detectedStockDonBosco = await detectColumn('reventa_productos_salon', [SUCURSAL_STOCK_COLUMNS.don_bosco]);
      setImageColumn(detectedImage);
      setStockColumn(detectedStock);
      setStockFanzolatoColumn(detectedStockFanzolato);
      setStockDonBoscoColumn(detectedStockDonBosco);
      if (detectedImage) {
        try {
          await syncLocalImageMapToDb(detectedImage, initialImageMap);
        } catch (error) {
          console.error('No se pudo sincronizar imagenes locales a DB:', error);
        }
      }
      await fetchCatalogo(
        detectedImage,
        detectedStock,
        detectedStockFanzolato,
        detectedStockDonBosco,
        initialImageMap,
        initialStockMap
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
    loadVentas,
    loadDeliveryCost,
    loadProductPhotos,
    syncLocalImageMapToDb,
  ]);

  useEffect(() => {
    if (tab !== 'ventas') return;
    const timer = window.setInterval(() => {
      void loadVentas();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [tab, loadVentas]);

  useEffect(() => {
    if (!selectedVenta) return;
    const next = ventas.find((venta) => venta.id === selectedVenta.id);
    if (next) setSelectedVenta(next);
  }, [ventas, selectedVenta]);

  const filteredCatalogo = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogo;
    return catalogo.filter((p) => p.nombre.toLowerCase().includes(q) || p.categoria.toLowerCase().includes(q));
  }, [catalogo, query]);

  const updateStockValue = async (item: CatalogItem, sucursal: SucursalTienda, nextStock: number) => {
    const safeStock = Math.max(0, Math.round(nextStock));
    const branchColumn = sucursal === 'fanzolato' ? stockFanzolatoColumn : stockDonBoscoColumn;

    if (branchColumn) {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ [branchColumn]: safeStock })
        .eq('id', item.id);
      if (error) throw error;
      return;
    }

    if (stockColumn) {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ [stockColumn]: safeStock })
        .eq('id', item.id);
      if (error) throw error;
      return;
    }

    const nextMap = { ...localStockMap, [item.id]: safeStock };
    setLocalStockMap(nextMap);
    persistLocalStockMap(nextMap);
  };

  const adjustStock = async (item: CatalogItem, sucursal: SucursalTienda, delta: number) => {
    const current = item.stockByBranch[sucursal] ?? 0;
    const next = Math.max(0, current + delta);
    const draftKey = `${item.id}:${sucursal}`;
    try {
      await updateStockValue(item, sucursal, next);
      setCatalogo((prev) =>
        prev.map((p) =>
          p.id === item.id ? { ...p, stockByBranch: { ...p.stockByBranch, [sucursal]: next } } : p
        )
      );
      setStockDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const { [draftKey]: _ignored, ...rest } = prev;
        return rest;
      });
    } catch (error) {
      console.error('Error actualizando stock:', error);
      showToast('No se pudo actualizar el stock.', 'error');
    }
  };

  const commitTypedStock = async (item: CatalogItem, sucursal: SucursalTienda) => {
    const draftKey = `${item.id}:${sucursal}`;
    const raw = stockDrafts[draftKey];
    if (raw == null) return;
    const digits = raw.replace(/\D/g, '');
    const next = digits ? Number(digits) : 0;
    try {
      await updateStockValue(item, sucursal, next);
      setCatalogo((prev) =>
        prev.map((p) =>
          p.id === item.id ? { ...p, stockByBranch: { ...p.stockByBranch, [sucursal]: next } } : p
        )
      );
    } catch (error) {
      console.error('Error actualizando stock tipeado:', error);
      showToast('No se pudo actualizar el stock.', 'error');
    } finally {
      setStockDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const { [draftKey]: _ignored, ...rest } = prev;
        return rest;
      });
    }
  };

  const handleStockInputKeyDown = (
    event: ReactKeyboardEvent<HTMLInputElement>,
    item: CatalogItem,
    sucursal: SucursalTienda
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void commitTypedStock(item, sucursal);
    }
  };

  const openVentaDetail = (venta: VentaRegistro) => {
    setSelectedVenta(venta);
    setProofFile(null);
  };

  const registrarComprobante = async () => {
    if (!selectedVenta) return;
    if (!proofFile) {
      showToast('Adjunta una imagen o PDF del comprobante.', 'error');
      return;
    }

    const amount = Math.round(Number(selectedVenta.total || 0) + Number(selectedVenta.costoEnvio || 0));
    if (!Number.isFinite(amount) || amount < 0) {
      showToast('No se pudo calcular el monto del comprobante.', 'error');
      return;
    }

    setUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('file', proofFile);
      formData.append('orderId', selectedVenta.id);

      const uploadResponse = await fetch('/api/tienda-virtual/orders/proof/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadJson = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok || !uploadJson?.ok) {
        throw new Error(String(uploadJson?.error || 'No se pudo subir el comprobante.'));
      }

      const response = await fetch('/api/tienda-virtual/orders/proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedVenta.id,
          monto: amount,
          fileUrl: String(uploadJson.fileUrl || ''),
          fileType: uploadJson.fileType === 'pdf' ? 'pdf' : 'imagen',
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo registrar el comprobante.'));
      }

      const updated = normalizeVenta(json.order);
      setVentas((prev) => prev.map((venta) => (venta.id === updated.id ? updated : venta)));
      setSelectedVenta(updated);
      showToast('Comprobante cargado correctamente.', 'success');
    } catch (err) {
      console.error('Error registrando comprobante:', err);
      showToast('No se pudo registrar el comprobante.', 'error');
    } finally {
      setUploadingProof(false);
    }
  };

  const confirmarVentaPendiente = async () => {
    if (!selectedVenta) return;
    if (selectedVenta.estado !== 'pendiente_comprobante') {
      showToast('Esta venta ya no esta pendiente.', 'info');
      return;
    }
    setConfirmingVenta(true);
    try {
      const response = await fetch('/api/tienda-virtual/orders/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: selectedVenta.id }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo confirmar la venta.'));
      }

      const updated = normalizeVenta(json.order);
      setVentas((prev) => prev.map((venta) => (venta.id === updated.id ? updated : venta)));
      setSelectedVenta(updated);
      printVentaTicket(updated);
      showToast('Venta confirmada. Stock descontado correctamente.', 'success');
      await fetchCatalogo(
        imageColumn,
        stockColumn,
        stockFanzolatoColumn,
        stockDonBoscoColumn,
        loadLocalImageMap(),
        loadLocalStockMap()
      );
    } catch (error) {
      console.error('Error confirmando venta pendiente:', error);
      showToast('No se pudo confirmar la venta.', 'error');
    } finally {
      setConfirmingVenta(false);
    }
  };

  const eliminarVentaConfirmada = async () => {
    if (!ventaToDelete) return;
    const venta = ventaToDelete;
    setDeletingVentaId(venta.id);
    try {
      const response = await fetch(`/api/tienda-virtual/orders/${encodeURIComponent(venta.id)}`, {
        method: 'DELETE',
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo eliminar la venta.'));
      }

      setVentas((prev) => prev.filter((item) => item.id !== venta.id));
      if (selectedVenta?.id === venta.id) {
        setSelectedVenta(null);
      }
      showToast('Venta eliminada.', 'success');
    } catch (error) {
      console.error('Error eliminando venta:', error);
      showToast('No se pudo eliminar la venta.', 'error');
    } finally {
      setDeletingVentaId(null);
      setVentaToDelete(null);
    }
  };

  const openEditModal = (item: CatalogItem) => {
    setEditando(item);
    setNombre(item.nombre);
    setPrecio(String(item.precio || ''));
    setCategoria(item.categoria || '');
    setSelectedPhotoUrl(item.imagenUrl || '');
    setImagenPreview(item.imagenUrl);
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditando(null);
    setSelectedPhotoUrl('');
    setImagenPreview(null);
  };

  const saveImageReference = async (productId: string, imageUrl: string | null) => {
    if (imageColumn) {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ [imageColumn]: imageUrl })
        .eq('id', productId);
      if (error) throw error;
      return;
    }

    throw new Error('Falta columna de imagen en base de datos (foto_url).');
  };

  const submitProducto = async (e: FormEvent) => {
    e.preventDefault();
    const nombreClean = nombre.trim();
    const categoriaClean = categoria.trim() || 'General';
    const precioNum = Math.round(Number(precio));

    if (!nombreClean) {
      showToast('Ingresa un nombre valido.', 'error');
      return;
    }
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      showToast('Ingresa un precio valido.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editando) {
        const { error } = await supabaseAny
          .from('reventa_productos_salon')
          .update({ nombre: nombreClean, precio: precioNum, categoria: categoriaClean })
          .eq('id', editando.id);
        if (error) throw error;
        await saveImageReference(editando.id, selectedPhotoUrl || null);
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
          stock_fanzolato: 0,
          stock_don_bosco: 0,
        };
        if (stockColumn) payload[stockColumn] = 0;

        const { data, error } = await supabaseAny
          .from('reventa_productos_salon')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;

        const newId = data?.id as string | undefined;
        if (newId && !stockColumn && !stockFanzolatoColumn && !stockDonBoscoColumn) {
          const nextMap = { ...localStockMap, [newId]: 0 };
          setLocalStockMap(nextMap);
          persistLocalStockMap(nextMap);
        }
        if (newId) await saveImageReference(newId, selectedPhotoUrl || null);
        showToast('Producto creado.', 'success');
      }

      closeFormModal();
      await fetchCatalogo(
        imageColumn,
        stockColumn,
        stockFanzolatoColumn,
        stockDonBoscoColumn,
        loadLocalImageMap(),
        loadLocalStockMap()
      );
    } catch (error) {
      console.error('Error guardando producto:', error);
      showToast('No se pudo guardar el producto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const eliminarProducto = async (item: CatalogItem) => {
    const ok = window.confirm(`Eliminar "${item.nombre}" del catalogo?`);
    if (!ok) return;

    setDeletingId(item.id);
    try {
      const { error } = await supabaseAny
        .from('reventa_productos_salon')
        .update({ activo: false })
        .eq('id', item.id);
      if (error) throw error;

      if (!stockColumn && !stockFanzolatoColumn && !stockDonBoscoColumn) {
        const nextMap = { ...localStockMap };
        delete nextMap[item.id];
        setLocalStockMap(nextMap);
        persistLocalStockMap(nextMap);
      }

      showToast('Producto eliminado.', 'success');
      await fetchCatalogo(
        imageColumn,
        stockColumn,
        stockFanzolatoColumn,
        stockDonBoscoColumn,
        loadLocalImageMap(),
        loadLocalStockMap()
      );
    } catch (error) {
      console.error('Error eliminando producto:', error);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const openPresentacionesModal = async (item: CatalogItem) => {
    setPresentacionesModalProduct(item);
    setLoadingPresentaciones(true);
    setPresentaciones([]);
    resetPresentacionForm();
    try {
      const { data, error } = await supabaseAny
        .from('tienda_virtual_presentaciones')
        .select('*')
        .eq('producto_id', item.id)
        .eq('activo', true)
        .order('orden', { ascending: true });
      if (error) throw error;
      setPresentaciones((data as Presentacion[]) || []);
    } catch (err) {
      console.error('Error cargando presentaciones:', err);
      showToast('No se pudieron cargar las presentaciones.', 'error');
    } finally {
      setLoadingPresentaciones(false);
    }
  };

  const resetPresentacionForm = () => {
    setEditingPresentacion(null);
    setPNombre('');
    setPCantidad('');
    setPUnidad('');
    setPPrecio('');
  };

  const startEditPresentacion = (p: Presentacion) => {
    setEditingPresentacion(p);
    setPNombre(p.nombre);
    setPCantidad(p.cantidad != null ? String(p.cantidad) : '');
    setPUnidad(p.unidad_medida || '');
    setPPrecio(String(p.precio));
  };

  const submitPresentacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presentacionesModalProduct) return;
    const nombreClean = pNombre.trim();
    const precioNum = Math.round(Number(pPrecio));
    if (!nombreClean) { showToast('Ingresá un nombre.', 'error'); return; }
    if (!Number.isFinite(precioNum) || precioNum < 0) { showToast('Ingresá un precio válido.', 'error'); return; }
    const cantidadNum = pCantidad.trim() ? Number(pCantidad) : null;
    const unidadClean = pUnidad.trim() || null;
    setSavingPresentacion(true);
    try {
      if (editingPresentacion) {
        const { error } = await supabaseAny
          .from('tienda_virtual_presentaciones')
          .update({ nombre: nombreClean, cantidad: cantidadNum, unidad_medida: unidadClean, precio: precioNum })
          .eq('id', editingPresentacion.id);
        if (error) throw error;
        setPresentaciones((prev) => prev.map((p) => p.id === editingPresentacion.id ? { ...p, nombre: nombreClean, cantidad: cantidadNum, unidad_medida: unidadClean, precio: precioNum } : p));
        showToast('Presentación actualizada.', 'success');
      } else {
        const nextOrden = presentaciones.length;
        const { data, error } = await supabaseAny
          .from('tienda_virtual_presentaciones')
          .insert({ producto_id: presentacionesModalProduct.id, nombre: nombreClean, cantidad: cantidadNum, unidad_medida: unidadClean, precio: precioNum, orden: nextOrden })
          .select('*')
          .single();
        if (error) throw error;
        setPresentaciones((prev) => [...prev, data as Presentacion]);
        showToast('Presentación agregada.', 'success');
      }
      resetPresentacionForm();
    } catch (err) {
      console.error('Error guardando presentación:', err);
      showToast('No se pudo guardar la presentación.', 'error');
    } finally {
      setSavingPresentacion(false);
    }
  };

  const eliminarPresentacion = async (p: Presentacion) => {
    try {
      const { error } = await supabaseAny
        .from('tienda_virtual_presentaciones')
        .update({ activo: false })
        .eq('id', p.id);
      if (error) throw error;
      setPresentaciones((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      console.error('Error eliminando presentación:', err);
      showToast('No se pudo eliminar.', 'error');
    }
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
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-primary dark:text-dark-accent" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Tienda virtual</h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Catalogo de salon, gestion de stock y ventas.</p>
        </div>
        <Link
          href="/tienda-virtual"
          target="_blank"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Abrir link de clientes
        </Link>
      </header>

      <div className="inline-flex max-w-full rounded-xl border border-slate-200 bg-white/80 p-1 dark:border-slate-700 dark:bg-slate-900/70">
        <button
          type="button"
          onClick={() => setTab('catalogo')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'catalogo'
              ? 'bg-primary text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Catalogo
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('ventas');
            void loadVentas();
          }}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'ventas'
              ? 'bg-primary text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Ventas
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o categoria..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          {tab === 'ventas' && (
            <button
              type="button"
              onClick={clearVentas}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
            >
              Limpiar historial
            </button>
          )}
        </div>

        {tab === 'catalogo' && (
          <>
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Costo de envio (delivery)</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:max-w-[220px]">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatThousands(deliveryCostInput)}
                    onChange={(e) => setDeliveryCostInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-7 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    aria-label="Costo de envio para delivery"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveDeliveryCost()}
                  disabled={savingDeliveryCost}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                >
                  {savingDeliveryCost ? 'Guardando...' : 'Guardar costo'}
                </button>
              </div>
            </div>

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">Cargando catalogo...</p>
            ) : filteredCatalogo.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No hay productos para mostrar.</p>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredCatalogo.map((item) => (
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

                    <div className="mt-2 space-y-1.5 rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                      {(['fanzolato', 'don_bosco'] as SucursalTienda[]).map((sucursal) => (
                        <div key={sucursal} className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            {SUCURSAL_LABELS[sucursal]}
                          </span>
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={stockDrafts[`${item.id}:${sucursal}`] ?? String(item.stockByBranch[sucursal] ?? 0)}
                              onChange={(e) => {
                                const draftKey = `${item.id}:${sucursal}`;
                                const digits = e.target.value.replace(/\D/g, '');
                                setStockDrafts((prev) => ({ ...prev, [draftKey]: digits }));
                              }}
                              onBlur={() => void commitTypedStock(item, sucursal)}
                              onKeyDown={(event) => handleStockInputKeyDown(event, item, sucursal)}
                              className="h-7 w-14 rounded border border-slate-200 bg-white px-1 text-center text-sm font-bold text-slate-900 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                              aria-label={`Stock ${SUCURSAL_LABELS[sucursal]} de ${item.nombre}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void openPresentacionesModal(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-900/20"
                      >
                        Presentaciones
                      </button>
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
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'ventas' && (
          <>
            {ventas.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No hay ventas registradas aun.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {ventas.map((venta) => (
                  <div
                    key={venta.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <button
                      type="button"
                      onClick={() => openVentaDetail(venta)}
                      className="flex min-w-0 flex-1 items-center justify-between rounded-md px-2 py-1 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">Venta {venta.id}</p>
                        <p className="text-xs text-slate-500">
                          {new Date(venta.createdAt).toLocaleString('es-AR')} | {venta.totalUnidades} productos |{' '}
                          {venta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                        </p>
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${
                            venta.estado === 'confirmada'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : venta.estado === 'pendiente_comprobante'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          }`}
                        >
                          {venta.estado === 'confirmada'
                            ? 'Confirmada'
                            : venta.estado === 'pendiente_comprobante'
                            ? venta.medioPago === 'efectivo'
                              ? 'Pendiente confirm.'
                              : 'Pendiente'
                            : 'Rechazada'}
                        </span>
                        <p className="text-sm font-black text-primary">
                          {formatCurrency(Number(venta.total || 0) + Number(venta.costoEnvio || 0))}
                        </p>
                        <Eye className="h-4 w-4 text-slate-500" />
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVentaToDelete(venta)}
                      disabled={deletingVentaId === venta.id}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-900/20"
                    >
                      {deletingVentaId === venta.id ? '...' : 'Eliminar'}
                    </button>
                    {venta.estado === 'confirmada' && (
                      <button
                        type="button"
                        onClick={() => printVentaTicket(venta)}
                        className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Imprimir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {selectedVenta && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setSelectedVenta(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Detalle de venta</h3>
                <button
                  type="button"
                  onClick={() => setSelectedVenta(null)}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
                <div>
                  <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">ID: {selectedVenta.id}</p>
                    <p className="text-slate-500">Fecha: {new Date(selectedVenta.createdAt).toLocaleString('es-AR')}</p>
                    <p className="text-slate-500">Estado: {selectedVenta.estado === 'pendiente_comprobante' ? (selectedVenta.medioPago === 'efectivo' ? 'Pendiente de confirmacion manual' : 'Pendiente de comprobante') : selectedVenta.estado === 'confirmada' ? 'Confirmada' : 'Rechazada'}</p>
                    <p className="text-slate-500">Cliente: {selectedVenta.clienteNombre || '-'}</p>
                    <p className="text-slate-500">Sucursal: {SUCURSAL_LABELS[selectedVenta.sucursal || 'fanzolato']}</p>
                    <p className="text-slate-500">
                      Modalidad:{' '}
                      {selectedVenta.modalidadEntrega === 'delivery' ? 'Delivery' : 'Retiro por local'}
                    </p>
                    <p className="text-slate-500">
                      Medio de pago: {selectedVenta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                    </p>
                    {selectedVenta.modalidadEntrega === 'delivery' && (
                      <>
                        <p className="text-slate-500">Direccion: {selectedVenta.direccionEntrega || '-'}</p>
                        <p className="text-slate-500">Pin mapa: {selectedVenta.ubicacionPin || '-'}</p>
                      </>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {selectedVenta.items.map((item, index) => (
                      <div
                        key={`${item.id}-${index}`}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-700"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.nombre}</p>
                          <p className="text-[11px] text-slate-500">{item.cantidad} x {formatCurrency(item.precio)}</p>
                        </div>
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{formatCurrency(item.subtotal)}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Total productos</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{selectedVenta.totalUnidades}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Total</span>
                      <span className="text-base font-black text-slate-900 dark:text-white">
                        {formatCurrency(Number(selectedVenta.total || 0) + Number(selectedVenta.costoEnvio || 0))}
                      </span>
                    </div>
                    {Number(selectedVenta.costoEnvio || 0) > 0 && (
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Incluye envio</span>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          {formatCurrency(Number(selectedVenta.costoEnvio || 0))}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  {selectedVenta.estado === 'pendiente_comprobante' && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-900/40 dark:bg-amber-900/20">
                      {selectedVenta.medioPago === 'efectivo' ? (
                        <>
                          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                            Confirmacion manual de venta en efectivo
                          </p>
                          <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                            Este pedido se paga en caja al retirar. No requiere comprobante.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                            Carga y validacion de comprobante
                          </p>
                          <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                            Adjunta comprobante en PDF o imagen. El monto se toma automaticamente del total de la venta.
                          </p>
                          <div className="mt-2 space-y-1.5">
                            <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Comprobante</label>
                            <input
                              type="file"
                              accept="image/*,.pdf,application/pdf"
                              onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                              className="w-full text-sm text-slate-500 file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary hover:file:bg-primary/20"
                            />
                            <button
                              type="button"
                              disabled={uploadingProof}
                              onClick={() => void registrarComprobante()}
                              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {uploadingProof ? 'Cargando...' : 'Guardar comprobante'}
                            </button>
                          </div>
                          <div className="mt-2 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs dark:border-amber-800/40 dark:bg-slate-900/40">
                            <p className="text-slate-700 dark:text-slate-200">
                              Comprobante recibido: <strong>{selectedVenta.comprobanteRecibido ? 'SI' : 'NO'}</strong>
                            </p>
                            <p className="text-slate-700 dark:text-slate-200">
                              Monto del comprobante:{' '}
                              <strong>{selectedVenta.comprobanteMonto != null ? formatCurrency(selectedVenta.comprobanteMonto) : '-'}</strong>
                            </p>
                            <p className="text-slate-700 dark:text-slate-200">
                              Archivo recibido: <strong>{selectedVenta.comprobanteArchivoTipo || '-'}</strong>
                            </p>
                            {selectedVenta.comprobanteArchivoUrl && (
                              <p className="text-slate-700 dark:text-slate-200">
                                Archivo:
                                {' '}
                                <a
                                  href={selectedVenta.comprobanteArchivoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-primary underline"
                                >
                                  Ver comprobante
                                </a>
                              </p>
                            )}
                          </div>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={
                          confirmingVenta ||
                          (selectedVenta.medioPago !== 'efectivo' && (
                            !selectedVenta.comprobanteRecibido ||
                            selectedVenta.comprobanteMonto == null ||
                            Math.round(selectedVenta.comprobanteMonto) !==
                              Math.round(Number(selectedVenta.total || 0) + Number(selectedVenta.costoEnvio || 0))
                          ))
                        }
                        onClick={() => void confirmarVentaPendiente()}
                        className="mt-2 inline-flex h-10 items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {confirmingVenta ? 'Confirmando...' : selectedVenta.medioPago === 'efectivo' ? 'Confirmar venta manualmente' : 'Confirmar venta'}
                      </button>
                    </div>
                  )}

                  {selectedVenta.estado === 'confirmada' && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900/40 dark:bg-emerald-900/20">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {selectedVenta.medioPago === 'efectivo' ? 'Venta confirmada manualmente' : 'Comprobante validado'}
                      </p>
                      <p className="text-emerald-700/90 dark:text-emerald-300/90">
                        {selectedVenta.medioPago === 'efectivo'
                          ? 'Pago en efectivo al retirar'
                          : `Monto comprobante: ${selectedVenta.comprobanteMonto != null ? formatCurrency(selectedVenta.comprobanteMonto) : '-'} (esperado: ${formatCurrency(Number(selectedVenta.total || 0) + Number(selectedVenta.costoEnvio || 0))})`}
                      </p>
                      <button
                        type="button"
                        onClick={() => printVentaTicket(selectedVenta)}
                        className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                      >
                        <Printer className="h-4 w-4" />
                        Imprimir ticket
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmationModal
        isOpen={Boolean(ventaToDelete)}
        onClose={() => setVentaToDelete(null)}
        onConfirm={() => void eliminarVentaConfirmada()}
        title="Eliminar venta"
        message={`Esta accion eliminara la venta ${ventaToDelete?.id || ''}.`}
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
      />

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
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">$</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={formatThousands(precio)}
                        onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))}
                        className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-7 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Categoria</label>
                    <input
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Imagen</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/50">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPhotoUrl('');
                        setImagenPreview(null);
                      }}
                      className={`mb-2 inline-flex h-8 items-center justify-center rounded-md border px-3 text-xs font-semibold transition ${
                        !selectedPhotoUrl
                          ? 'border-primary bg-primary text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      Sin imagen
                    </button>
                    {loadingPhotos ? (
                      <p className="py-4 text-center text-xs text-slate-500">Cargando miniaturas...</p>
                    ) : photoOptions.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">No hay fotos disponibles en la carpeta.</p>
                    ) : (
                      <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1">
                        {photoOptions.map((photo) => {
                          const selected = selectedPhotoUrl === photo.url;
                          return (
                            <button
                              key={photo.url}
                              type="button"
                              onClick={() => {
                                setSelectedPhotoUrl(photo.url);
                                setImagenPreview(photo.url);
                              }}
                              title={photo.name}
                              className={`overflow-hidden rounded-md border-2 transition ${
                                selected
                                  ? 'border-primary'
                                  : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              <img src={photo.url} alt={photo.name} className="h-16 w-full object-cover" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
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

      {presentacionesModalProduct && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => { setPresentacionesModalProduct(null); resetPresentacionForm(); }}
          >
            <div
              className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Presentaciones</h3>
                  <p className="text-xs text-slate-500">{presentacionesModalProduct.nombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setPresentacionesModalProduct(null); resetPresentacionForm(); }}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Lista de presentaciones existentes */}
              <div className="mb-4 space-y-2">
                {loadingPresentaciones ? (
                  <p className="py-4 text-center text-sm text-slate-500">Cargando...</p>
                ) : presentaciones.length === 0 ? (
                  <p className="py-4 text-center text-sm text-slate-400">Sin presentaciones aún.</p>
                ) : (
                  presentaciones.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">{p.nombre}</p>
                        <p className="text-xs text-slate-500">
                          {p.cantidad != null ? `${p.cantidad} ` : ''}{p.unidad_medida || ''}{p.cantidad != null || p.unidad_medida ? ' · ' : ''}{formatCurrency(p.precio)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2 ml-3">
                        <button
                          type="button"
                          onClick={() => startEditPresentacion(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void eliminarPresentacion(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Formulario para agregar/editar */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-indigo-600 dark:text-indigo-400">
                  {editingPresentacion ? 'Editar presentación' : 'Nueva presentación'}
                </p>
                <form onSubmit={(e) => void submitPresentacion(e)} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Nombre *</label>
                    <input
                      required
                      placeholder="Ej: Unidad, Paquete x6, Por kilo"
                      value={pNombre}
                      onChange={(e) => setPNombre(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Cantidad</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Ej: 250, 0.5, 6"
                        value={pCantidad}
                        onChange={(e) => setPCantidad(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Unidad de medida</label>
                      <input
                        placeholder="Ej: gramos, kg, unidades"
                        value={pUnidad}
                        onChange={(e) => setPUnidad(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Precio *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Ej: 2300"
                      value={pPrecio}
                      onChange={(e) => setPPrecio(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    {editingPresentacion && (
                      <button
                        type="button"
                        onClick={resetPresentacionForm}
                        className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingPresentacion}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {savingPresentacion ? 'Guardando...' : editingPresentacion ? 'Actualizar' : 'Agregar'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
