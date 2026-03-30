'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Bike, Check, Landmark, MessageCircle, Search, ShoppingCart, Store, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import { generateSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';

type CatalogItem = {
  id: string;
  nombre: string;
  precio: number;
  seccion: string;
  categoria: string;
  unidadDeVenta: string | null;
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
  costoEnvio: number;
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

type AddressSuggestion = {
  displayName: string;
  lat: string;
  lon: string;
};

type NominatimSuggestion = {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
};

const STOCK_UNLIMITED = 9999; // cuando stock es NULL = sin control
const SUCURSAL_DEFAULTS: Record<SucursalTienda, SucursalOption> = {
  fanzolato: {
    key: 'fanzolato',
    codigo: 'YB',
    nombre: 'Proximamente',
    direccion: 'Fanzolato y Avellaneda, Yerba Buena',
  },
  don_bosco: {
    key: 'don_bosco',
    codigo: 'DB',
    nombre: 'Don Bosco',
    direccion: 'Don Bosco 1715, San Miguel de Tucuman',
  },
};
const DEFAULT_WHATSAPP_PHONE = '+543812011518';
const DEFAULT_TRANSFER_ALIAS = 'DELICIAS.TIENDA';

function parseUnidad(unidad: string | null): { factor: number; base: string } | null {
  if (!unidad) return null;
  const u = unidad.trim().toLowerCase();
  if (u === 'medio kilo' || u === '1/2 kilo' || u === '1/2 kg') return { factor: 0.5, base: 'kg' };
  if (u === 'kilo' || u === '1 kilo' || u === 'kilogramo' || u === '1 kg') return { factor: 1, base: 'kg' };
  const kiloMatch = u.match(/^(\d+(?:[.,]\d+)?)\s*kilo(?:s|gramos?)?$/) ?? u.match(/^(\d+(?:[.,]\d+)?)\s*kg$/);
  if (kiloMatch) return { factor: parseFloat(kiloMatch[1].replace(',', '.')), base: 'kg' };
  const gramMatch = u.match(/^(\d+)\s*g(?:ramos?)?$/);
  if (gramMatch) return { factor: parseInt(gramMatch[1]), base: 'g' };
  if (u === 'docena') return { factor: 12, base: 'unidades' };
  if (u === 'media docena') return { factor: 6, base: 'unidades' };
  const dozenMatch = u.match(/^(\d+)\s*docenas?$/);
  if (dozenMatch) return { factor: parseInt(dozenMatch[1]) * 12, base: 'unidades' };
  if (u === 'unidad' || u === 'unidades') return { factor: 1, base: 'unidades' };
  if (u.startsWith('paquete')) {
    const detail = unidad.trim().slice('paquete'.length).replace(/^\s*[xX×]\s*/, '').trim();
    return { factor: 1, base: detail ? `paquetes de ${detail}` : 'paquetes' };
  }
  return null;
}

function stockLabel(stock: number, unidad: string | null): string {
  if (stock === STOCK_UNLIMITED) return 'Disponible';
  const parsed = parseUnidad(unidad);
  if (parsed) {
    const total = stock * parsed.factor;
    const totalStr = Number.isInteger(total) ? String(total) : total.toFixed(1).replace('.', ',');
    return `Disponible: ${totalStr} ${parsed.base}`;
  }
  return `Disponible: ${stock}${unidad ? ` \u00D7 ${unidad}` : ''}`;
}
const normalizeAddressLabel = (address: string) => address.replace(/\bTucuman\b/gi, 'Tucum\u00E1n');
const normalizeSuggestionKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const formatAddressSuggestion = (typedQuery: string, item: NominatimSuggestion) => {
  const raw = String(item.display_name ?? '').trim();
  const address = item.address ?? {};
  const typedNumber = (typedQuery.match(/\b\d+[A-Za-z]?\b/) ?? [])[0] ?? '';
  const houseNumber = String(address.house_number ?? '').trim() || typedNumber;
  const road = String(address.road ?? '').trim();
  const city = String(address.city ?? address.town ?? address.village ?? '').trim();
  const state = String(address.state ?? '').trim();
  const country = String(address.country ?? 'Argentina').trim();

  if (!road && !houseNumber) return raw;

  const firstLine = [road, houseNumber].filter(Boolean).join(' ');
  const locality = [city, state || 'Tucum\u00E1n', country].filter(Boolean).join(', ');
  const label = [firstLine, locality].filter(Boolean).join(', ');
  return normalizeAddressLabel(label || raw);
};

export default function TiendaVirtualClientesPage() {
  const { showToast, ToastContainer } = useToast();

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<SucursalTienda | null>(null);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [branchOptions, setBranchOptions] = useState<SucursalOption[]>([]);
  const [branchOptionsLoaded, setBranchOptionsLoaded] = useState(false);
  const [clienteNombre, setClienteNombre] = useState('');
  const [modalidadEntrega, setModalidadEntrega] = useState<'takeaway' | 'delivery' | null>(null);
  const [medioPago, setMedioPago] = useState<'transferencia' | 'efectivo' | null>(null);
  const [direccionEntrega, setDireccionEntrega] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [addressLoading, setAddressLoading] = useState(false);
  const [showAddressSuggestions, setShowAddressSuggestions] = useState(false);
  const [deliveryCost, setDeliveryCost] = useState(0);
  const [whatsappPhone, setWhatsappPhone] = useState(DEFAULT_WHATSAPP_PHONE);
  const [transferAlias, setTransferAlias] = useState(DEFAULT_TRANSFER_ALIAS);
  const [selectedSeccion, setSelectedSeccion] = useState<string | null>(null);


  const branchLabel = useCallback((branch: SucursalTienda) => {
    const option = branchOptions.find((item) => item.key === branch);
    return option?.nombre ?? SUCURSAL_DEFAULTS[branch].nombre;
  }, [branchOptions]);

  const branchAddress = useCallback((branch: SucursalTienda) => {
    const option = branchOptions.find((item) => item.key === branch);
    return option?.direccion ?? SUCURSAL_DEFAULTS[branch].direccion;
  }, [branchOptions]);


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
      if (rows.length === 0) {
        setBranchOptions([SUCURSAL_DEFAULTS.fanzolato, SUCURSAL_DEFAULTS.don_bosco]);
        return;
      }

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
      setBranchOptions([SUCURSAL_DEFAULTS.fanzolato, SUCURSAL_DEFAULTS.don_bosco]);
    } finally {
      setBranchOptionsLoaded(true);
    }
  }, [branchFromCode]);

  const fetchCatalogo = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('tienda_virtual_productos')
        .select('id, nombre, precio, seccion, categoria, unidad_de_venta, foto_url, stock_don_bosco, stock_fanzolato, activo')
        .eq('activo', true)
        .order('orden', { ascending: true });

      if (error) throw error;

      const mapped: CatalogItem[] = (data || []).map((row: any) => ({
        id: String(row.id),
        nombre: String(row.nombre || ''),
        precio: Number(row.precio || 0),
        seccion: String(row.seccion || ''),
        categoria: String(row.categoria || row.seccion || ''),
        unidadDeVenta: row.unidad_de_venta ? String(row.unidad_de_venta) : null,
        imagenUrl: row.foto_url ? String(row.foto_url) : null,
        stockByBranch: {
          fanzolato: row.stock_fanzolato == null ? STOCK_UNLIMITED : Math.max(0, Number(row.stock_fanzolato)),
          don_bosco: row.stock_don_bosco == null ? STOCK_UNLIMITED : Math.max(0, Number(row.stock_don_bosco)),
        },
      }));

      setCatalogo(mapped);
    } catch (error) {
      console.error('Error cargando catalogo publico:', error);
      showToast('No se pudo cargar el catalogo.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadBranchOptions();
    void fetchCatalogo();
  }, [loadBranchOptions, fetchCatalogo]);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/tienda-virtual/settings', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok) return;
        setDeliveryCost(Math.max(0, Math.round(Number(json?.settings?.deliveryCost || 0))));
        if (json?.settings?.whatsappPhone) setWhatsappPhone(String(json.settings.whatsappPhone));
        if (json?.settings?.transferAlias) setTransferAlias(String(json.settings.transferAlias));
      } catch {
        setDeliveryCost(0);
      }
    })();
  }, []);

  const secciones = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const p of catalogo) {
      if (p.seccion && !seen.has(p.seccion)) {
        seen.add(p.seccion);
        result.push(p.seccion);
      }
    }
    return result;
  }, [catalogo]);

  const filteredCatalogo = useMemo(() => {
    const q = query.trim().toLowerCase();
    let items = catalogo;
    if (q) {
      items = items.filter((p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.seccion.toLowerCase().includes(q)
      );
    } else if (selectedSeccion) {
      items = items.filter((p) => p.seccion === selectedSeccion);
    }
    return items;
  }, [catalogo, query, selectedSeccion]);

  const groupedCatalogo = useMemo(() => {
    const q = query.trim();
    if (q) return null; // búsqueda libre: sin agrupar
    const groups: { categoria: string; items: CatalogItem[] }[] = [];
    const seen = new Map<string, CatalogItem[]>();
    for (const p of filteredCatalogo) {
      const cat = p.categoria || 'Sin categoría';
      if (!seen.has(cat)) {
        const arr: CatalogItem[] = [];
        seen.set(cat, arr);
        groups.push({ categoria: cat, items: arr });
      }
      seen.get(cat)!.push(p);
    }
    return groups;
  }, [filteredCatalogo, query]);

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
    const costoEnvio = modalidadEntrega === 'delivery' ? deliveryCost : 0;
    const registro: VentaRegistro = {
      id: generateSixDigitOrderId(),
      createdAt: new Date().toISOString(),
      total: items.reduce((acc, item) => acc + item.precio * item.qty, 0),
      costoEnvio,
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
    const phone = whatsappPhone.replace(/\D/g, '');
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

  useEffect(() => {
    if (!showConfirmModal || modalidadEntrega !== 'delivery') {
      setAddressSuggestions([]);
      setShowAddressSuggestions(false);
      setAddressLoading(false);
      return;
    }

    const query = direccionEntrega.trim();
    if (query.length < 3) {
      setAddressSuggestions([]);
      setAddressLoading(false);
      return;
    }

    const controller = new AbortController();
    setAddressLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: `${query}, Tucuman, Argentina`,
          format: 'jsonv2',
          addressdetails: '1',
          countrycodes: 'ar',
          limit: '5',
        });
        const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
          },
        });
        if (!response.ok) throw new Error('Error consultando sugerencias de direcciones.');
        const data = (await response.json()) as NominatimSuggestion[];
        const uniqueLabels = new Set<string>();
        const parsed = (data ?? [])
          .map((item) => ({
            displayName: formatAddressSuggestion(query, item),
            lat: String(item.lat ?? ''),
            lon: String(item.lon ?? ''),
          }))
          .filter((item) => item.displayName.length > 0)
          .filter((item) => {
            const labelKey = normalizeSuggestionKey(item.displayName);
            if (uniqueLabels.has(labelKey)) return false;
            uniqueLabels.add(labelKey);
            return true;
          });
        setAddressSuggestions(parsed);
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') return;
        setAddressSuggestions([]);
      } finally {
        setAddressLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [direccionEntrega, modalidadEntrega, showConfirmModal]);

  const changeBranch = (nextBranch: SucursalTienda) => {
    if (nextBranch === selectedBranch) return;
    if (cartItems.length > 0) {
      const proceed = window.confirm('Si cambias la sucursal, se vaciara tu carrito actual. Queres continuar?');
      if (!proceed) return;
      setCarrito({});
    }
    setSelectedBranch(nextBranch);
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
      const detalleItems = cartItems.map((item) => {
        const subtotal = item.precio * item.qty;
        return `• ${item.qty} x ${item.nombre} = ${formatCurrency(subtotal)}`;
      });
      const esDelivery = modalidadEntrega === 'delivery';
      const costoEnvio = esDelivery ? Math.max(0, Math.round(Number((pedido as any).costoEnvio || 0))) : 0;
      const totalPagar = pedido.total + costoEnvio;
      const mapQuery = encodeURIComponent(
        esDelivery ? direccionEntrega.trim() || '-' : `${branchLabel(currentBranch)} - ${branchAddress(currentBranch)}`
      );
      const mapUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
      const metodoPagoTexto = esDelivery
        ? 'Transferencia'
        : medioPago === 'efectivo'
          ? 'Efectivo'
          : 'Transferencia';
      const message = [
        `\u{1F44B} Hola Las Delicias...`,
        '',
        `\u{1F4DD} Nuevo pedido #${pedido.id}`,
        '',
        `\u{1F464} Cliente: ${clienteNombre.trim()}`,
        `\u{1F6F5} Envío: ${esDelivery ? 'Envío a domicilio' : 'Retiro en sucursal'}`,
        ...(esDelivery
          ? [`\u{1F3E0} Dirección: ${direccionEntrega.trim() || '-'}`]
          : [`\u{1F3EA} Sucursal: ${branchLabel(currentBranch)} - ${branchAddress(currentBranch)}`]),
        `\u{1F4CD} Ver en mapa: ${mapUrl}`,
        '',
        `\u{1F4B5} Subtotal: ${formatCurrency(pedido.total)}`,
        ...(esDelivery ? [`\u{1F6F5} Costo de envío: ${formatCurrency(costoEnvio)}`] : []),
        `\u{1F4B0} Total a pagar: ${formatCurrency(totalPagar)}`,
        '',
        '\u{1F4B3} Método de pago:',
        metodoPagoTexto,
        '',
        '\u{1F6D2} Detalle del pedido:',
        ...detalleItems,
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

  if (!selectedBranch) {
    const handleTouchStart = (e: React.TouchEvent) => {
      (e.currentTarget as HTMLElement).dataset.touchStartY = String(e.touches[0].clientY);
    };
    const handleTouchEnd = (e: React.TouchEvent) => {
      const startY = Number((e.currentTarget as HTMLElement).dataset.touchStartY ?? 0);
      const endY = e.changedTouches[0].clientY;
      if (startY - endY > 50) {
        changeBranch('don_bosco');
      }
    };
    const handleWheel = (e: React.WheelEvent) => {
      if (e.deltaY > 30) changeBranch('don_bosco');
    };

    return (
      <div
        className="relative app-module mx-auto flex min-h-[80vh] w-full max-w-5xl items-center px-3 py-8 sm:px-6 lg:px-8 overflow-x-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
      >
        <style>{`
          @keyframes tv-marquee {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
          .tv-marquee { animation: tv-marquee 18s linear infinite; }
          @keyframes tv-swipe-up {
            0%, 100% { transform: translateY(0); opacity: 0.5; }
            50% { transform: translateY(-10px); opacity: 1; }
          }
          .tv-swipe-arrow { animation: tv-swipe-up 1.5s ease-in-out infinite; }
          @keyframes tv-swipe-fade {
            0%, 100% { opacity: 0.6; }
            50% { opacity: 1; }
          }
          .tv-swipe-hint { animation: tv-swipe-fade 1.5s ease-in-out infinite; }
        `}</style>
        {/* Banner scrolling Yerba Buena */}
        <div className="fixed top-0 left-0 right-0 z-50 overflow-hidden bg-primary/90 py-1.5">
          <div className="tv-marquee flex whitespace-nowrap">
            {Array.from({ length: 10 }).map((_, i) => (
              <span key={i} className="mx-10 text-xs font-bold text-white">
                📍 Próximamente en Yerba Buena
              </span>
            ))}
          </div>
        </div>
        <ToastContainer />
        <section className="module-hero w-full p-6 text-center sm:p-8">
          <img src="/logo-las-delicias.svg" alt="Las Delicias" className="mx-auto h-80 w-80 object-contain sm:h-96 sm:w-96" />
          <h1 className="mt-2 text-2xl font-extrabold text-primary dark:text-dark-accent sm:text-3xl">Las Delicias, ahora desde tu casa</h1>
          <div className="mx-auto mt-6 max-w-2xl">
            {!branchOptionsLoaded ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">Cargando...</p>
            ) : (
              branchOptions
                .filter((option) => option.key !== 'fanzolato')
                .map((option) => (
                  <p key={option.key} className="text-sm text-slate-600 dark:text-slate-300 sm:text-base">
                    Estás por ingresar a la tienda virtual de la calle{' '}
                    <span className="font-semibold text-primary dark:text-dark-accent">
                      {normalizeAddressLabel(option.direccion)}
                    </span>.
                  </p>
                ))
            )}
          </div>
        </section>
        {/* Mobile: swipe-up hint */}
        <div className="sm:hidden fixed bottom-8 left-0 right-0 z-40 flex flex-col items-center gap-2 pointer-events-none select-none">
          <div className="tv-swipe-arrow text-primary dark:text-dark-accent drop-shadow-md">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M5 12l7-7 7 7"/>
            </svg>
          </div>
          <p className="tv-swipe-hint px-6 text-center text-base font-black tracking-widest text-primary dark:text-dark-accent uppercase drop-shadow-sm sm:text-lg">
            Deslizá hacia arriba y empezá a disfrutar
          </p>
        </div>
        {/* Desktop: botón ingreso */}
        <div className="hidden sm:flex fixed bottom-10 left-0 right-0 z-40 justify-center">
          <button
            type="button"
            onClick={() => changeBranch('don_bosco')}
            className="rounded-full bg-primary px-10 py-4 text-lg font-black text-white shadow-lg transition hover:bg-primary/90 active:scale-95 uppercase tracking-wide"
          >
            Ingresar a la tienda
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-6 px-0 pb-8 pt-6 sm:px-6 lg:px-8">
      <ToastContainer />
      <header className="module-hero flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-lg font-extrabold leading-tight text-primary dark:text-dark-accent sm:text-2xl md:text-3xl">
              Hacé tu pedido online en Las Delicias
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
              Estás comprando en la sucursal de {normalizeAddressLabel(branchAddress(currentBranch))}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {branchOptions.map((option) =>
            option.key === 'fanzolato' ? (
              <span
                key={option.key}
                className="rounded-full border px-3 py-2 text-xs font-semibold border-slate-200 bg-white text-slate-400 cursor-default dark:border-slate-700 dark:bg-slate-900 dark:text-slate-600"
                title="Próximamente"
              >
                {option.nombre}
              </span>
            ) : (
              <button
                key={option.key}
                type="button"
                onClick={() => changeBranch(option.key)}
                className={`rounded-full border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                  currentBranch === option.key
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {option.nombre}
              </button>
            )
          )}
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">


          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim()) setSelectedSeccion(null); }}
              placeholder="Buscar producto o categoria"
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {!query.trim() && secciones.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedSeccion(null)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${!selectedSeccion ? 'bg-primary text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}
              >
                Todo
              </button>
              {secciones.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSeccion(s === selectedSeccion ? null : s)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${selectedSeccion === s ? 'bg-primary text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Cargando productos...</p>
          ) : filteredCatalogo.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No encontramos productos con esa busqueda.</p>
          ) : groupedCatalogo ? (
            <div className="mt-4 space-y-6">
              {groupedCatalogo.map(({ categoria, items }) => (
                <div key={categoria}>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{categoria}</h3>
                  <div className="grid grid-cols-2 gap-1 sm:gap-2.5 lg:grid-cols-4">
                    {items.map((item) => {
                      const inCart = carrito[item.id] || 0;
                      const stockActivo = item.stockByBranch[currentBranch] ?? 0;
                      const agotado = stockActivo <= 0;
                      return (
                        <article
                          key={item.id}
                          className="group rounded-xl border border-slate-200 bg-slate-50 p-1.5 sm:p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                        >
                          <div className="mb-2 aspect-square sm:aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                            {item.imagenUrl ? (
                              <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover transition duration-300 group-hover:scale-105 group-hover:brightness-110" />
                            ) : (
                              <div className="flex h-full items-center justify-center text-slate-400"><Store className="h-8 w-8" /></div>
                            )}
                          </div>
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.nombre}</p>
                          <p className="mt-1 text-sm font-black text-primary">{formatCurrency(item.precio)}</p>
                          <p className={`mt-1 text-xs font-semibold ${agotado ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {agotado
                              ? 'Sin stock'
                              : stockLabel(stockActivo, item.unidadDeVenta)}
                          </p>
                          <div className="mt-3 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                              <button type="button" onClick={() => removeFromCart(item.id)} className="min-h-[36px] min-w-[36px] px-2 py-1 text-base font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">-</button>
                              <span className="min-w-[28px] text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{inCart}</span>
                              <button type="button" onClick={() => addToCart(item.id)} disabled={agotado} className="min-h-[36px] min-w-[36px] px-2 py-1 text-base font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800">+</button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-1 sm:gap-2.5 lg:grid-cols-4">
              {filteredCatalogo.map((item) => {
                const inCart = carrito[item.id] || 0;
                const stockActivo = item.stockByBranch[currentBranch] ?? 0;
                const agotado = stockActivo <= 0;
                return (
                  <article
                    key={item.id}
                    className="group rounded-xl border border-slate-200 bg-slate-50 p-1.5 sm:p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="mb-2 aspect-square sm:aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      {item.imagenUrl ? (
                        <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover transition duration-300 group-hover:scale-105 group-hover:brightness-110" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-400"><Store className="h-8 w-8" /></div>
                      )}
                    </div>
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.nombre}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.categoria}</p>
                    <p className="mt-1 text-sm font-black text-primary">{formatCurrency(item.precio)}</p>
                    <p className={`mt-1 text-xs font-semibold ${agotado ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {agotado
                        ? 'Sin stock'
                        : stockLabel(stockActivo, item.unidadDeVenta)}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                        <button type="button" onClick={() => removeFromCart(item.id)} className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">-</button>
                        <span className="min-w-[28px] text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{inCart}</span>
                        <button type="button" onClick={() => addToCart(item.id)} disabled={agotado} className="px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800">+</button>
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
      {showConfirmModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => (confirming ? null : setShowConfirmModal(false))}
          >
            <div
              className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Finalizar pedido</h3>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    {'\u00BFC\u00F3mo es tu nombre?'}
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
                      <span className="inline-flex items-center gap-2">
                        <Store className="h-4 w-4" />
                        <span>Retiro en sucursal</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalidadEntrega('delivery');
                        setMedioPago('transferencia');
                      }}
                      disabled={!clienteNombre.trim()}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        modalidadEntrega === 'delivery'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Bike className="h-4 w-4" />
                        <span>Delivery</span>
                      </span>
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
                        <span className="inline-flex items-center gap-2">
                          <Landmark className="h-4 w-4" />
                          <span>Transferencia</span>
                        </span>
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
                          <span className="inline-flex items-center gap-2">
                            <Banknote className="h-4 w-4" />
                            <span>Efectivo</span>
                          </span>
                      </button>
                    )}
                  </div>
                  {medioPago === 'transferencia' && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Para confirmar tu compra, realiza una transferencia al alias <strong>"{transferAlias}"</strong>.
                    </p>
                  )}
                  {modalidadEntrega === 'delivery' && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Costo de envio: <strong>{formatCurrency(deliveryCost)}</strong>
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
                        onFocus={() => setShowAddressSuggestions(true)}
                        onChange={(e) => {
                          setDireccionEntrega(e.target.value);
                          setShowAddressSuggestions(true);
                        }}
                        placeholder="Calle, numero, referencia"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      {showAddressSuggestions && (addressLoading || addressSuggestions.length > 0) && (
                        <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                          {addressLoading ? (
                            <p className="px-3 py-2 text-xs text-slate-500">Buscando direcciones...</p>
                          ) : (
                            addressSuggestions.map((suggestion, index) => (
                              <button
                                key={`${suggestion.lat}-${suggestion.lon}-${index}`}
                                type="button"
                                onClick={() => {
                                  setDireccionEntrega(suggestion.displayName);
                                  setShowAddressSuggestions(false);
                                }}
                                className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs text-slate-700 transition hover:bg-slate-50 last:border-b-0 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                {suggestion.displayName}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => setShowConfirmModal(false)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void confirmarCompra()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60 sm:w-auto"
                >
                  {!confirming && <MessageCircle className="h-4 w-4" />}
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




