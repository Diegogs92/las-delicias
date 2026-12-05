'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, LayoutGrid, LayoutList, LogOut, Package, Pencil, Printer, Sandwich, Search, Settings, ShoppingBag, Store, Tag, Trash2, X, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { printTicket, prefijoCategoria } from '@/lib/tiendaVirtual/ticket';
import { hoyIsoLocal, sumarDias, diferenciaDias, etiquetaDiaCorta, etiquetaDiaLarga, formatearFechaAR } from '@/lib/fechas';
import { etiquetaBotonConfirmar, etiquetaModoPago, calcularMontos, type ModoPagoSanguchitos } from '@/lib/tiendaVirtual/sanguchitos';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { agruparPorFranja, labelFranja, soloManana } from '@/lib/tiendaVirtual/franjas';
import { fetchFeriados } from '@/lib/tiendaVirtual/feriados';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';
import { contarConSaldoPendiente } from '@/lib/tiendaVirtual/cobrosSanguchitos';
import SanguchitosCobros, { usePagosPedidosReales } from './SanguchitosCobros';

type TiendaTab = 'catalogo' | 'ventas' | 'agenda' | 'sanguchitos' | 'promos' | 'configuracion';

type Promo = {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  activo: boolean;
  orden: number;
  foto_url: string | null;
};

type CatalogItem = {
  id: string;
  seccion: string;
  categoria: string;
  nombre: string;
  unidad_de_venta: string | null;
  descripcion: string | null;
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
  unidadDeVenta?: string | null;
  categoria?: string | null;
  tipoPan?: string | null;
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
  fechaPedido?: string | null;
  franjaHoraria?: string | null;
  /** 'sanguchitos' = encargue por retiro; al aprobarlo se crea el pedido real. */
  tipo?: 'tienda' | 'sanguchitos';
  modoPago?: ModoPagoSanguchitos | null;
  montoSena?: number | null;
  fechaRetiro?: string | null;
  horaRetiro?: string | null;
  /** Solo digitos. Solo Sanguchitos. */
  clienteTelefono?: string | null;
  /** Pedido real creado al aprobar (solo Sanguchitos). */
  pedidoRealId?: string | null;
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

/**
 * Escala de urgencia de la agenda: cuanto más cerca está el día de entrega,
 * más caliente el color. Verde = hay tiempo, rojo = es hoy o ya pasó.
 *
 * Las clases van escritas completas a propósito: Tailwind purga el CSS
 * leyendo el código fuente, así que `bg-${color}-500` no existiría en el build.
 */
type NivelUrgencia = {
  /** Punto/relleno sólido — se usa en la tira de días. */
  solido: string;
  /** Barra lateral del pedido. */
  barra: string;
  /** Texto del contador de la tira. */
  texto: string;
  etiqueta: string;
};

const URGENCIA_VENCIDO: NivelUrgencia = {
  solido: 'bg-red-600',
  barra: 'bg-red-600',
  texto: 'text-red-700 dark:text-red-400',
  etiqueta: 'Vencido',
};

const URGENCIA_NIVELES: NivelUrgencia[] = [
  { solido: 'bg-red-500', barra: 'bg-red-500', texto: 'text-red-600 dark:text-red-400', etiqueta: 'Hoy' },
  { solido: 'bg-orange-500', barra: 'bg-orange-500', texto: 'text-orange-600 dark:text-orange-400', etiqueta: 'Mañana' },
  { solido: 'bg-amber-500', barra: 'bg-amber-500', texto: 'text-amber-600 dark:text-amber-400', etiqueta: 'En 2 días' },
  { solido: 'bg-lime-500', barra: 'bg-lime-500', texto: 'text-lime-600 dark:text-lime-400', etiqueta: 'En 3 días' },
];

const URGENCIA_LEJANO: NivelUrgencia = {
  solido: 'bg-emerald-500',
  barra: 'bg-emerald-500',
  texto: 'text-emerald-600 dark:text-emerald-400',
  etiqueta: 'Más adelante',
};

/** @param dias días que faltan para la entrega (negativo = ya pasó). */
const nivelUrgencia = (dias: number): NivelUrgencia => {
  if (dias < 0) return URGENCIA_VENCIDO;
  return URGENCIA_NIVELES[dias] ?? URGENCIA_LEJANO;
};

export default function TiendaVirtualConfigPage() {
  const { isDeveloper, isAdmin, isTiendaVirtual, logout } = useAuth();
  const canAccess = isDeveloper || isAdmin || isTiendaVirtual;
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<TiendaTab>(() => {
    const param = searchParams?.get('tab');
    if (param === 'ventas') return 'ventas';
    if (param === 'promos') return 'promos';
    if (param === 'sanguchitos') return 'sanguchitos';
    if (param === 'configuracion') return 'configuracion';
    return 'catalogo';
  });
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loadingPromos, setLoadingPromos] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [editandoPromo, setEditandoPromo] = useState<Promo | null>(null);
  const [promoForm, setPromoForm] = useState({ nombre: '', descripcion: '', precio: '', fotoUrl: '' });
  const [uploadingPromoPhoto, setUploadingPromoPhoto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);

  const [ventas, setVentas] = useState<VentaRegistro[]>([]);
  // Día que muestra la agenda. Arranca en hoy (en hora local, no UTC).
  const [agendaDia, setAgendaDia] = useState<string>(() => hoyIsoLocal());
  // Detalle de un KPI de la agenda: qué pedidos hay detrás de ese número.
  const [agendaModal, setAgendaModal] = useState<{ titulo: string; lista: VentaRegistro[] } | null>(null);
  // Solo para rotular el día (mañana / mañana y tarde). Si falla, el domingo se
  // sigue detectando por calendario; se pierde el aviso en feriados.
  const [feriadosAgenda, setFeriadosAgenda] = useState<Set<string>>(() => new Set());
  const [selectedVenta, setSelectedVenta] = useState<VentaRegistro | null>(null);
  const [ventaToDelete, setVentaToDelete] = useState<VentaRegistro | null>(null);
  const [ventaToReject, setVentaToReject] = useState(false);
  const [confirmingVenta, setConfirmingVenta] = useState(false);
  const [deletingVentaId, setDeletingVentaId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  // Auto-impresion: IDs ya impresos y flag de linea base (evita reimprimir el historial al abrir).
  const printedVentaIdsRef = useRef<Set<string>>(new Set());
  const autoPrintReadyRef = useRef(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<CatalogItem | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [newSeccion, setNewSeccion] = useState('');
  const [newCategoria, setNewCategoria] = useState('');
  const [newUnidadDeVenta, setNewUnidadDeVenta] = useState('');
  const [newDescripcion, setNewDescripcion] = useState('');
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
  // El guardado, no el del input: el recordatorio de pago no debe usar un alias a medio tipear.
  const [transferAliasGuardado, setTransferAliasGuardado] = useState<string | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [storeEnabled, setStoreEnabled] = useState(true);
  const [savingStoreEnabled, setSavingStoreEnabled] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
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

  const pagosSanguchitos = usePagosPedidosReales(ventas, tab === 'sanguchitos');
  const mostrarSanguchitos = SANGUCHITOS_HABILITADO || ventas.some((v) => v.tipo === 'sanguchitos');

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  useEffect(() => {
    (async () => {
      try {
        setFeriadosAgenda(await fetchFeriados(supabase, hoyIsoLocal()));
      } catch {
        setFeriadosAgenda(new Set());
      }
    })();
  }, []);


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
      setTransferAliasGuardado(String(json?.settings?.transferAlias || '').trim() || null);
      setStoreEnabled(json?.settings?.enabled !== false);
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
      if (alias) setTransferAliasGuardado(alias);
      showToast('Datos de contacto actualizados.', 'success');
    } catch (error) {
      console.error('Error guardando datos de contacto:', error);
      showToast('No se pudo guardar los datos de contacto.', 'error');
    } finally {
      setSavingContact(false);
    }
  };

  const toggleStoreEnabled = async () => {
    const next = !storeEnabled;
    setSavingStoreEnabled(true);
    try {
      const response = await fetch('/api/tienda-virtual/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) {
        throw new Error(String(json?.error || 'No se pudo actualizar el estado de la tienda.'));
      }
      setStoreEnabled(next);
      showToast(next ? 'Tienda virtual encendida.' : 'Tienda virtual apagada.', 'success');
    } catch (error) {
      console.error('Error actualizando estado de tienda virtual:', error);
      showToast('No se pudo actualizar el estado de la tienda.', 'error');
    } finally {
      setSavingStoreEnabled(false);
    }
  };

  const printVentaTicket = (venta: VentaRegistro) => {
    const estadoTicket =
      venta.estado === 'confirmada'
        ? 'Venta confirmada'
        : venta.estado === 'pendiente_comprobante'
          ? 'PEDIDO NUEVO - Pago a confirmar'
          : 'Venta';
    printTicket(venta, { subtitulo: 'Ticket de venta', leyenda: estadoTicket });
  };

  const normalizeVenta = (venta: any): VentaRegistro => {
    const items = Array.isArray(venta?.items)
      ? venta.items.map((item: any) => ({
          id: String(item?.id || ''),
          nombre: String(item?.nombre || ''),
          precio: Number(item?.precio || 0),
          cantidad: Number(item?.cantidad || 0),
          subtotal: Number(item?.subtotal || 0),
          unidadDeVenta: item?.unidadDeVenta || item?.unidad_de_venta || null,
          categoria: item?.categoria || null,
          tipoPan: item?.tipoPan || null,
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
      fechaPedido: venta?.fechaPedido ? String(venta.fechaPedido) : null,
      franjaHoraria: venta?.franjaHoraria ? String(venta.franjaHoraria) : null,
      tipo: venta?.tipo === 'sanguchitos' ? 'sanguchitos' : 'tienda',
      modoPago: venta?.modoPago === 'sena' || venta?.modoPago === 'total' || venta?.modoPago === 'sin_sena' ? venta.modoPago : null,
      montoSena: venta?.montoSena == null ? null : Number(venta.montoSena),
      fechaRetiro: venta?.fechaRetiro ? String(venta.fechaRetiro) : null,
      horaRetiro: venta?.horaRetiro ? String(venta.horaRetiro) : null,
      clienteTelefono: venta?.clienteTelefono ? String(venta.clienteTelefono) : null,
      pedidoRealId: venta?.pedidoRealId ? String(venta.pedidoRealId) : null,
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

      // Deteccion de pedidos entrantes (solo alerta sonora). La IMPRESION al
      // llegar la hace el widget flotante (TiendaVirtualOrdersFloating), que
      // esta montado en toda la app; asi imprime aunque esta pantalla este
      // cerrada y evitamos el ticket duplicado.
      const printed = printedVentaIdsRef.current;
      if (!autoPrintReadyRef.current) {
        // Primera carga real: marcamos lo existente como ya visto.
        normalized.forEach((venta: VentaRegistro) => printed.add(venta.id));
        autoPrintReadyRef.current = true;
      } else {
        const nuevos = normalized.filter(
          (venta: VentaRegistro) => !printed.has(venta.id) && venta.estado !== 'rechazada'
        );
        // No suena aca: el sonido lo dispara el widget flotante, que esta
        // montado en toda la app. Mismo criterio que la impresion, por la
        // misma razon — si sonaran los dos, en esta pantalla se escucharia
        // doble.
        nuevos.forEach((venta: VentaRegistro) => printed.add(venta.id));
      }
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
      setPromoForm({ nombre: '', descripcion: '', precio: '', fotoUrl: '' });
      setEditandoPromo(null);
      void loadPromos();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Error guardando promo.', 'error');
    } finally {
      setSavingPromo(false);
    }
  };

  // Reusa el mismo bucket/endpoint que las fotos de productos.
  const uploadPromoPhoto = async (file: File) => {
    setUploadingPromoPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/tienda-virtual/fotos/upload', { method: 'POST', body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(String(json?.error || 'No se pudo subir la imagen.'));
      setPromoForm((p) => ({ ...p, fotoUrl: String(json.url) }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al subir imagen.', 'error');
    } finally {
      setUploadingPromoPhoto(false);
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

  const fetchCatalogo = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      // En el refetch posterior a editar no colapsamos la lista: si se desmonta,
      // el documento se achica y el navegador manda el scroll al tope.
      if (!opts?.silent) setLoading(true);
      const { data, error } = await supabase
        .from('tienda_virtual_productos')
        .select('id, seccion, categoria, nombre, unidad_de_venta, descripcion, precio, foto_url, stock_don_bosco, stock_fanzolato, activo')
        .eq('activo', true)
        .order('orden', { ascending: true });

      if (error) throw error;

      const mapped: CatalogItem[] = (data || []).map((row: any) => ({
        id: String(row.id),
        seccion: String(row.seccion || ''),
        categoria: String(row.categoria || ''),
        nombre: String(row.nombre || ''),
        unidad_de_venta: row.unidad_de_venta ? String(row.unidad_de_venta) : null,
        descripcion: row.descripcion ? String(row.descripcion) : null,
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


  useEffect(() => {
    // Polling siempre activo para que la auto-impresion funcione en cualquier pestaña.
    const timer = window.setInterval(() => {
      void loadVentas();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadVentas]);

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
      // El ticket ya se imprimio al entrar el pedido; para reimprimir esta el boton manual.
      printedVentaIdsRef.current.add(updated.id);
      // Se confirma igual, pero el operador tiene que enterarse de que salio
      // mercaderia que el catalogo daba por agotada.
      const faltantes: string[] = Array.isArray(json.faltantes) ? json.faltantes : [];
      if (updated.tipo === 'sanguchitos') {
        showToast(
          json.codigo
            ? `Pedido aprobado. Quedó en cocina con el código ${json.codigo}.`
            : 'Pedido aprobado. Ya está en cocina.',
          'success'
        );
      } else if (faltantes.length > 0) {
        showToast(`Venta confirmada. Sin stock registrado: ${faltantes.join(', ')}.`, 'info');
      } else {
        showToast('Venta confirmada.', 'success');
      }
      await fetchCatalogo({ silent: true });
    } catch (error) {
      console.error('Error confirmando venta pendiente:', error);
      // El server manda el motivo real (stock insuficiente, medio de pago invalido...).
      // Tragarlo y mostrar un generico deja al operador sin saber que corregir.
      showToast(error instanceof Error ? error.message : 'No se pudo confirmar la venta.', 'error');
    } finally {
      setConfirmingVenta(false);
    }
  };

  const rechazarVenta = async () => {
    if (!selectedVenta) return;
    try {
      const response = await fetch('/api/tienda-virtual/orders/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: selectedVenta.id }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok) throw new Error(String(json?.error || 'No se pudo rechazar.'));
      const updated = normalizeVenta(json.order);
      setVentas((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
      setSelectedVenta(updated);
      showToast('Venta rechazada.', 'success');
    } catch (error) {
      console.error('Error rechazando venta:', error);
      showToast(error instanceof Error ? error.message : 'No se pudo rechazar la venta.', 'error');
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
    setNewDescripcion(item.descripcion ?? '');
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
    setNewDescripcion('');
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
    setNewDescripcion('');
    setSelectedPhotoUrl('');
    setImagenPreview(null);
  };

  const toggleDisponible = async (item: CatalogItem, branch: 'db' | 'fb') => {
    const colDB = 'stock_don_bosco';
    const colFB = 'stock_fanzolato';
    const currentDB = item.stockDonBosco;
    const currentFB = item.stockFanzolato;
    // disponible = stock > 0 o null (sin control); no disponible = 0
    const isDisponibleDB = currentDB == null || currentDB > 0;
    const isDisponibleFB = currentFB == null || currentFB > 0;
    const newDB = branch === 'db' ? (isDisponibleDB ? 0 : null) : currentDB;
    const newFB = branch === 'fb' ? (isDisponibleFB ? 0 : null) : currentFB;
    setSavingStockId(item.id);
    try {
      const { error } = await supabaseAny
        .from('tienda_virtual_productos')
        .update({ [colDB]: newDB, [colFB]: newFB })
        .eq('id', item.id);
      if (error) throw error;
      setCatalogo((prev) =>
        prev.map((p) => p.id === item.id ? { ...p, stockDonBosco: newDB, stockFanzolato: newFB } : p)
      );
    } catch {
      showToast('No se pudo actualizar la disponibilidad.', 'error');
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
            descripcion: newDescripcion.trim() || null,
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
            descripcion: newDescripcion.trim() || null,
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
      await fetchCatalogo({ silent: true });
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
      await fetchCatalogo({ silent: true });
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

  if (!canAccess) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-zinc-500">Acceso restringido.</p>
      </div>
    );
  }

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-5">
      <ToastContainer />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-brand dark:text-dark-accent" />
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">Tienda virtual</h1>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Catálogo de productos y ventas online.</p>
        </div>
        <div className="flex items-center gap-2">
          {isTiendaVirtual && (
            <Link
              href="/pedidos"
              className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Sandwich className="h-4 w-4" />
              Sanguchitos
            </Link>
          )}
          {canAccess && (
            <button
              type="button"
              onClick={() => setTab('configuracion')}
              className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Settings className="h-4 w-4" />
              Configuración
            </button>
          )}
          <Link
            href="/tienda-virtual"
            target="_blank"
            className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Eye className="h-4 w-4" />
            Ver tienda
          </Link>
          {isTiendaVirtual && (
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/40 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          )}
        </div>
      </header>

      {/* Tab bar — estilo stock tablet */}
      <div className="module-subnav flex flex-wrap">
        {[
          { id: 'catalogo' as const, label: 'Catálogo', icon: Package },
          { id: 'ventas' as const, label: 'Ventas', icon: ShoppingBag, badge: ventas.filter((v) => v.estado === 'pendiente_comprobante').length },
          // `hoyIsoLocal()` y no `toISOString()`: este último devuelve la fecha
          // en UTC y desde las 21 hs local ya contaba los pedidos de mañana.
          { id: 'agenda' as const, label: 'Agenda', icon: CalendarDays, badge: ventas.filter((v) => v.fechaPedido === hoyIsoLocal() && v.estado !== 'rechazada').length || undefined },
          ...(mostrarSanguchitos
            ? [{ id: 'sanguchitos' as const, label: 'Sanguchitos', icon: Sandwich, badge: contarConSaldoPendiente(ventas, pagosSanguchitos.pagos) }]
            : []),
          { id: 'promos' as const, label: 'Promos', icon: Tag },
        ].map((t) => {
          const Icon = t.icon;
          const isActive = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTab(t.id); if (t.id === 'ventas' || t.id === 'agenda' || t.id === 'sanguchitos') void loadVentas(); if (t.id === 'promos') void loadPromos(); }}
              className={`module-tab inline-flex items-center gap-1.5 ${isActive ? 'module-tab-active' : ''}`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.badge != null && t.badge > 0 && (
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    isActive ? 'bg-white text-brand' : 'bg-brand text-white'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <section className="rounded-xl border-2 border-zinc-300 bg-white p-4 shadow-md dark:border-zinc-600 dark:bg-zinc-900">
        {/* Búsqueda — solo en catálogo y ventas */}
        {(tab === 'catalogo' || tab === 'ventas') && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'ventas' ? 'Buscar por cliente...' : 'Buscar producto o categoría...'}
                className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-10 pr-3 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                    { label: 'Total', value: catalogo.length, color: 'text-zinc-900 dark:text-white' },
                    { label: 'Sin precio', value: catalogo.filter((p) => p.precio == null).length, color: 'text-amber-600 dark:text-amber-400' },
                    { label: 'Sin foto', value: catalogo.filter((p) => !p.imagenUrl).length, color: 'text-zinc-400 dark:text-zinc-500' },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center dark:border-zinc-700 dark:bg-zinc-800/40">
                      <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-zinc-400">{stat.label}</p>
                    </div>
                  ))}
                </div>
                {/* Acciones + toggle vista */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title="Vista grilla"
                      className={`rounded-l-lg p-1.5 transition ${viewMode === 'grid' ? 'bg-brand text-white' : 'text-zinc-500 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-800'}`}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="Vista lista"
                      className={`rounded-r-lg p-1.5 transition ${viewMode === 'list' ? 'bg-brand text-white' : 'text-zinc-500 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-800'}`}
                    >
                      <LayoutList className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={openNewModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-dark"
                  >
                    + Nuevo producto
                  </button>
                </div>
                {/* Sección tabs */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setSelectedSeccion(null); setSelectedCategoria(null); }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${!selectedSeccion ? 'bg-brand text-white shadow-sm' : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'}`}
                  >
                    Todas
                    <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${!selectedSeccion ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'}`}>{catalogo.length}</span>
                  </button>
                  {secciones.map((s) => {
                    const cnt = catalogo.filter((p) => p.seccion === s).length;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { setSelectedSeccion(s); setSelectedCategoria(null); }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${selectedSeccion === s ? 'bg-brand text-white shadow-sm' : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'}`}
                      >
                        {s}
                        <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${selectedSeccion === s ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'}`}>{cnt}</span>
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
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${!selectedCategoria ? 'bg-brand/15 text-brand dark:bg-brand/25' : 'border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'}`}
                    >
                      Todas
                    </button>
                    {categoriasDeLaSeccion.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedCategoria(c)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${selectedCategoria === c ? 'bg-brand/15 text-brand dark:bg-brand/25' : 'border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {loading ? (
              <p className="py-10 text-center text-sm text-zinc-500">Cargando catálogo...</p>
            ) : filteredCatalogo.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">No hay productos para mostrar.</p>
            ) : (
              <div className="mt-4 space-y-8">
                {Array.from(new Set(filteredCatalogo.map((p) => p.seccion))).map((seccion) => {
                  const productosDeSeccion = filteredCatalogo.filter((p) => p.seccion === seccion);
                  const categorias = Array.from(new Set(productosDeSeccion.map((p) => p.categoria)));
                  return (
                  <div key={seccion}>
                    <div className="mb-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-brand/10 px-2.5 py-1 text-xs font-bold tracking-[0.1em] text-brand dark:bg-brand/20">{seccion}</span>
                        <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
                      </div>
                    </div>
                    <div className="space-y-5">
                      {categorias.map((categoria) => (
                        <div key={categoria}>
                          <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-zinc-400 dark:text-zinc-500">{categoria}</p>
                          {viewMode === 'grid' ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                              {productosDeSeccion.filter((p) => p.categoria === categoria).map((item) => {
                                const renderStockToggles = (['db', 'fb'] as const).map((key) => {
                                  const sucursal = key === 'db' ? 'Don Bosco' : 'Yerba Buena';
                                  const storeKey = key === 'db' ? 'stockDonBosco' : 'stockFanzolato';
                                  const disponible = item[storeKey] == null || item[storeKey]! > 0;
                                  return (
                                    <button
                                      key={key}
                                      type="button"
                                      title={disponible ? `DISPONIBLE EN ${sucursal.toUpperCase()}` : `NO DISPONIBLE EN ${sucursal.toUpperCase()}`}
                                      disabled={savingStockId === item.id}
                                      onClick={() => void toggleDisponible(item, key)}
                                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                                        disponible
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-900/20 dark:text-emerald-400'
                                          : 'border-red-200 bg-red-50 text-red-600 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-400'
                                      }`}
                                    >
                                      <span className={`h-2 w-2 rounded-full ${disponible ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                      {disponible ? `DISPONIBLE EN ${sucursal.toUpperCase()}` : `NO DISPONIBLE EN ${sucursal.toUpperCase()}`}
                                    </button>
                                  );
                                });
                                return (
                                  <article
                                    key={item.id}
                                    className="group flex gap-3 rounded-xl border bg-white p-3 transition hover:border-zinc-300 dark:bg-zinc-800/60 dark:hover:border-zinc-600"
                                    style={{ borderColor: item.precio == null ? 'rgb(251 191 36 / 0.5)' : undefined }}
                                  >
                                    <div className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg ${item.imagenUrl ? 'border border-zinc-200 dark:border-zinc-700' : 'border-2 border-dashed border-zinc-200 dark:border-zinc-700'} bg-zinc-50 dark:bg-zinc-900`}>
                                      {item.imagenUrl ? (
                                        <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
                                      ) : (
                                        <div className="flex h-full items-center justify-center text-zinc-300 dark:text-zinc-600">
                                          <Store className="h-5 w-5" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-bold leading-tight text-zinc-900 dark:text-white">{item.nombre}</p>
                                      {item.unidad_de_venta && (
                                        <p className="truncate text-[11px] text-zinc-400">{item.unidad_de_venta}</p>
                                      )}
                                      <div className="mt-1">
                                        {item.precio != null ? (
                                          <span className="text-sm font-bold text-brand">{formatCurrency(item.precio)}</span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                                            Sin precio
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-2 space-y-1">
                                        <p className="text-[10px] font-semibold tracking-[0.06em] text-zinc-400">Disponibilidad</p>
                                        <div className="flex flex-wrap gap-1">{renderStockToggles}</div>
                                        {savingStockId === item.id && <span className="text-[10px] text-zinc-400">Guardando...</span>}
                                      </div>
                                      <div className="mt-2 flex gap-1.5">
                                        <button type="button" onClick={() => openEditModal(item)} className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                                          <Pencil className="h-3 w-3" />Editar
                                        </button>
                                        <button type="button" onClick={() => void eliminarProducto(item)} disabled={deletingId === item.id} className="inline-flex items-center gap-1 rounded-md border border-rose-100 bg-white px-2 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900/50 dark:bg-zinc-900 dark:text-rose-400">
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
                            <div className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-700 dark:border-zinc-700 dark:bg-zinc-900">
                              {productosDeSeccion.filter((p) => p.categoria === categoria).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center gap-3 px-3 py-2.5"
                                  style={{ borderLeftWidth: item.precio == null ? 3 : 0, borderLeftColor: 'rgb(251 191 36)' }}
                                >
                                  {/* Imagen */}
                                  <div className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg ${item.imagenUrl ? 'border border-zinc-200 dark:border-zinc-700' : 'border-2 border-dashed border-zinc-200 dark:border-zinc-700'} bg-zinc-50 dark:bg-zinc-800`}>
                                    {item.imagenUrl ? (
                                      <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-zinc-300 dark:text-zinc-600">
                                        <Store className="h-4 w-4" />
                                      </div>
                                    )}
                                  </div>
                                  {/* Nombre y precio */}
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">{item.nombre}</p>
                                    <div className="flex items-center gap-2">
                                      {item.precio != null ? (
                                        <span className="text-sm font-bold text-brand">{formatCurrency(item.precio)}</span>
                                      ) : (
                                        <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">Sin precio</span>
                                      )}
                                      {item.unidad_de_venta && (
                                        <span className="truncate text-[11px] text-zinc-400">{item.unidad_de_venta}</span>
                                      )}
                                    </div>
                                  </div>
                                  {/* Disponibilidad */}
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {(['db', 'fb'] as const).map((key) => {
                                      const sucursal = key === 'db' ? 'Don Bosco' : 'Yerba Buena';
                                      const storeKey = key === 'db' ? 'stockDonBosco' : 'stockFanzolato';
                                      const disponible = item[storeKey] == null || item[storeKey]! > 0;
                                      return (
                                        <button
                                          key={key}
                                          type="button"
                                          title={disponible ? `DISPONIBLE EN ${sucursal.toUpperCase()}` : `NO DISPONIBLE EN ${sucursal.toUpperCase()}`}
                                          disabled={savingStockId === item.id}
                                          onClick={() => void toggleDisponible(item, key)}
                                          className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                                            disponible
                                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-900/20 dark:text-emerald-400'
                                              : 'border-red-200 bg-red-50 text-red-600 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-400'
                                          }`}
                                        >
                                          <span className={`h-2 w-2 rounded-full ${disponible ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                          {disponible ? `DISPONIBLE EN ${sucursal.toUpperCase()}` : `NO DISPONIBLE EN ${sucursal.toUpperCase()}`}
                                        </button>
                                      );
                                    })}
                                    {savingStockId === item.id && <span className="text-[10px] text-zinc-400">...</span>}
                                  </div>
                                  {/* Acciones */}
                                  <div className="flex shrink-0 gap-1">
                                    <button type="button" onClick={() => openEditModal(item)} className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800" title="Editar">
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
                <div key={stat.label} className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center dark:border-zinc-700 dark:bg-zinc-800/40">
                  <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-zinc-400">{stat.label}</p>
                </div>
              ))}
            </div>
            {ventas.length === 0 ? (
              <p className="mt-6 py-10 text-center text-sm text-zinc-500">No hay ventas registradas aun.</p>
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
                    ? venta.medioPago === 'efectivo' || (venta.tipo === 'sanguchitos' && venta.modoPago === 'sin_sena')
                      ? { label: venta.tipo === 'sanguchitos' ? 'Por aprobar' : 'Pendiente', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
                      : { label: 'Sin comprobante', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
                    : { label: 'Rechazada', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
                  return (
                    <div
                      key={venta.id}
                      className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-2 py-2 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/60"
                    >
                      <button
                        type="button"
                        onClick={() => openVentaDetail(venta)}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-800"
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
                          <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                            {venta.clienteNombre || 'Sin nombre'}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="flex items-center gap-1 text-xs text-zinc-400">
                              <Clock className="h-3 w-3" />{fechaLabel}
                            </span>
                            <span className="text-xs text-zinc-400">·</span>
                            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                              {venta.totalUnidades} {venta.totalUnidades === 1 ? 'producto' : 'productos'}
                            </span>
                            <span className="text-xs text-zinc-400">·</span>
                            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                              {venta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                            </span>
                            {venta.modalidadEntrega === 'delivery' && (
                              <>
                                <span className="text-xs text-zinc-400">·</span>
                                <span className="text-xs font-semibold text-blue-500">Delivery</span>
                              </>
                            )}
                            {venta.tipo === 'sanguchitos' && (
                              <>
                                <span className="text-xs text-zinc-400">·</span>
                                <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">Sanguchitos</span>
                                {venta.fechaRetiro && (
                                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                                    Retiro {formatearFechaAR(venta.fechaRetiro)}
                                    {venta.horaRetiro ? ` · ${formatHoraRetiroDisplay(venta.horaRetiro)}` : ''}
                                  </span>
                                )}
                                {venta.modoPago && (
                                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                                    · {etiquetaModoPago(venta.modoPago)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        {/* Estado + monto */}
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <p className="text-sm font-bold text-brand">
                            {formatCurrency(Number(venta.total || 0) + Number(venta.costoEnvio || 0))}
                          </p>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] ${estadoConfig.cls}`}>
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
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setVentaToDelete(venta)}
                          disabled={deletingVentaId === venta.id}
                          title="Eliminar"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-100 bg-white text-rose-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60 dark:border-rose-900/40 dark:bg-zinc-900 dark:text-rose-400 dark:hover:bg-rose-900/20"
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

        {tab === 'sanguchitos' && (
          <div className="mt-1">
            <SanguchitosCobros
              ordenes={ventas}
              pagos={pagosSanguchitos.pagos}
              cargandoPagos={pagosSanguchitos.cargando}
              errorPagos={pagosSanguchitos.error}
              onRecargar={() => { void loadVentas(); void pagosSanguchitos.recargar(); }}
              aliasTransferencia={transferAliasGuardado}
              onCopiado={(mensaje, tipo) => showToast(mensaje, tipo)}
            />
          </div>
        )}

        {tab === 'agenda' && (() => {
          const hoyStr = hoyIsoLocal();

          // Un rechazado no se prepara: la agenda es "qué tengo que hacer".
          // Sigue visible en la pestaña Ventas.
          const agendables = ventas.filter((v) => v.estado !== 'rechazada');

          const delDia = agendables
            .filter((v) => v.fechaPedido === agendaDia)
            // Lo que requiere acción tuya va primero.
            .sort((a, b) => {
              const peso = (e: string) => (e === 'pendiente_comprobante' ? 0 : 1);
              return peso(a.estado) - peso(b.estado);
            });

          // Se agrupa por franja y no por modalidad: el día se prepara por
          // tanda horaria, y dentro de cada tanda da igual si es retiro o
          // envío. La modalidad pasó a ser un ícono en cada fila.
          const grupos = agruparPorFranja(delDia, (v) => v.franjaHoraria);
          const pedidosSinFecha = agendables.filter((v) => !v.fechaPedido);

          // Tira de 7 días desde hoy. Cuenta lo mismo que muestra la lista, así
          // el número del día coincide con lo que ves al entrar.
          const tira = Array.from({ length: 7 }, (_, i) => {
            const iso = sumarDias(hoyStr, i);
            return {
              iso,
              total: agendables.filter((v) => v.fechaPedido === iso).length,
              urgencia: nivelUrgencia(i),
            };
          });

          // Todos los pedidos de la lista comparten `agendaDia`, así que la
          // urgencia se calcula una vez y no por fila.
          const urgenciaDia = nivelUrgencia(diferenciaDias(hoyStr, agendaDia));

          const renderPedido = (venta: VentaRegistro) => {
            const estadoConfig = venta.estado === 'confirmada'
              ? { label: 'Confirmada', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' }
              : { label: 'Pendiente', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
            return (
              <div key={venta.id} className="flex items-stretch gap-3 overflow-hidden rounded-xl border border-zinc-200 bg-white pr-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/60">
                {/* Barra de urgencia: mismo código de color que la tira de días. */}
                <div className={`w-1.5 shrink-0 ${urgenciaDia.barra}`} aria-hidden="true" />
                <div className="min-w-0 flex-1 py-2.5">
                  <p className="font-bold text-zinc-900 dark:text-white">{venta.clienteNombre || 'Sin nombre'}</p>
                  <p className="text-xs text-zinc-500">
                    {venta.modalidadEntrega === 'delivery' ? '🛵' : '🏪'} {venta.totalUnidades} u. ·{' '}
                    {venta.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                    {venta.modalidadEntrega === 'delivery' && venta.direccionEntrega ? ` · ${venta.direccionEntrega}` : ''}
                  </p>
                  {venta.nota && <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">📝 {venta.nota}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end justify-center gap-1 py-2.5">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${estadoConfig.cls}`}>{estadoConfig.label}</span>
                  <button type="button" onClick={() => openVentaDetail(venta)} className="text-xs font-semibold text-brand hover:underline">Ver detalle</button>
                </div>
              </div>
            );
          };

          const renderGrupo = (titulo: string, lista: VentaRegistro[], unidades?: number) =>
            lista.length === 0 ? null : (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 border-b border-zinc-200 pb-1 dark:border-zinc-700">
                  <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{titulo}</p>
                  <p className="shrink-0 text-xs text-zinc-400">
                    {lista.length} pedido{lista.length === 1 ? '' : 's'}
                    {/* Las unidades son lo que realmente hay que producir: dos
                        pedidos pueden ser 2 sandwiches o 200. */}
                    {unidades != null && ` · ${unidades} u.`}
                  </p>
                </div>
                {lista.map(renderPedido)}
              </div>
            );

          return (
            <div className="mt-4 space-y-4">
              {/* Navegador de días */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                <button
                  type="button"
                  onClick={() => setAgendaDia((d) => sumarDias(d, -1))}
                  className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  aria-label="Día anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0 text-center">
                  <p className="flex items-center justify-center gap-1.5 truncate text-sm font-bold capitalize text-zinc-900 dark:text-white">
                    {/* El punto repite el código de color de la tira, para que
                        al navegar sepas dónde estás parado sin volver a mirarla. */}
                    <span className={`h-2 w-2 shrink-0 rounded-full ${urgenciaDia.solido}`} aria-hidden="true" />
                    {etiquetaDiaLarga(agendaDia)}
                  </p>
                  {/* Antes acá iba "Horario de entrega: 9 a 13 hs", porque la
                      ventana era una sola para todos. Ahora cada pedido trae la
                      suya y el horario vive en el encabezado de cada grupo. */}
                  <p className="text-[11px] text-zinc-400">
                    {soloManana(agendaDia, feriadosAgenda) ? 'Solo entregas de mañana' : 'Mañana y tarde'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {agendaDia !== hoyStr && (
                    <button
                      type="button"
                      onClick={() => setAgendaDia(hoyStr)}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-brand transition-colors hover:bg-brand/10"
                    >
                      Hoy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAgendaDia((d) => sumarDias(d, 1))}
                    className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-700"
                    aria-label="Día siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Tira de próximos 7 días: para ver de un vistazo qué día se llena */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {tira.map((d) => {
                  const activo = d.iso === agendaDia;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setAgendaDia(d.iso)}
                      className={`relative flex shrink-0 flex-col items-center rounded-xl border px-3 pb-2 pt-2.5 transition-colors ${activo
                        ? 'border-brand bg-brand/10'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/60 dark:hover:bg-zinc-700/60'
                        }`}
                      title={`${d.urgencia.etiqueta} · ${d.total} pedido${d.total === 1 ? '' : 's'}`}
                    >
                      {/* Franja superior de urgencia. Solo tiene sentido si el
                          día tiene pedidos: sin nada que preparar, no urge. */}
                      <span
                        className={`absolute inset-x-2 top-0 h-1 rounded-b ${d.total > 0 ? d.urgencia.solido : 'bg-transparent'}`}
                        aria-hidden="true"
                      />
                      <span className={`text-[10px] font-semibold capitalize ${activo ? 'text-brand' : 'text-zinc-500'}`}>
                        {etiquetaDiaCorta(d.iso)}
                      </span>
                      <span className={`text-lg font-bold leading-none ${d.total > 0 ? d.urgencia.texto : 'text-zinc-500 opacity-30'}`}>
                        {d.total}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* KPIs del día elegido */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Pedidos', lista: delDia },
                  { label: 'Pendientes', lista: delDia.filter((v) => v.estado === 'pendiente_comprobante') },
                  { label: 'Confirmados', lista: delDia.filter((v) => v.estado === 'confirmada') },
                ].map((stat) => (
                  <button
                    key={stat.label}
                    type="button"
                    // En cero no hay nada que abrir: el boton se apaga en vez de
                    // ofrecer un modal vacio.
                    disabled={stat.lista.length === 0}
                    onClick={() => setAgendaModal({ titulo: stat.label, lista: stat.lista })}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2 py-3 text-center transition-colors hover:border-brand hover:bg-brand/5 disabled:cursor-default disabled:opacity-50 disabled:hover:border-zinc-200 disabled:hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/40 dark:disabled:hover:border-zinc-700"
                  >
                    <p className="text-2xl font-bold text-zinc-900 dark:text-white">{stat.lista.length}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-zinc-400">{stat.label}</p>
                  </button>
                ))}
              </div>

              {delDia.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">No hay pedidos para este día.</p>
              ) : (
                grupos.map(({ franja, items }) =>
                  renderGrupo(
                    franja ? `🕘 ${franja.label}` : 'Sin horario',
                    items,
                    items.reduce((acc, v) => acc + (v.totalUnidades || 0), 0)
                  )
                )
              )}

              {pedidosSinFecha.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-zinc-400">Sin fecha asignada ({pedidosSinFecha.length})</p>
                  {pedidosSinFecha.map((venta) => (
                    <div key={venta.id} className="flex items-center gap-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/30">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">{venta.clienteNombre || 'Sin nombre'}</p>
                        <p className="text-xs text-zinc-400">{venta.modalidadEntrega === 'delivery' ? '🛵 Delivery' : '🏪 Retiro'}</p>
                      </div>
                      <button type="button" onClick={() => openVentaDetail(venta)} className="text-xs font-semibold text-brand hover:underline">Ver</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {tab === 'promos' && (
          <div className="mt-4 space-y-6">
            {/* Formulario */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/40">
              <h3 className="mb-4 text-sm font-bold text-zinc-700 dark:text-zinc-200">
                {editandoPromo ? 'Editar promo' : 'Nueva promo'}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Nombre</label>
                  <input
                    type="text"
                    value={promoForm.nombre}
                    onChange={(e) => setPromoForm((p) => ({ ...p, nombre: e.target.value }))}
                    placeholder="ej: Combo Vuelta al Cole"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Productos incluidos</label>
                  <textarea
                    value={promoForm.descripcion}
                    onChange={(e) => setPromoForm((p) => ({ ...p, descripcion: e.target.value }))}
                    placeholder="ej: medio kg de pan + 10 tortillas"
                    rows={2}
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Imagen</label>
                  <div className="flex items-center gap-3">
                    <div className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg ${promoForm.fotoUrl ? 'border border-zinc-200 dark:border-zinc-700' : 'border-2 border-dashed border-zinc-200 dark:border-zinc-700'} bg-white dark:bg-zinc-900`}>
                      {promoForm.fotoUrl ? (
                        <img src={promoForm.fotoUrl} alt="Imagen de la promo" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-300 dark:text-zinc-600">
                          <Tag className="h-7 w-7" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col items-start gap-1.5">
                      <label className={`inline-flex cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition ${uploadingPromoPhoto ? 'cursor-not-allowed border-zinc-300 bg-zinc-100 text-zinc-400 opacity-60' : 'border-brand bg-brand text-white hover:bg-brand/90'}`}>
                        {uploadingPromoPhoto ? 'Subiendo...' : promoForm.fotoUrl ? 'Cambiar imagen' : '+ Subir imagen'}
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          disabled={uploadingPromoPhoto}
                          onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadPromoPhoto(file); e.target.value = ''; }}
                        />
                      </label>
                      {promoForm.fotoUrl && (
                        <button
                          type="button"
                          onClick={() => setPromoForm((p) => ({ ...p, fotoUrl: '' }))}
                          className="text-xs font-semibold text-zinc-500 hover:text-rose-600 dark:text-zinc-400"
                        >
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Precio</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={promoForm.precio}
                      onChange={(e) => setPromoForm((p) => ({ ...p, precio: e.target.value.replace(/\D/g, '') }))}
                      placeholder="3500"
                      className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-6 pr-3 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => void savePromo()}
                    disabled={savingPromo}
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand/90 disabled:opacity-60"
                  >
                    {savingPromo ? 'Guardando...' : editandoPromo ? 'Actualizar' : 'Agregar promo'}
                  </button>
                  {editandoPromo && (
                    <button
                      type="button"
                      onClick={() => { setEditandoPromo(null); setPromoForm({ nombre: '', descripcion: '', precio: '', fotoUrl: '' }); }}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Lista de promos */}
            {loadingPromos ? (
              <p className="text-center text-sm text-zinc-500">Cargando promos...</p>
            ) : promos.length === 0 ? (
              <p className="text-center text-sm text-zinc-500">No hay promos todavía. Creá la primera arriba.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {promos.map((promo) => (
                  <div
                    key={promo.id}
                    className={`rounded-xl border-2 p-4 transition ${promo.activo ? 'border-brand/30 bg-amber-50/60 dark:bg-amber-900/10' : 'border-zinc-200 bg-zinc-50 opacity-60 dark:border-zinc-700 dark:bg-zinc-800/30'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg ${promo.foto_url ? 'border border-zinc-200 dark:border-zinc-700' : 'border-2 border-dashed border-zinc-200 dark:border-zinc-700'} bg-white dark:bg-zinc-900`}>
                        {promo.foto_url ? (
                          <img src={promo.foto_url} alt={promo.nombre} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-zinc-300 dark:text-zinc-600">
                            <Tag className="h-6 w-6" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-zinc-900 dark:text-white">{promo.nombre}</p>
                        {promo.descripcion && (
                          <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">{promo.descripcion}</p>
                        )}
                        <p className="mt-2 text-lg font-bold text-brand">
                          ${Number(promo.precio).toLocaleString('es-AR')}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => togglePromoActivo(promo)}
                          className={`rounded-lg px-2 py-1 text-xs font-bold transition ${promo.activo ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-zinc-200 text-zinc-500 hover:bg-zinc-300'}`}
                        >
                          {promo.activo ? 'Activa' : 'Inactiva'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditandoPromo(promo); setPromoForm({ nombre: promo.nombre, descripcion: promo.descripcion, precio: String(promo.precio), fotoUrl: promo.foto_url || '' }); }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-brand dark:hover:bg-zinc-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePromo(promo.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30"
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

        {tab === 'configuracion' && canAccess && (
          <div className="mt-4 space-y-6">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/40">
              <h3 className="mb-4 text-sm font-bold text-zinc-700 dark:text-zinc-200">Estado de la tienda</h3>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={storeEnabled}
                  onClick={() => void toggleStoreEnabled()}
                  disabled={savingStoreEnabled}
                  className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition disabled:opacity-60 ${
                    storeEnabled ? 'bg-brand' : 'bg-zinc-300 dark:bg-zinc-600'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      storeEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className={`text-sm font-semibold ${storeEnabled ? 'text-green-600 dark:text-green-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  {storeEnabled ? 'Encendida — los clientes pueden comprar' : 'Apagada — la tienda muestra "cerrada" a los clientes'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/40">
              <h3 className="mb-4 text-sm font-bold text-zinc-700 dark:text-zinc-200">Costo de envío</h3>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Delivery:</span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatThousands(deliveryCostInput)}
                    onChange={(e) => setDeliveryCostInput(e.target.value.replace(/\D/g, ''))}
                    className="w-32 rounded-md border border-zinc-200 bg-white py-1.5 pl-6 pr-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    aria-label="Costo de envio para delivery"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveDeliveryCost()}
                  disabled={savingDeliveryCost}
                  className="inline-flex h-8 items-center rounded-md bg-brand px-3 text-xs font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
                >
                  {savingDeliveryCost ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/40">
              <h3 className="mb-4 text-sm font-bold text-zinc-700 dark:text-zinc-200">Datos de contacto y pago</h3>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Celular WhatsApp</label>
                  <input
                    type="text"
                    value={whatsappPhoneInput}
                    onChange={(e) => setWhatsappPhoneInput(e.target.value)}
                    placeholder="+543812011518"
                    className="w-48 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Alias de transferencia</label>
                  <input
                    type="text"
                    value={transferAliasInput}
                    onChange={(e) => setTransferAliasInput(e.target.value.toUpperCase())}
                    placeholder="DELICIAS.TIENDA"
                    className="w-48 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveContact()}
                  disabled={savingContact}
                  className="inline-flex h-9 items-center rounded-md bg-brand px-3 text-xs font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
                >
                  {savingContact ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {agendaModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setAgendaModal(null)}
          >
            <div
              className="flex w-full max-w-lg flex-col rounded-md border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              style={{ maxHeight: '85vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
                <div>
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                    {agendaModal.titulo} ({agendaModal.lista.length})
                  </h3>
                  <p className="text-xs capitalize text-zinc-500">{etiquetaDiaLarga(agendaDia)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAgendaModal(null)}
                  className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
                {agendaModal.lista.map((venta) => (
                  <button
                    key={venta.id}
                    type="button"
                    // Se cierra este modal antes de abrir el detalle: dos modales
                    // apilados dejan al usuario sin saber que cierra el Escape.
                    onClick={() => { setAgendaModal(null); openVentaDetail(venta); }}
                    className="flex w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-brand hover:bg-brand/5 dark:border-zinc-700 dark:bg-zinc-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-zinc-900 dark:text-white">{venta.clienteNombre || 'Sin nombre'}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {venta.modalidadEntrega === 'delivery' ? '🛵 Delivery' : '🏪 Retiro'} · {venta.totalUnidades} u.
                        {venta.modalidadEntrega === 'delivery' && venta.direccionEntrega ? ` · ${venta.direccionEntrega}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${venta.estado === 'confirmada'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>
                      {venta.estado === 'confirmada' ? 'Confirmada' : 'Pendiente'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {selectedVenta && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setSelectedVenta(null)}
          >
            <div
              className="flex w-full max-w-4xl flex-col rounded-md border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              style={{ maxHeight: '90vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
                <div>
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                    {selectedVenta.clienteNombre || 'Sin nombre'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {new Date(selectedVenta.createdAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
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
                    className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid gap-3">
                <div>
                  {/* Info del pedido */}
                  <div className="mb-3 space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-800/60">
                    {[
                      { label: 'Sucursal', value: SUCURSAL_LABELS[selectedVenta.sucursal || 'fanzolato'] },
                      { label: 'Modalidad', value: selectedVenta.modalidadEntrega === 'delivery' ? '🛵 Delivery' : '🏪 Retiro por local' },
                      { label: 'Medio de pago', value: selectedVenta.medioPago === 'efectivo' ? '💵 Efectivo' : '🏦 Transferencia' },
                      ...(selectedVenta.tipo === 'sanguchitos'
                        ? [
                            { label: 'Tipo', value: 'Sanguchitos' },
                            ...(selectedVenta.fechaRetiro
                              ? [{
                                  label: 'Retiro',
                                  value: `${formatearFechaAR(selectedVenta.fechaRetiro)}${selectedVenta.horaRetiro ? ` · ${formatHoraRetiroDisplay(selectedVenta.horaRetiro)}` : ''}`,
                                }]
                              : []),
                            ...(selectedVenta.modoPago
                              ? (() => {
                                  const montos = calcularMontos(selectedVenta.total, selectedVenta.modoPago);
                                  return [
                                    { label: 'Modo de pago', value: etiquetaModoPago(selectedVenta.modoPago) },
                                    { label: 'A transferir', value: formatCurrency(montos.sena) },
                                    { label: 'Saldo al retirar', value: formatCurrency(montos.saldo) },
                                  ];
                                })()
                              : []),
                          ]
                        : []),
                      ...(selectedVenta.fechaPedido && selectedVenta.tipo !== 'sanguchitos' ? [{ label: 'Fecha envio/retiro', value: `${new Date(selectedVenta.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}${labelFranja(selectedVenta.franjaHoraria) ? ` · ${labelFranja(selectedVenta.franjaHoraria)}` : ''}` }] : []),
                      { label: 'ID', value: selectedVenta.id.toUpperCase() },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex items-baseline gap-2">
                        <span className="shrink-0 font-bold text-zinc-400">{label}:</span>
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{value}</span>
                      </div>
                    ))}
                    {selectedVenta.modalidadEntrega === 'delivery' && selectedVenta.direccionEntrega && (
                      <div className="flex items-baseline gap-2">
                        <span className="shrink-0 font-bold text-zinc-400">Dirección:</span>
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{selectedVenta.direccionEntrega}</span>
                      </div>
                    )}
                  </div>
                  {selectedVenta.nota && (
                    <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-800/40 dark:bg-amber-900/20">
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">📝 Nota del cliente</p>
                      <p className="mt-0.5 text-sm text-amber-900 dark:text-amber-200">{selectedVenta.nota}</p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {selectedVenta.items.map((item, index) => (
                      <div
                        key={`${item.id}-${index}`}
                        className="flex items-center justify-between rounded-lg border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
                      >
                        <div className="min-w-0 flex-1">
                          {/* La categoría dice QUE es ("Pebetes"); el nombre del
                              catálogo suele ser solo el sabor. */}
                          {prefijoCategoria(item.nombre, item.categoria) && (
                            <p className="text-[10px] font-bold uppercase tracking-wide text-brand">
                              {prefijoCategoria(item.nombre, item.categoria)}
                            </p>
                          )}
                          {(() => {
                            const colonIdx = item.nombre.indexOf(': ');
                            if (colonIdx > -1) {
                              const header = item.nombre.slice(0, colonIdx);
                              const detalles = item.nombre.slice(colonIdx + 2).split(' | ');
                              return (
                                <>
                                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">{header}</p>
                                  <div className="mt-0.5 space-y-0.5">
                                    {detalles.map((d, i) => (
                                      <p key={i} className="text-xs text-zinc-500 dark:text-zinc-400">{d}</p>
                                    ))}
                                  </div>
                                </>
                              );
                            }
                            return <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.nombre}</p>;
                          })()}
                          <p className="mt-0.5 text-[11px] text-zinc-400">{item.cantidad} x {formatCurrency(item.precio)}</p>
                        </div>
                        <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{formatCurrency(item.subtotal)}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Total productos</span>
                      <span className="text-sm font-bold text-zinc-900 dark:text-white">{selectedVenta.totalUnidades}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Total</span>
                      <span className="text-base font-bold text-zinc-900 dark:text-white">
                        {formatCurrency(Number(selectedVenta.total || 0) + Number(selectedVenta.costoEnvio || 0))}
                      </span>
                    </div>
                    {Number(selectedVenta.costoEnvio || 0) > 0 && (
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Incluye envio</span>
                        <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200">
                          {formatCurrency(Number(selectedVenta.costoEnvio || 0))}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  {selectedVenta.estado === 'pendiente_comprobante' && (
                    <button
                      type="button"
                      disabled={confirmingVenta}
                      onClick={() => void confirmarVentaPendiente()}
                      className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {selectedVenta.tipo === 'sanguchitos'
                        ? confirmingVenta
                          ? 'Aprobando...'
                          : etiquetaBotonConfirmar(selectedVenta)
                        : confirmingVenta
                          ? 'Confirmando...'
                          : 'Confirmar venta'}
                    </button>
                  )}

                  {selectedVenta.estado === 'confirmada' && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900/40 dark:bg-emerald-900/20">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {selectedVenta.tipo === 'sanguchitos'
                          ? 'Pedido aprobado'
                          : selectedVenta.medioPago === 'efectivo' ? 'Venta confirmada manualmente' : 'Comprobante validado'}
                      </p>
                      <p className="text-emerald-700/90 dark:text-emerald-300/90">
                        {selectedVenta.tipo === 'sanguchitos'
                          ? 'El pedido ya está en cocina (Pedidos).'
                          : selectedVenta.medioPago === 'efectivo'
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

                  {selectedVenta.estado !== 'rechazada' && (
                    <button
                      type="button"
                      onClick={() => setVentaToReject(true)}
                      className="mt-2 w-full rounded-lg border border-rose-200 bg-rose-50 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/30"
                    >
                      Rechazar venta
                    </button>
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

      <ConfirmationModal
        isOpen={ventaToReject}
        onClose={() => setVentaToReject(false)}
        onConfirm={() => { setVentaToReject(false); void rechazarVenta(); }}
        title="Rechazar venta"
        message={`¿Seguro que querés rechazar la venta de ${selectedVenta?.clienteNombre || 'este cliente'}?`}
        confirmText="Rechazar"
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
              className="w-full max-w-lg rounded-md border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-zinc-900 dark:text-white">{editando ? 'Editar producto' : 'Nuevo producto'}</h3>
                  {editando && (
                    <p className="mt-0.5 text-sm text-zinc-500">{editando.seccion} · {editando.categoria}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={submitProducto} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Nombre</label>
                  <input
                    type="text"
                    required
                    value={editNombre}
                    onChange={(e) => setEditNombre(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Sección <span className="text-rose-500">*</span></label>
                    <select
                      required
                      value={newSeccion}
                      onChange={(e) => setNewSeccion(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="">Seleccionar...</option>
                      {secciones.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Categoría <span className="text-rose-500">*</span></label>
                    <input
                      type="text"
                      required
                      list="categorias-list"
                      value={newCategoria}
                      onChange={(e) => setNewCategoria(e.target.value)}
                      placeholder="Ej: PAN, FACTURAS..."
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                    <datalist id="categorias-list">
                      {Array.from(new Set(catalogo.filter((p) => !newSeccion || p.seccion === newSeccion).map((p) => p.categoria))).map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Unidad de venta</label>
                  <input
                    type="text"
                    value={newUnidadDeVenta}
                    onChange={(e) => setNewUnidadDeVenta(e.target.value)}
                    placeholder="Ej: Unidad, Medio kilo, Docena..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Descripción</label>
                  <textarea
                    value={newDescripcion}
                    onChange={(e) => setNewDescripcion(e.target.value)}
                    rows={3}
                    placeholder="Se muestra al tocar el producto en la tienda. Ej: pan de miga fresco, ideal para sandwiches de triple."
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Precio</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-500">$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Dejar vacío si no tiene precio"
                      value={formatThousands(precio)}
                      onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-7 pr-3 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">Imagen</label>
                  <div className="flex items-center gap-4">
                    {selectedPhotoUrl ? (
                      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700">
                        <img src={selectedPhotoUrl} alt="Imagen del producto" className="h-full w-full object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 text-zinc-400 dark:border-zinc-600 dark:bg-zinc-800">
                        <Store className="h-8 w-8" />
                      </div>
                    )}
                    <div className="flex flex-col gap-2">
                      <label className={`inline-flex cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition ${uploadingPhoto ? 'cursor-not-allowed border-zinc-300 bg-zinc-100 text-zinc-400 opacity-60' : 'border-brand bg-brand text-white hover:bg-brand-dark'}`}>
                        {uploadingPhoto ? 'Subiendo...' : selectedPhotoUrl ? 'Cambiar imagen' : '+ Subir imagen'}
                        <input type="file" accept="image/*" className="sr-only" disabled={uploadingPhoto} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadPhoto(file); e.target.value = ''; }} />
                      </label>
                      {selectedPhotoUrl && (
                        <button type="button" onClick={() => { setSelectedPhotoUrl(''); setImagenPreview(null); }} className="text-xs font-semibold text-zinc-500 hover:text-rose-600 dark:text-zinc-400">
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
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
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
              className="w-full max-w-xl rounded-md border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-white">Presentaciones</h3>
                  <p className="text-xs text-zinc-500">{presentacionesModalProduct.nombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setPresentacionesModalProduct(null); resetPresentacionForm(); }}
                  className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Lista de presentaciones existentes */}
              <div className="mb-4 space-y-2">
                {loadingPresentaciones ? (
                  <p className="py-4 text-center text-sm text-zinc-500">Cargando...</p>
                ) : presentaciones.length === 0 ? (
                  <p className="py-4 text-center text-sm text-zinc-400">Sin presentaciones aún.</p>
                ) : (
                  presentaciones.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-800 dark:text-white">{p.nombre}</p>
                        <p className="text-xs text-zinc-500">
                          {p.cantidad != null ? `${p.cantidad} ` : ''}{p.unidad_medida || ''}{p.cantidad != null || p.unidad_medida ? ' · ' : ''}{formatCurrency(p.precio)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2 ml-3">
                        <button
                          type="button"
                          onClick={() => startEditPresentacion(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void eliminarPresentacion(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-300"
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
                <p className="mb-3 text-xs font-semibold tracking-[0.08em] text-indigo-600 dark:text-indigo-400">
                  {editingPresentacion ? 'Editar presentación' : 'Nueva presentación'}
                </p>
                <form onSubmit={(e) => void submitPresentacion(e)} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">Nombre *</label>
                    <input
                      required
                      placeholder="Ej: Unidad, Paquete x6, Por kilo"
                      value={pNombre}
                      onChange={(e) => setPNombre(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">Cantidad</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Ej: 250, 0.5, 6"
                        value={pCantidad}
                        onChange={(e) => setPCantidad(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">Unidad de medida</label>
                      <input
                        placeholder="Ej: gramos, kg, unidades"
                        value={pUnidad}
                        onChange={(e) => setPUnidad(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">Precio *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Ej: 2300"
                      value={pPrecio}
                      onChange={(e) => setPPrecio(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    {editingPresentacion && (
                      <button
                        type="button"
                        onClick={resetPresentacionForm}
                        className="rounded-lg px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingPresentacion}
                      className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-dark dark:text-zinc-950 disabled:opacity-60"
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
