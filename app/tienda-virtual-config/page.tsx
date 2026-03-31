'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, Eye, LayoutGrid, LayoutList, Package, Pencil, Printer, Search, Settings, ShoppingBag, Store, Tag, Trash2, X, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';

type TiendaTab = 'catalogo' | 'ventas' | 'promos' | 'configuracion';

type Promo = {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  activo: boolean;
  orden: number;
};

type CatalogItem = {
  id: string;
  seccion: string;
  categoria: string;
  nombre: string;
  unidad_de_venta: string | null;
  precio: number | null;
  imagenUrl: string | null;
  stockDonBosco: number | null;
  stockFanzolato: number | null;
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
  nota?: string | null;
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

const SUCURSAL_LABELS: Record<SucursalTienda, string> = {
  fanzolato: 'Yerba Buena',
  don_bosco: 'Don Bosco',
};

export default function TiendaVirtualConfigPage() {
  const { isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<TiendaTab>(() => {
    const param = searchParams?.get('tab');
    if (param === 'ventas') return 'ventas';
    if (param === 'promos') return 'promos';
    if (param === 'configuracion') return 'configuracion';
    return 'catalogo';
  });
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loadingPromos, setLoadingPromos] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [editandoPromo, setEditandoPromo] = useState<Promo | null>(null);
  const [promoForm, setPromoForm] = useState({ nombre: '', descripcion: '', precio: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [newOrderBanner, setNewOrderBanner] = useState<string | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);


  const [ventas, setVentas] = useState<VentaRegistro[]>([]);
  const [selectedVenta, setSelectedVenta] = useState<VentaRegistro | null>(null);
  const [ventaToDelete, setVentaToDelete] = useState<VentaRegistro | null>(null);
  const [confirmingVenta, setConfirmingVenta] = useState(false);
  const [deletingVentaId, setDeletingVentaId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<CatalogItem | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [newSeccion, setNewSeccion] = useState('');
  const [newCategoria, setNewCategoria] = useState('');
  const [newUnidadDeVenta, setNewUnidadDeVenta] = useState('');
  const [stockDrafts, setStockDrafts] = useState<Record<string, { db: string; fb: string }>>({});
  const [savingStockId, setSavingStockId] = useState<string | null>(null);
  const [photoOptions, setPhotoOptions] = useState<ProductPhotoOption[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState('');
  const [imagenPreview, setImagenPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deliveryCostInput, setDeliveryCostInput] = useState('0');
  const [savingDeliveryCost, setSavingDeliveryCost] = useState(false);
  const [whatsappPhoneInput, setWhatsappPhoneInput] = useState('');
  const [transferAliasInput, setTransferAliasInput] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedSeccion, setSelectedSeccion] = useState<string | null>(null);
  const [selectedCategoria, setSelectedCategoria] = useState<string | null>(null);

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
      setWhatsappPhoneInput(String(json?.settings?.whatsappPhone || ''));
      setTransferAliasInput(String(json?.settings?.transferAlias || ''));
    } catch (error) {
      console.error('Error cargando configuracion de tienda:', error);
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

  const saveContact = async () => {
    const phone = whatsappPhoneInput.trim();
    const alias = transferAliasInput.trim();
    if (!phone && !alias) return;
    setSavingContact(true);
    try {
      const response = await fetch('/api/tienda-virtual/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappPhone: phone, transferAlias: alias }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo guardar.'));
      }
      showToast('Datos de contacto actualizados.', 'success');
    } catch (error) {
      console.error('Error guardando datos de contacto:', error);
      showToast('No se pudo guardar los datos de contacto.', 'error');
    } finally {
      setSavingContact(false);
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
      nota: venta?.nota ? String(venta.nota).trim() : null,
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

  const loadPromos = useCallback(async () => {
    setLoadingPromos(true);
    try {
      const res = await fetch('/api/tienda-virtual/promos');
      const json = await res.json().catch(() => ({}));
      if (json?.ok) setPromos(json.promos ?? []);
    } catch { /* silent */ } finally {
      setLoadingPromos(false);
    }
  }, []);

  const savePromo = async () => {
    const nombre = promoForm.nombre.trim();
    if (!nombre) { showToast('Escribí el nombre de la promo.', 'error'); return; }
    setSavingPromo(true);
    try {
      const body = { ...promoForm, precio: Number(promoForm.precio.replace(/\D/g, '') || 0) };
      const url = '/api/tienda-virtual/promos';
      const method = editandoPromo ? 'PUT' : 'POST';
      const payload = editandoPromo ? { ...body, id: editandoPromo.id } : body;
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!json?.ok) throw new Error(json?.error || 'Error guardando promo.');
      showToast(editandoPromo ? 'Promo actualizada.' : 'Promo creada.', 'success');
      setPromoForm({ nombre: '', descripcion: '', precio: '' });
      setEditandoPromo(null);
      void loadPromos();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Error guardando promo.', 'error');
    } finally {
      setSavingPromo(false);
    }
  };

  const deletePromo = async (id: string) => {
    if (!window.confirm('¿Eliminar esta promo?')) return;
    try {
      const res = await fetch(`/api/tienda-virtual/promos?id=${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!json?.ok) throw new Error(json?.error);
      showToast('Promo eliminada.', 'success');
      void loadPromos();
    } catch { showToast('No se pudo eliminar la promo.', 'error'); }
  };

  const togglePromoActivo = async (promo: Promo) => {
    try {
      const res = await fetch('/api/tienda-virtual/promos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: promo.id, activo: !promo.activo }),
      });
      const json = await res.json().catch(() => ({}));
      if (!json?.ok) throw new Error(json?.error);
      void loadPromos();
    } catch { showToast('No se pudo actualizar la promo.', 'error'); }
  };

  const fetchCatalogo = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('tienda_virtual_productos')
        .select('id, seccion, categoria, nombre, unidad_de_venta, precio, foto_url, stock_don_bosco, stock_fanzolato, activo')
        .eq('activo', true)
        .order('orden', { ascending: true });

      if (error) throw error;

      const mapped: CatalogItem[] = (data || []).map((row: any) => ({
        id: String(row.id),
        seccion: String(row.seccion || ''),
        categoria: String(row.categoria || ''),
        nombre: String(row.nombre || ''),
        unidad_de_venta: row.unidad_de_venta ? String(row.unidad_de_venta) : null,
        precio: row.precio != null ? Number(row.precio) : null,
        imagenUrl: row.foto_url ? String(row.foto_url) : null,
        stockDonBosco: row.stock_don_bosco != null ? Number(row.stock_don_bosco) : null,
        stockFanzolato: row.stock_fanzolato != null ? Number(row.stock_fanzolato) : null,
      }));

      setCatalogo(mapped);
    } catch (error) {
      console.error('Error cargando catalogo de tienda virtual:', error);
      showToast('No se pudo cargar el catalogo.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadVentas();
    void loadDeliveryCost();
    void loadProductPhotos();
    void fetchCatalogo();
  }, [loadVentas, loadDeliveryCost, loadProductPhotos, fetchCatalogo]);

  // Escuchar evento de nuevo pedido desde TiendaVirtualOrdersFloating
  useEffect(() => {
    const handler = (e: Event) => {
      const nombre = (e as CustomEvent<{ nombre: string }>).detail?.nombre || '';
      setNewOrderBanner(nombre ? `Nuevo pedido de ${nombre}` : 'Ha ingresado un nuevo pedido');
      setTab('ventas');
      void loadVentas();
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => setNewOrderBanner(null), 8000);
    };
    window.addEventListener('tienda-new-order', handler);
    return () => {
      window.removeEventListener('tienda-new-order', handler);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, [loadVentas]);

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

  const secciones = useMemo(() => Array.from(new Set(catalogo.map((p) => p.seccion))), [catalogo]);

  const categoriasDeLaSeccion = useMemo(
    () => selectedSeccion
      ? Array.from(new Set(catalogo.filter((p) => p.seccion === selectedSeccion).map((p) => p.categoria)))
      : [],
    [catalogo, selectedSeccion]
  );

  const filteredCatalogo = useMemo(() => {
    let result = catalogo;
    const q = query.trim().toLowerCase();
    if (q) result = result.filter((p) =>
      p.nombre.toLowerCase().includes(q) ||
      p.categoria.toLowerCase().includes(q) ||
      p.seccion.toLowerCase().includes(q)
    );
    if (selectedSeccion) result = result.filter((p) => p.seccion === selectedSeccion);
    if (selectedCategoria) result = result.filter((p) => p.categoria === selectedCategoria);
    return result;
  }, [catalogo, query, selectedSeccion, selectedCategoria]);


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
      showToast('Venta confirmada.', 'success');
      await fetchCatalogo();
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
    setEditNombre(item.nombre);
    setPrecio(item.precio != null ? String(item.precio) : '');
    setNewSeccion(item.seccion);
    setNewCategoria(item.categoria);
    setNewUnidadDeVenta(item.unidad_de_venta ?? '');
    setSelectedPhotoUrl(item.imagenUrl || '');
    setImagenPreview(item.imagenUrl);
    setFormOpen(true);
  };

  const openNewModal = () => {
    setEditando(null);
    setEditNombre('');
    setPrecio('');
    setNewSeccion(secciones[0] ?? '');
    setNewCategoria('');
    setNewUnidadDeVenta('');
    setSelectedPhotoUrl('');
    setImagenPreview(null);
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditando(null);
    setEditNombre('');
    setPrecio('');
    setNewSeccion('');
    setNewCategoria('');
    setNewUnidadDeVenta('');
    setSelectedPhotoUrl('');
    setImagenPreview(null);
  };

  const saveStock = async (item: CatalogItem, db: string, fb: string) => {
    const stockDB = db.trim() ? Math.max(0, Math.round(Number(db))) : null;
    const stockFB = fb.trim() ? Math.max(0, Math.round(Number(fb))) : null;
    if (stockDB === item.stockDonBosco && stockFB === item.stockFanzolato) return;
    setSavingStockId(item.id);
    try {
      const { error } = await supabaseAny
        .from('tienda_virtual_productos')
        .update({ stock_don_bosco: stockDB, stock_fanzolato: stockFB })
        .eq('id', item.id);
      if (error) throw error;
      setCatalogo((prev) =>
        prev.map((p) => p.id === item.id ? { ...p, stockDonBosco: stockDB, stockFanzolato: stockFB } : p)
      );
    } catch {
      showToast('No se pudo guardar el stock.', 'error');
    } finally {
      setSavingStockId(null);
    }
  };

  const saveImageReference = async (productId: string, imageUrl: string | null) => {
    const { error } = await supabaseAny
      .from('tienda_virtual_productos')
      .update({ foto_url: imageUrl })
      .eq('id', productId);
    if (error) throw error;
  };

  const uploadPhoto = async (file: File) => {
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/tienda-virtual/fotos/upload', { method: 'POST', body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(String(json?.error || 'No se pudo subir la imagen.'));
      setSelectedPhotoUrl(json.url);
      setImagenPreview(json.url);
      // refrescar la galería
      void loadProductPhotos();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al subir imagen.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const submitProducto = async (e: FormEvent) => {
    e.preventDefault();
    const nombreClean = editNombre.trim();
    if (!nombreClean) { showToast('El nombre no puede estar vacío.', 'error'); return; }
    const precioNum = precio.trim() ? Math.round(Number(precio)) : null;
    if (precioNum !== null && (!Number.isFinite(precioNum) || precioNum < 0)) {
      showToast('Ingresa un precio valido.', 'error');
      return;
    }

    const seccionClean = newSeccion.trim();
    const categoriaClean = newCategoria.trim();
    if (!seccionClean || !categoriaClean) {
      showToast('Sección y categoría son obligatorias.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editando) {
        const { error } = await supabaseAny
          .from('tienda_virtual_productos')
          .update({
            nombre: nombreClean,
            precio: precioNum,
            seccion: seccionClean,
            categoria: categoriaClean,
            unidad_de_venta: newUnidadDeVenta.trim() || null,
          })
          .eq('id', editando.id);
        if (error) throw error;
        await saveImageReference(editando.id, selectedPhotoUrl || null);
        showToast('Producto actualizado.', 'success');
      } else {
        const { data, error } = await supabaseAny
          .from('tienda_virtual_productos')
          .insert({
            nombre: nombreClean,
            seccion: seccionClean,
            categoria: categoriaClean,
            unidad_de_venta: newUnidadDeVenta.trim() || null,
            precio: precioNum,
            foto_url: selectedPhotoUrl || null,
            activo: true,
          })
          .select('id')
          .single();
        if (error) throw error;
        showToast('Producto creado.', 'success');
        void data;
      }
      closeFormModal();
      await fetchCatalogo();
    } catch (error) {
      console.error('Error guardando producto:', error);
      showToast('No se pudo guardar el producto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const eliminarProducto = async (item: CatalogItem) => {
    const ok = window.confirm(`Desactivar "${item.nombre}" del catálogo?`);
    if (!ok) return;

    setDeletingId(item.id);
    try {
      const { error } = await supabaseAny
        .from('tienda_virtual_productos')
        .update({ activo: false })
        .eq('id', item.id);
      if (error) throw error;

      showToast('Producto desactivado.', 'success');
      await fetchCatalogo();
    } catch (error) {
      console.error('Error desactivando producto:', error);
      showToast('No se pudo desactivar el producto.', 'error');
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
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-5">
      <ToastContainer />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-primary dark:text-dark-accent" />
            <h1 className="text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">Tienda virtual</h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Catálogo de productos y ventas online.</p>
        </div>
        <div className="flex items-center gap-2">
          {isDeveloper && (
            <button
              type="button"
              onClick={() => setTab('configuracion')}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Settings className="h-4 w-4" />
              Configuración
            </button>
          )}
          <Link
            href="/tienda-virtual"
            target="_blank"
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Eye className="h-4 w-4" />
            Ver tienda
          </Link>
        </div>
      </header>

      {/* Tab bar — estilo stock tablet */}
      <section className="w-full rounded-2xl border-2 border-slate-300 bg-white p-2 shadow-md dark:border-slate-600 dark:bg-slate-900">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'catalogo' as const, label: 'Catálogo', icon: Package },
            { id: 'ventas' as const, label: 'Ventas', icon: ShoppingBag, badge: ventas.filter((v) => v.estado === 'pendiente_comprobante').length },
            { id: 'promos' as const, label: 'Promos', icon: Tag },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => { setTab(t.id); if (t.id === 'ventas') void loadVentas(); if (t.id === 'promos') void loadPromos(); }}
                className={`relative min-h-[64px] rounded-xl transition ${
                  tab === t.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span className="flex flex-col items-center justify-center gap-1">
                  <span className="relative">
                    <Icon className="h-5 w-5" />
                    {t.badge != null && t.badge > 0 && (
                      <span className="absolute -right-2.5 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-black text-white">
                        {t.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider">{t.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border-2 border-slate-300 bg-white p-4 shadow-md dark:border-slate-600 dark:bg-slate-900">
        {/* Banner nuevo pedido */}
        {newOrderBanner && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-blue-600 px-4 py-3 text-white shadow-lg">
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5 shrink-0" />
              <div>
                <p className="text-sm font-black">¡Nuevo pedido!</p>
                <p className="text-xs font-medium text-blue-100">{newOrderBanner}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNewOrderBanner(null)}
              className="rounded-full p-1 hover:bg-blue-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Búsqueda — solo en catálogo y ventas */}
        {(tab === 'catalogo' || tab === 'ventas') && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'ventas' ? 'Buscar por cliente...' : 'Buscar producto o categoría...'}
                className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        {tab === 'catalogo' && (
          <>
            {/* Stats cards + controles */}
            {!loading && secciones.length > 0 && (
              <div className="mt-4 space-y-3">
                {/* Stats cards */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Total', value: catalogo.length, color: 'text-slate-900 dark:text-white' },
                    { label: 'Sin precio', value: catalogo.filter((p) => p.precio == null).length, color: 'text-amber-600 dark:text-amber-400' },
                    { label: 'Sin foto', value: catalogo.filter((p) => !p.imagenUrl).length, color: 'text-slate-400 dark:text-slate-500' },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center dark:border-slate-700 dark:bg-slate-800/40">
                      <p className={`text-3xl font-black ${stat.color}`}>{stat.value}</p>
                      <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{stat.label}</p>
                    </div>
                  ))}
                </div>
                {/* Acciones + toggle vista */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title="Vista grilla"
                      className={`rounded-l-lg p-1.5 transition ${viewMode === 'grid' ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="Vista lista"
                      className={`rounded-r-lg p-1.5 transition ${viewMode === 'list' ? 'bg-primary text-white' : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}
                    >
                      <LayoutList className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={openNewModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition hover:bg-primary-dark"
                  >
                    + Nuevo producto
                  </button>
                </div>
                {/* Sección tabs */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setSelectedSeccion(null); setSelectedCategoria(null); }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${!selectedSeccion ? 'bg-primary text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}
                  >
                    Todas
                    <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${!selectedSeccion ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{catalogo.length}</span>
                  </button>
                  {secciones.map((s) => {
                    const cnt = catalogo.filter((p) => p.seccion === s).length;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { setSelectedSeccion(s); setSelectedCategoria(null); }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${selectedSeccion === s ? 'bg-primary text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}
                      >
                        {s}
                        <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${selectedSeccion === s ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{cnt}</span>
                      </button>
                    );
                  })}
                </div>
                {/* Categoría chips */}
                {selectedSeccion && categoriasDeLaSeccion.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategoria(null)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${!selectedCategoria ? 'bg-primary/15 text-primary dark:bg-primary/25' : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'}`}
                    >
                      Todas
                    </button>
                    {categoriasDeLaSeccion.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedCategoria(c)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${selectedCategoria === c ? 'bg-primary/15 text-primary dark:bg-primary/25' : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">Cargando catálogo...</p>
            ) : filteredCatalogo.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No hay productos para mostrar.</p>
            ) : (
              <div className="mt-4 space-y-8">
                {Array.from(new Set(filteredCatalogo.map((p) => p.seccion))).map((seccion) => {
                  const productosDeSeccion = filteredCatalogo.filter((p) => p.seccion === seccion);
                  const categorias = Array.from(new Set(productosDeSeccion.map((p) => p.categoria)));
                  return (
                  <div key={seccion}>
                    <div className="mb-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.1em] text-primary dark:bg-primary/20">{seccion}</span>
                        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                      </div>
                    </div>
                    <div className="space-y-5">
                      {categorias.map((categoria) => (
                        <div key={categoria}>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">{categoria}</p>
                          {viewMode === 'grid' ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                              {productosDeSeccion.filter((p) => p.categoria === categoria).map((item) => {
                                const renderStockInputs = (['db', 'fb'] as const).map((key) => {
                                  const label = key === 'db' ? 'Don Bosco' : 'Yerba Buena';
                                  const storeKey = key === 'db' ? 'stockDonBosco' : 'stockFanzolato';
                                  const currentVal = item[storeKey] != null ? String(item[storeKey]) : '';
                                  const draftVal = stockDrafts[item.id]?.[key];
                                  const displayVal = draftVal !== undefined ? draftVal : currentVal;
                                  return (
                                    <div key={key} className="flex flex-col gap-0.5">
                                      <span className="whitespace-nowrap text-[10px] font-medium text-slate-500 leading-tight">{label}</span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="0"
                                        title={label}
                                        value={displayVal}
                                        disabled={savingStockId === item.id}
                                        onChange={(e) => {
                                          const v = e.target.value.replace(/\D/g, '');
                                          setStockDrafts((prev) => ({
                                            ...prev,
                                            [item.id]: { db: prev[item.id]?.db ?? currentVal, fb: prev[item.id]?.fb ?? currentVal, [key]: v },
                                          }));
                                        }}
                                        onBlur={() => {
                                          const draft = stockDrafts[item.id];
                                          if (!draft) return;
                                          const otherKey = key === 'db' ? 'fb' : 'db';
                                          const otherStore = key === 'db' ? 'stockFanzolato' : 'stockDonBosco';
                                          const otherVal = draft[otherKey] !== undefined ? draft[otherKey] : (item[otherStore] != null ? String(item[otherStore]) : '');
                                          void saveStock(item, key === 'db' ? draft.db : otherVal, key === 'fb' ? draft.fb : otherVal);
                                        }}
                                        className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-center text-sm font-bold text-slate-700 focus:border-primary focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                      />
                                    </div>
                                  );
                                });
                                return (
                                  <article
                                    key={item.id}
                                    className="group flex gap-3 rounded-xl border bg-white p-3 transition hover:border-slate-300 dark:bg-slate-800/60 dark:hover:border-slate-600"
                                    style={{ borderColor: item.precio == null ? 'rgb(251 191 36 / 0.5)' : undefined }}
                                  >
                                    <div className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg ${item.imagenUrl ? 'border border-slate-200 dark:border-slate-700' : 'border-2 border-dashed border-slate-200 dark:border-slate-700'} bg-slate-50 dark:bg-slate-900`}>
                                      {item.imagenUrl ? (
                                        <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
                                      ) : (
                                        <div className="flex h-full items-center justify-center text-slate-300 dark:text-slate-600">
                                          <Store className="h-5 w-5" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-bold leading-tight text-slate-900 dark:text-white">{item.nombre}</p>
                                      {item.unidad_de_venta && (
                                        <p className="truncate text-[11px] text-slate-400">{item.unidad_de_venta}</p>
                                      )}
                                      <div className="mt-1">
                                        {item.precio != null ? (
                                          <span className="text-sm font-black text-primary">{formatCurrency(item.precio)}</span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                                            Sin precio
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-2 space-y-1">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">Stock</p>
                                        <div className="grid grid-cols-2 gap-2">{renderStockInputs}</div>
                                        {savingStockId === item.id && <span className="text-[10px] text-slate-400">Guardando...</span>}
                                      </div>
                                      <div className="mt-2 flex gap-1.5">
                                        <button type="button" onClick={() => openEditModal(item)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                                          <Pencil className="h-3 w-3" />Editar
                                        </button>
                                        <button type="button" onClick={() => void eliminarProducto(item)} disabled={deletingId === item.id} className="inline-flex items-center gap-1 rounded-md border border-rose-100 bg-white px-2 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-400">
                                          <Trash2 className="h-3 w-3" />{deletingId === item.id ? '...' : 'Quitar'}
                                        </button>
                                      </div>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          ) : (
                            /* Vista lista */
                            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
                              {productosDeSeccion.filter((p) => p.categoria === categoria).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center gap-3 px-3 py-2.5"
                                  style={{ borderLeftWidth: item.precio == null ? 3 : 0, borderLeftColor: 'rgb(251 191 36)' }}
                                >
                                  {/* Imagen */}
                                  <div className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg ${item.imagenUrl ? 'border border-slate-200 dark:border-slate-700' : 'border-2 border-dashed border-slate-200 dark:border-slate-700'} bg-slate-50 dark:bg-slate-800`}>
                                    {item.imagenUrl ? (
                                      <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-slate-300 dark:text-slate-600">
                                        <Store className="h-4 w-4" />
                                      </div>
                                    )}
                                  </div>
                                  {/* Nombre y precio */}
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.nombre}</p>
                                    <div className="flex items-center gap-2">
                                      {item.precio != null ? (
                                        <span className="text-sm font-black text-primary">{formatCurrency(item.precio)}</span>
                                      ) : (
                                        <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">Sin precio</span>
                                      )}
                                      {item.unidad_de_venta && (
                                        <span className="truncate text-[11px] text-slate-400">{item.unidad_de_venta}</span>
                                      )}
                                    </div>
                                  </div>
                                  {/* Stock */}
                                  <div className="flex shrink-0 items-center gap-3">
                                    {(['db', 'fb'] as const).map((key) => {
                                      const label = key === 'db' ? 'DB' : 'YB';
                                      const storeKey = key === 'db' ? 'stockDonBosco' : 'stockFanzolato';
                                      const currentVal = item[storeKey] != null ? String(item[storeKey]) : '';
                                      const draftVal = stockDrafts[item.id]?.[key];
                                      const displayVal = draftVal !== undefined ? draftVal : currentVal;
                                      return (
                                        <div key={key} className="flex flex-col items-center gap-0.5">
                                          <span className="text-[10px] font-semibold uppercase text-slate-400">{label}</span>
                                          <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="0"
                                            title={key === 'db' ? 'Don Bosco' : 'Yerba Buena'}
                                            value={displayVal}
                                            disabled={savingStockId === item.id}
                                            onChange={(e) => {
                                              const v = e.target.value.replace(/\D/g, '');
                                              setStockDrafts((prev) => ({
                                                ...prev,
                                                [item.id]: { db: prev[item.id]?.db ?? currentVal, fb: prev[item.id]?.fb ?? currentVal, [key]: v },
                                              }));
                                            }}
                                            onBlur={() => {
                                              const draft = stockDrafts[item.id];
                                              if (!draft) return;
                                              const otherKey = key === 'db' ? 'fb' : 'db';
                                              const otherStore = key === 'db' ? 'stockFanzolato' : 'stockDonBosco';
                                              const otherVal = draft[otherKey] !== undefined ? draft[otherKey] : (item[otherStore] != null ? String(item[otherStore]) : '');
                                              void saveStock(item, key === 'db' ? draft.db : otherVal, key === 'fb' ? draft.fb : otherVal);
                                            }}
                                            className="w-14 rounded border border-slate-200 bg-slate-50 px-1 py-1 text-center text-base font-black text-slate-700 focus:border-primary focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                          />
                                        </div>
                                      );
                                    })}
                                    {savingStockId === item.id && <span className="text-[10px] text-slate-400">...</span>}
                                  </div>
                                  {/* Acciones */}
                                  <div className="flex shrink-0 gap-1">
                                    <button type="button" onClick={() => openEditModal(item)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" title="Editar">
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                    <button type="button" onClick={() => void eliminarProducto(item)} disabled={deletingId === item.id} className="rounded-md p-1.5 text-rose-400 hover:bg-rose-50 disabled:opacity-60 dark:hover:bg-rose-900/30" title="Eliminar">
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'ventas' && (
          <>
            {/* Stats de ventas */}
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { label: 'Pendientes', value: ventas.filter((v) => v.estado === 'pendiente_comprobante').length, color: 'text-amber-600 dark:text-amber-400' },
                { label: 'Confirmadas', value: ventas.filter((v) => v.estado === 'confirmada').length, color: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Rechazadas', value: ventas.filter((v) => v.estado === 'rechazada').length, color: 'text-rose-500 dark:text-rose-400' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center dark:border-slate-700 dark:bg-slate-800/40">
                  <p className={`text-3xl font-black ${stat.color}`}>{stat.value}</p>
                  <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{stat.label}</p>
                </div>
              ))}
            </div>
            {ventas.length === 0 ? (
              <p className="mt-6 py-10 text-center text-sm text-slate-500">No hay ventas registradas aun.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {ventas.map((venta) => {
                  const fechaVenta = new Date(venta.createdAt);
                  const hoy = new Date();
                  const esHoy = fechaVenta.toDateString() === hoy.toDateString();
                  const fechaLabel = esHoy
                    ? `Hoy ${fechaVenta.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
                    : fechaVenta.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) + ' ' + fechaVenta.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
                  const estadoConfig = venta.estado === 'confirmada'
                    ? { label: 'Confirmada', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' }
                    : venta.estado === 'pendiente_comprobante'
                    ? venta.medioPago === 'efectivo'
                      ? { label: 'Pendiente', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
                      : { label: 'Sin comprobante', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
                    : { label: 'Rechazada', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
                  return (
                    <div
                      key={venta.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <button
                        type="button"
                        onClick={() => openVentaDetail(venta)}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {/* Ícono dinámico por estado */}
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${venta.estado === 'pendiente_comprobante' ? 'bg-amber-100 dark:bg-amber-900/30' : venta.estado === 'confirmada' ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-rose-100 dark:bg-rose-900/30'}`}>
                          {venta.estado === 'confirmada'
                            ? <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            : venta.estado === 'rechazada'
                            ? <XCircle className="h-5 w-5 text-rose-500" />
                            : <ShoppingBag className="h-5 w-5 text-amber-600" />}
                        </div>
                        {/* Info principal */}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {venta.clienteNombre || 'Sin nombre'}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="flex items-center gap-1 text-xs text-slate-400">
                              <Clock className="h-3 w-3" />{fechaLabel}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {venta.totalUnidades} {venta.totalUnidades === 1 ? 'producto' : 'productos'}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {venta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                            </span>
                            {venta.modalidadEntrega === 'delivery' && (
                              <>
                                <span className="text-xs text-slate-400">·</span>
                                <span className="text-xs font-semibold text-blue-500">Delivery</span>
                              </>
                            )}
                          </div>
                        </div>
                        {/* Estado + monto */}
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <p className="text-sm font-black text-primary">
                            {formatCurrency(Number(venta.total || 0) + Number(venta.costoEnvio || 0))}
                          </p>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${estadoConfig.cls}`}>
                            {estadoConfig.label}
                          </span>
                        </div>
                      </button>
                      {/* Acciones */}
                      <div className="flex shrink-0 gap-1">
                        {venta.estado === 'confirmada' && (
                          <button
                            type="button"
                            onClick={() => printVentaTicket(venta)}
                            title="Imprimir ticket"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setVentaToDelete(venta)}
                          disabled={deletingVentaId === venta.id}
                          title="Eliminar"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-100 bg-white text-rose-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60 dark:border-rose-900/40 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-900/20"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'promos' && (
          <div className="mt-4 space-y-6">
            {/* Formulario */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <h3 className="mb-4 text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {editandoPromo ? 'Editar promo' : 'Nueva promo'}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Nombre</label>
                  <input
                    type="text"
                    value={promoForm.nombre}
                    onChange={(e) => setPromoForm((p) => ({ ...p, nombre: e.target.value }))}
                    placeholder="ej: Combo Vuelta al Cole"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Productos incluidos</label>
                  <textarea
                    value={promoForm.descripcion}
                    onChange={(e) => setPromoForm((p) => ({ ...p, descripcion: e.target.value }))}
                    placeholder="ej: medio kg de pan + 10 tortillas"
                    rows={2}
                    className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Precio</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={promoForm.precio}
                      onChange={(e) => setPromoForm((p) => ({ ...p, precio: e.target.value.replace(/\D/g, '') }))}
                      placeholder="3500"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => void savePromo()}
                    disabled={savingPromo}
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-60"
                  >
                    {savingPromo ? 'Guardando...' : editandoPromo ? 'Actualizar' : 'Agregar promo'}
                  </button>
                  {editandoPromo && (
                    <button
                      type="button"
                      onClick={() => { setEditandoPromo(null); setPromoForm({ nombre: '', descripcion: '', precio: '' }); }}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Lista de promos */}
            {loadingPromos ? (
              <p className="text-center text-sm text-slate-500">Cargando promos...</p>
            ) : promos.length === 0 ? (
              <p className="text-center text-sm text-slate-500">No hay promos todavía. Creá la primera arriba.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {promos.map((promo) => (
                  <div
                    key={promo.id}
                    className={`rounded-xl border-2 p-4 transition ${promo.activo ? 'border-primary/30 bg-amber-50/60 dark:bg-amber-900/10' : 'border-slate-200 bg-slate-50 opacity-60 dark:border-slate-700 dark:bg-slate-800/30'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-black text-slate-900 dark:text-white">{promo.nombre}</p>
                        {promo.descripcion && (
                          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{promo.descripcion}</p>
                        )}
                        <p className="mt-2 text-lg font-black text-primary">
                          ${Number(promo.precio).toLocaleString('es-AR')}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => togglePromoActivo(promo)}
                          className={`rounded-lg px-2 py-1 text-xs font-bold transition ${promo.activo ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-slate-200 text-slate-500 hover:bg-slate-300'}`}
                        >
                          {promo.activo ? 'Activa' : 'Inactiva'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditandoPromo(promo); setPromoForm({ nombre: promo.nombre, descripcion: promo.descripcion, precio: String(promo.precio) }); }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-primary dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePromo(promo.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'configuracion' && isDeveloper && (
          <div className="mt-4 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <h3 className="mb-4 text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">Costo de envío</h3>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Delivery:</span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatThousands(deliveryCostInput)}
                    onChange={(e) => setDeliveryCostInput(e.target.value.replace(/\D/g, ''))}
                    className="w-32 rounded-md border border-slate-200 bg-white py-1.5 pl-6 pr-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    aria-label="Costo de envio para delivery"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveDeliveryCost()}
                  disabled={savingDeliveryCost}
                  className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                >
                  {savingDeliveryCost ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
              <h3 className="mb-4 text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">Datos de contacto y pago</h3>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Celular WhatsApp</label>
                  <input
                    type="text"
                    value={whatsappPhoneInput}
                    onChange={(e) => setWhatsappPhoneInput(e.target.value)}
                    placeholder="+543812011518"
                    className="w-48 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Alias de transferencia</label>
                  <input
                    type="text"
                    value={transferAliasInput}
                    onChange={(e) => setTransferAliasInput(e.target.value.toUpperCase())}
                    placeholder="DELICIAS.TIENDA"
                    className="w-48 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveContact()}
                  disabled={savingContact}
                  className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                >
                  {savingContact ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {selectedVenta && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setSelectedVenta(null)}
          >
            <div
              className="flex w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              style={{ maxHeight: '90vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedVenta.clienteNombre || 'Sin nombre'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {new Date(selectedVenta.createdAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${
                    selectedVenta.estado === 'confirmada'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : selectedVenta.estado === 'pendiente_comprobante'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                  }`}>
                    {selectedVenta.estado === 'confirmada' ? 'Confirmada' : selectedVenta.estado === 'pendiente_comprobante' ? 'Pendiente' : 'Rechazada'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedVenta(null)}
                    className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid gap-3">
                <div>
                  {/* Info del pedido */}
                  <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-400">Sucursal</p>
                      <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">{SUCURSAL_LABELS[selectedVenta.sucursal || 'fanzolato']}</p>
                    </div>
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-400">Modalidad</p>
                      <p className={`mt-0.5 font-semibold ${selectedVenta.modalidadEntrega === 'delivery' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-200'}`}>
                        {selectedVenta.modalidadEntrega === 'delivery' ? '🛵 Delivery' : '🏪 Retiro por local'}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-400">Medio de pago</p>
                      <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">
                        {selectedVenta.medioPago === 'efectivo' ? '💵 Efectivo' : '🏦 Transferencia'}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-400">ID</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-600 dark:text-slate-300 break-all">{selectedVenta.id}</p>
                    </div>
                    {selectedVenta.modalidadEntrega === 'delivery' && selectedVenta.direccionEntrega && (
                      <div className="col-span-2">
                        <p className="font-bold uppercase tracking-wider text-slate-400">Dirección</p>
                        <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">{selectedVenta.direccionEntrega}</p>
                        {selectedVenta.ubicacionPin && (
                          <p className="mt-0.5 text-slate-500">{selectedVenta.ubicacionPin}</p>
                        )}
                      </div>
                    )}
                  </div>
                  {selectedVenta.nota && (
                    <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-800/40 dark:bg-amber-900/20">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">📝 Nota del cliente</p>
                      <p className="mt-0.5 text-sm text-amber-900 dark:text-amber-200">{selectedVenta.nota}</p>
                    </div>
                  )}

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
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{editando ? 'Editar producto' : 'Nuevo producto'}</h3>
                  {editando && (
                    <p className="mt-0.5 text-sm text-slate-500">{editando.seccion} · {editando.categoria}</p>
                  )}
                </div>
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
                    type="text"
                    required
                    value={editNombre}
                    onChange={(e) => setEditNombre(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Sección <span className="text-rose-500">*</span></label>
                    <select
                      required
                      value={newSeccion}
                      onChange={(e) => setNewSeccion(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">Seleccionar...</option>
                      {secciones.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Categoría <span className="text-rose-500">*</span></label>
                    <input
                      type="text"
                      required
                      list="categorias-list"
                      value={newCategoria}
                      onChange={(e) => setNewCategoria(e.target.value)}
                      placeholder="Ej: PAN, FACTURAS..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <datalist id="categorias-list">
                      {Array.from(new Set(catalogo.filter((p) => !newSeccion || p.seccion === newSeccion).map((p) => p.categoria))).map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Unidad de venta</label>
                  <input
                    type="text"
                    value={newUnidadDeVenta}
                    onChange={(e) => setNewUnidadDeVenta(e.target.value)}
                    placeholder="Ej: Unidad, Medio kilo, Docena..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Precio</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Dejar vacío si no tiene precio"
                      value={formatThousands(precio)}
                      onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-7 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Imagen</label>
                  <div className="flex items-center gap-4">
                    {selectedPhotoUrl ? (
                      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                        <img src={selectedPhotoUrl} alt="Imagen del producto" className="h-full w-full object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-800">
                        <Store className="h-8 w-8" />
                      </div>
                    )}
                    <div className="flex flex-col gap-2">
                      <label className={`inline-flex cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition ${uploadingPhoto ? 'cursor-not-allowed border-slate-300 bg-slate-100 text-slate-400 opacity-60' : 'border-primary bg-primary text-white hover:bg-primary-dark'}`}>
                        {uploadingPhoto ? 'Subiendo...' : selectedPhotoUrl ? 'Cambiar imagen' : '+ Subir imagen'}
                        <input type="file" accept="image/*" className="sr-only" disabled={uploadingPhoto} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadPhoto(file); e.target.value = ''; }} />
                      </label>
                      {selectedPhotoUrl && (
                        <button type="button" onClick={() => { setSelectedPhotoUrl(''); setImagenPreview(null); }} className="text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400">
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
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
