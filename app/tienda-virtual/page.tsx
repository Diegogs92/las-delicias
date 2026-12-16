'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Bike, Check, Clock, Gift, Landmark, LoaderCircle, MapPin, MessageCircle, Minus, Plus, Search, Store, Sun, Sunset, Tag, TreePine, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import Hoja from '@/components/tiendaVirtual/Hoja';
import { Chip, ControlCantidad, Opcion } from '@/components/tiendaVirtual/Controles';
import { esSeccionFiestas, ordenarSecciones } from '@/lib/tiendaVirtual/seccionesFiestas';
import { BarraCarrito, CarritoVacio, FilaCarrito, PieCarrito } from '@/components/tiendaVirtual/Carrito';
import { Aviso, EsqueletoCatalogo, EstadoCentral, Paso } from '@/components/tiendaVirtual/Piezas';
import { BannerPromos, BannerSanguchitos } from '@/components/tiendaVirtual/Banners';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';
import { generateSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { VARIEDADES_CATEGORIZADAS } from '@/lib/variedades';
import { TIPOS_PAN } from '@/lib/pedidos/form-constants';
import { hoyIsoLocal, horaAhoraLocal, sumarDias } from '@/lib/fechas';
import {
  CIERRE_PEDIDOS_HORA,
  FRANJAS,
  cierreAplicaA,
  franjasDisponibles,
  horarioDeEntregaCompleto,
  labelFranja,
  porTurno,
  soloManana,
  type ModalidadEntrega,
} from '@/lib/tiendaVirtual/franjas';
import { fetchFeriados } from '@/lib/tiendaVirtual/feriados';
import { etiquetaSugerencia, filtrarSugerencias, type SugerenciaNominatim } from '@/lib/tiendaVirtual/direcciones';
import { isDentroDeZonaEnvio, parametrosBusquedaDireccion } from '@/lib/tiendaVirtual/zonaEnvio';
import { filtrarCatalogoPublico } from '@/lib/tiendaVirtual/catalogoPublico';
import {
  MENSAJE_LIMITE_COMBOS,
  contarCombosEnCarrito,
  entranCombos,
  esProductoCombo,
} from '@/lib/tiendaVirtual/combos';

type CatalogItem = {
  id: string;
  nombre: string;
  precio: number;
  seccion: string;
  categoria: string;
  unidadDeVenta: string | null;
  descripcion: string | null;
  imagenUrl: string | null;
  stockByBranch: Record<SucursalTienda, number>;
  etiqueta: string | null;
};

type VentaItem = {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  sabor?: string;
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
  nota: string | null;
  fechaPedido: string | null;
  franjaHoraria: string | null;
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

type Promo = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: number;
  activo: boolean;
  orden: number;
  foto_url: string | null;
};

type AddressSuggestion = {
  displayName: string;
  lat: string;
  lon: string;
};

type BundleSabor = { sabor: string; tipoPan: string; cantidad: number };

const STOCK_UNLIMITED = 9999; // cuando stock es NULL = sin control
const PROMOS_SECCION = 'Promos';

function iconoSeccion(seccion: string) {
  if (seccion === PROMOS_SECCION) return <Tag className="h-4 w-4" strokeWidth={2.25} />;
  if (!esSeccionFiestas(seccion)) return undefined;
  return seccion.trim().toUpperCase() === 'NAVIDAD' ? (
    <TreePine className="h-4 w-4" strokeWidth={2.25} />
  ) : (
    <Gift className="h-4 w-4" strokeWidth={2.25} />
  );
}

const PROMOS_CATEGORIA = '🔥 PROMOS DEL DIA';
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
const HORARIO_AVISO_KEY = 'tv-aviso-horario-13';
// El aviso del corte de las 13 hs se muestra una sola vez por sesión: la clave
// lleva la fecha porque una sesión puede cruzar la medianoche, y al día
// siguiente el aviso vuelve a ser información nueva.
const CORTE_ENVIO_AVISO_KEY = 'tv-aviso-corte-envio';
const DEFAULT_TRANSFER_ALIAS = 'DELICIAS.TIENDA';
// Panel que separa la lista de productos del fondo de patrón: misma superficie
// que el carrito lateral, con separadores suaves entre filas.
const claseListaProductos =
  'divide-y divide-tv-borde rounded-3xl border border-tv-borde bg-tv-superficie px-4 shadow-(--tv-sombra) sm:px-5';

// La zona de envíos (polígono, bounding box y búsqueda acotada) vive en
// lib/tiendaVirtual/zonaEnvio.ts: la comparten la tienda, Sanguchitos y el servidor.

// ¿Ya pasaron las 13 hs en Argentina (GMT-3)?
function pasoElCierreDePedidos(): boolean {
  const [hh] = horaAhoraLocal().split(':');
  return Number(hh) >= CIERRE_PEDIDOS_HORA;
}

// Retorna la fecha mínima seleccionable para el pedido.
// Pasadas las 13 hs los ENVÍOS de hoy pasan al día siguiente: el reparto ya
// salió. El retiro en el local no se cierra — el mostrador sigue atendiendo,
// así que hoy sigue disponible mientras quede alguna franja por empezar.
function getFechaMinPedido(modalidad?: ModalidadEntrega | null): string {
  const hoy = hoyIsoLocal();
  return cierreAplicaA(modalidad) && pasoElCierreDePedidos() ? sumarDias(hoy, 1) : hoy;
}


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

export default function TiendaVirtualClientesPage() {
  const { showToast, ToastContainer } = useToast();

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [catalogo, setCatalogo] = useState<CatalogItem[]>([]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // `confirming` no alcanza para frenar un doble toque: dos taps en el mismo
  // frame leen ambos el valor viejo y se crean dos pedidos iguales. El ref se
  // actualiza en el acto.
  const confirmandoRef = useRef(false);
  const [selectedBranch, setSelectedBranch] = useState<SucursalTienda | null>(null);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [branchOptions, setBranchOptions] = useState<SucursalOption[]>([]);
  const [branchOptionsLoaded, setBranchOptionsLoaded] = useState(false);
  const [clienteNombre, setClienteNombre] = useState('');
  const [modalidadEntrega, setModalidadEntrega] = useState<'takeaway' | 'delivery' | null>(null);
  const [medioPago, setMedioPago] = useState<'transferencia' | 'efectivo' | null>(null);
  const [direccionEntrega, setDireccionEntrega] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [direccionFueraDeZona, setDireccionFueraDeZona] = useState(false);
  // Coordenadas de la dirección elegida de las sugerencias. null => no validada aún.
  const [coordsDireccion, setCoordsDireccion] = useState<{ lat: string; lon: string } | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);
  const [showAddressSuggestions, setShowAddressSuggestions] = useState(false);
  const [deliveryCost, setDeliveryCost] = useState(0);
  const [storeEnabled, setStoreEnabled] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState(DEFAULT_WHATSAPP_PHONE);
  const [transferAlias, setTransferAlias] = useState(DEFAULT_TRANSFER_ALIAS);
  const [selectedSeccion, setSelectedSeccion] = useState<string | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [saborModal, setSaborModal] = useState<{ productId: string; maxSabores: number; totalUnidades: number; panMode: 'single' | 'multi'; selected: { uid: number; sabor: string; tipoPan: string[]; cantidad: number; panCantidades?: Record<string, number> }[] } | null>(null);
  // uid de la última selección agregada: se resalta un instante para que se vea
  // dónde cayó, sobre todo cuando el sabor ya estaba en la lista más arriba.
  const [saborRecienAgregado, setSaborRecienAgregado] = useState<number | null>(null);
  // Selector chico de pan, para bandejas de triples de sabor fijo.
  const [panModal, setPanModal] = useState<{ productId: string } | null>(null);
  const [fechaPedido, setFechaPedido] = useState('');
  const [franjaHoraria, setFranjaHoraria] = useState('');
  const [feriados, setFeriados] = useState<Set<string>>(() => new Set());
  const [showZonaModal, setShowZonaModal] = useState(false);
  const [showHorarioModal, setShowHorarioModal] = useState(false);
  // Aviso del corte de las 13 hs. Solo se dispara al elegir envío.
  const [showCorteEnvioModal, setShowCorteEnvioModal] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<VentaRegistro | null>(null);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [showPromosModal, setShowPromosModal] = useState(false);
  const [detalleItem, setDetalleItem] = useState<CatalogItem | null>(null);
  const [carritoPromos, setCarritoPromos] = useState<Record<string, number>>({});
  const [carritoBundle, setCarritoBundle] = useState<Record<string, BundleSabor[]>>({});
  const [notaCliente, setNotaCliente] = useState('');

  useLockBodyScroll(showMobileCart || showConfirmModal || showPromosModal || showHorarioModal || showCorteEnvioModal || !!confirmedOrder || !!detalleItem || !!panModal);

  // Aviso de horario de corte: se muestra una vez por sesión al entrar a la tienda
  useEffect(() => {
    if (!selectedBranch || !settingsLoaded || !storeEnabled) return;
    if (sessionStorage.getItem(HORARIO_AVISO_KEY) === '1') return;
    sessionStorage.setItem(HORARIO_AVISO_KEY, '1');
    setShowHorarioModal(true);
  }, [selectedBranch, settingsLoaded, storeEnabled]);

  // Muestra el aviso del corte de envíos una sola vez por sesión y por día.
  // Si sessionStorage no está disponible (modo privado en iOS lo bloquea) se
  // avisa igual: perder la marca es preferible a tragarse el aviso.
  const avisarCorteEnvio = useCallback(() => {
    const marca = `${CORTE_ENVIO_AVISO_KEY}-${hoyIsoLocal()}`;
    try {
      if (sessionStorage.getItem(marca) === '1') return;
      sessionStorage.setItem(marca, '1');
    } catch {
      /* sin sessionStorage el aviso se repite; no es motivo para no mostrarlo */
    }
    setShowCorteEnvioModal(true);
  }, []);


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
      // Se traen todas las columnas a proposito. Antes se listaban una por una
      // con un reintento si el select fallaba, pero eso ataba entre si a columnas
      // opcionales (etiqueta, descripcion): si UNA no existia en la base, el
      // select fallaba entero y el reintento descartaba TODAS. Con select('*')
      // las columnas que no existen simplemente llegan undefined.
      const { data, error } = await supabase
        .from('tienda_virtual_productos')
        .select('*')
        .eq('activo', true)
        .order('orden', { ascending: true });

      if (error) throw error;
      const rawData = data;

      const mapped: CatalogItem[] = (rawData || []).map((row: any) => ({
        id: String(row.id),
        nombre: String(row.nombre || ''),
        precio: Number(row.precio || 0),
        seccion: String(row.seccion || ''),
        categoria: String(row.categoria || row.seccion || ''),
        unidadDeVenta: row.unidad_de_venta ? String(row.unidad_de_venta) : null,
        descripcion: row.descripcion ? String(row.descripcion) : null,
        imagenUrl: row.foto_url ? String(row.foto_url) : null,
        stockByBranch: {
          fanzolato: row.stock_fanzolato == null ? STOCK_UNLIMITED : Math.max(0, Number(row.stock_fanzolato)),
          don_bosco: row.stock_don_bosco == null ? STOCK_UNLIMITED : Math.max(0, Number(row.stock_don_bosco)),
        },
        etiqueta: row.etiqueta ? String(row.etiqueta) : null,
      }));

      // Con Sanguchitos habilitado, la Sanguchería se pide desde ahí: se saca
      // del catálogo, y con eso de las secciones, la agrupación y la búsqueda.
      setCatalogo(filtrarCatalogoPublico(mapped, SANGUCHITOS_HABILITADO));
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
        const res = await fetch('/api/tienda-virtual/promos', { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        if (json?.ok && Array.isArray(json?.promos)) {
          setPromos((json.promos as Promo[]).filter((p) => p.activo));
        }
      } catch {
        // promos no críticas
      }
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/tienda-virtual/settings', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok) return;
        setDeliveryCost(Math.max(0, Math.round(Number(json?.settings?.deliveryCost || 0))));
        if (json?.settings?.whatsappPhone) setWhatsappPhone(String(json.settings.whatsappPhone));
        if (json?.settings?.transferAlias) setTransferAlias(String(json.settings.transferAlias));
        setStoreEnabled(json?.settings?.enabled !== false);
      } catch {
        setDeliveryCost(0);
      } finally {
        setSettingsLoaded(true);
      }
    })();
  }, []);

  // Si el cliente dejó la pantalla abierta y cruzó las 13 hs, o eligió hoy y
  // recién después pasó a envío, la fecha dejó de ser válida. Se corre sola al
  // mínimo. Depende de la modalidad porque el corte solo aplica a los envíos.
  useEffect(() => {
    if (!fechaPedido) return;
    const min = getFechaMinPedido(modalidadEntrega);
    if (fechaPedido < min) setFechaPedido(min);
  }, [fechaPedido, modalidadEntrega]);

  // Los feriados definen qué franjas se ofrecen (solo mañana). Si esta carga
  // falla, el domingo se sigue detectando por calendario pero un feriado en
  // día hábil pasa como día común y se ofrecen franjas de tarde.
  useEffect(() => {
    (async () => {
      try {
        setFeriados(await fetchFeriados(supabase, hoyIsoLocal()));
      } catch {
        setFeriados(new Set());
      }
    })();
  }, []);

  // Franjas que se le pueden ofrecer al cliente ahora mismo, para esa fecha.
  // Depende de la modalidad: el corte de las 13 hs cierra el día para los
  // envíos, pero no para el retiro en el local.
  const franjasDelDia = useMemo(() => {
    if (!fechaPedido) return [];
    const [hh, mm] = horaAhoraLocal().split(':');
    return franjasDisponibles(fechaPedido, {
      feriados,
      hoy: hoyIsoLocal(),
      ahoraMinutos: Number(hh) * 60 + Number(mm),
      modalidad: modalidadEntrega,
    });
  }, [fechaPedido, feriados, modalidadEntrega]);

  // Si cambia la fecha, la franja elegida puede dejar de estar disponible
  // (una tarde que pasa a domingo). Se limpia sola: es peor mandar el pedido
  // con un horario que ya no corre.
  useEffect(() => {
    if (!franjaHoraria) return;
    if (!franjasDelDia.some((f) => f.id === franjaHoraria)) setFranjaHoraria('');
  }, [franjasDelDia, franjaHoraria]);

  // Las promos se muestran tambien dentro de la lista de productos, como una
  // seccion mas. Se mapean a CatalogItem para reusar el render del catalogo,
  // pero el carrito sigue siendo el separado (carritoPromos).
  const promoCatalogItems = useMemo<CatalogItem[]>(
    () =>
      promos.map((promo) => ({
        id: promo.id,
        nombre: promo.nombre,
        precio: promo.precio,
        seccion: PROMOS_SECCION,
        categoria: PROMOS_CATEGORIA,
        unidadDeVenta: null,
        descripcion: promo.descripcion?.trim() || null,
        imagenUrl: promo.foto_url || null,
        stockByBranch: { fanzolato: STOCK_UNLIMITED, don_bosco: STOCK_UNLIMITED },
        etiqueta: 'Promo del dia',
      })),
    [promos]
  );

  const promoIds = useMemo(() => new Set(promos.map((p) => p.id)), [promos]);

  const catalogoConPromos = useMemo(
    () => [...promoCatalogItems, ...catalogo],
    [promoCatalogItems, catalogo]
  );

  const secciones = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const p of catalogoConPromos) {
      if (p.seccion && !seen.has(p.seccion)) {
        seen.add(p.seccion);
        result.push(p.seccion);
      }
    }
    return ordenarSecciones(result);
  }, [catalogoConPromos]);

  const filteredCatalogo = useMemo(() => {
    const q = query.trim().toLowerCase();
    let items = catalogoConPromos;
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
  }, [catalogoConPromos, query, selectedSeccion]);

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

  // Tope de combos por pedido: cuenta las promos y los productos que son combo.
  const productosCombo = useMemo(
    () => new Set(catalogo.filter((p) => esProductoCombo(p)).map((p) => p.id)),
    [catalogo]
  );
  const combosEnCarrito = contarCombosEnCarrito(carrito, carritoPromos, productosCombo);
  const sinLugarParaCombos = !entranCombos(combosEnCarrito);
  const esCombo = (id: string) => promoIds.has(id) || productosCombo.has(id.split('__')[0]);
  const comboBloqueado = (id: string) => sinLugarParaCombos && esCombo(id);

  /** `false` (y avisa) si sumar esas unidades de ese ítem pasa el tope de combos. */
  const permiteSumar = (id: string, cantidad = 1) => {
    if (!esCombo(id) || entranCombos(combosEnCarrito, cantidad)) return true;
    showToast(MENSAJE_LIMITE_COMBOS, 'info');
    return false;
  };

  const cartItems = useMemo(() => {
    const catalogItems = Object.entries(carrito)
      .map(([key, qty]) => {
        const parts = key.split('__');
        const productId = parts[0];
        const isBundle = parts[1] === 'bdl';
        // `parts[1] || undefined`: las bandejas de triples tienen el sabor en el
        // nombre del producto, asi que su clave lleva el segmento de sabor vacio
        // (`id____Miga blanco`) y solo aporta el pan.
        const sabor = isBundle ? undefined : (parts[1] || undefined);
        const tipoPan = isBundle ? undefined : parts[2];
        const bundleSabores = isBundle ? (carritoBundle[key] ?? []) : undefined;
        const item = catalogo.find((p) => p.id === productId);
        if (!item || qty <= 0) return null;
        return { ...item, id: key, sabor, tipoPan, bundleSabores, qty };
      })
      .filter(Boolean) as Array<CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] }>;

    const promoItems = Object.entries(carritoPromos)
      .map(([id, qty]) => {
        const promo = promos.find((p) => p.id === id);
        if (!promo || qty <= 0) return null;
        return {
          id: promo.id,
          nombre: promo.nombre,
          precio: promo.precio,
          qty,
          seccion: 'Promos',
          categoria: 'Promos',
          unidadDeVenta: null,
          descripcion: promo.descripcion?.trim() || null,
          imagenUrl: promo.foto_url || null,
            stockByBranch: { fanzolato: STOCK_UNLIMITED, don_bosco: STOCK_UNLIMITED },
          etiqueta: '🏷️ Promo',
        };
      })
      .filter(Boolean) as Array<CatalogItem & { qty: number }>;

    return [...catalogItems, ...promoItems];
  }, [carrito, carritoPromos, carritoBundle, catalogo, promos]);

  const totalCarrito = useMemo(() => cartItems.reduce((acc, item) => acc + item.precio * item.qty, 0), [cartItems]);
  const totalUnidadesCarrito = useMemo(() => cartItems.reduce((acc, item) => acc + item.qty, 0), [cartItems]);
  const currentBranch: SucursalTienda = selectedBranch ?? 'fanzolato';

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

  // Las bandejas de triples SIEMPRE piden elegir el pan: toda la bandeja va de
  // un solo tipo, blanco o negro. Se mira la categoria y no el nombre, porque
  // el nombre se renombra seguido y antes eso apagaba el selector en silencio.
  const esBandejaDeTriples = (item: CatalogItem): boolean =>
    /bandeja\s*de\s*triples/i.test(item.categoria || '');

  // Esto no decide SI hay eleccion de pan, sino COMO:
  //   'single' = un solo tipo para todo el paquete.
  //   'multi'  = el cliente reparte las unidades entre blanco y negro.
  // Las bandejas de triples son siempre 'single' por definicion: la bandeja
  // entera va de un pan o del otro. Para el resto se mantiene la deteccion por
  // nombre, que es la que usan las bandejas mixtas que ya existian.
  const getPanMode = (item: CatalogItem): 'single' | 'multi' => {
    if (esBandejaDeTriples(item)) return 'single';
    const nombre = item.nombre || '';
    return /y pan negro/i.test(nombre) || /blanco y pan/i.test(nombre) ? 'multi' : 'single';
  };

  const getSaboresCount = (nombre: string): number => {
    const match = nombre.match(/^(\d+)\s+sabor/i);
    return match ? parseInt(match[1], 10) : 1;
  };

  const getTotalUnidades = (product: CatalogItem): number => {
    // Intenta de unidadDeVenta: "x 8 unidades" / "8 unidades" / "x 40 unidades"
    if (product.unidadDeVenta) {
      const m = product.unidadDeVenta.match(/(\d+)\s*unidad/i);
      if (m) return parseInt(m[1], 10);
    }
    // Intenta del nombre: "3 sabores a elección x 24 unidades"
    const mNombre = product.nombre.match(/[xX×]\s*(\d+)\s*unidad/i);
    if (mNombre) return parseInt(mNombre[1], 10);
    // Por defecto: 1 unidad por sabor
    return getSaboresCount(product.nombre);
  };

  // "N sabores a eleccion": el cliente ARMA la bandeja eligiendo variedades.
  // Abre el modal grande de sabores.
  const requiereSeleccionDeSabor = (item: CatalogItem): boolean => {
    if (item.seccion?.toUpperCase() !== 'SANGUCHERIA') return false;
    return /sabor(?:es)?\s+a\s+elecci[óo]n/i.test(item.nombre || '');
  };

  // Bandeja de triples de sabor fijo ("Jamon y queso"): el sabor ya viene dado
  // por el producto, lo unico que falta elegir es el pan. Abre un selector
  // chico de dos opciones, NO el modal de sabores.
  const requiereSeleccionDePan = (item: CatalogItem): boolean =>
    esBandejaDeTriples(item) && !requiereSeleccionDeSabor(item);

  const addToCart = (productId: string, variedad?: string, tipoPan?: string, qty = 1) => {
    if (!selectedBranch) {
      showToast('Antes de agregar, elegi una sucursal.', 'info');
      return;
    }
    const product = catalogo.find((p) => p.id === productId);
    if (!product) return;
    const branchStock = product.stockByBranch[selectedBranch] ?? 0;

    // El pan vive en el tercer segmento, asi que cuando hay pan pero no sabor
    // el segundo queda vacio a proposito. Antes, sin `variedad`, el `tipoPan`
    // se descartaba en silencio y la eleccion del cliente se perdia.
    const cartKey = tipoPan
      ? `${productId}__${variedad ?? ''}__${tipoPan}`
      : variedad
        ? `${productId}__${variedad}`
        : productId;
    // Para sangucheria: verificar stock total sumando todos los sabores
    const totalInCart = Object.entries(carrito)
      .filter(([k]) => k === productId || k.startsWith(`${productId}__`))
      .reduce((sum, [, q]) => sum + q, 0);
    if (totalInCart + qty > branchStock) {
      showToast('Este producto ya no tiene mas stock disponible.', 'info');
      return;
    }
    if (!permiteSumar(productId, qty)) return;

    setCarrito((prev) => ({ ...prev, [cartKey]: (prev[cartKey] || 0) + qty }));

    // Animación de agregado
    setLastAddedId(productId);
    window.setTimeout(() => setLastAddedId(null), 400);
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

  const deleteFromCart = (key: string) => {
    setCarrito((prev) => { const next = { ...prev }; delete next[key]; return next; });
    setCarritoBundle((prev) => { if (!prev[key]) return prev; const next = { ...prev }; delete next[key]; return next; });
  };

  const addPromoToCart = (promo: Promo) => {
    if (!selectedBranch) {
      showToast('Antes de agregar, elegi una sucursal.', 'info');
      return;
    }
    if (!permiteSumar(promo.id)) return;
    setCarritoPromos((prev) => ({ ...prev, [promo.id]: (prev[promo.id] || 0) + 1 }));
  };
  const removePromoFromCart = (promoId: string) => {
    setCarritoPromos((prev) => {
      const current = prev[promoId] || 0;
      if (current <= 1) { const next = { ...prev }; delete next[promoId]; return next; }
      return { ...prev, [promoId]: current - 1 };
    });
  };
  const deletePromoFromCart = (promoId: string) => {
    setCarritoPromos((prev) => { const next = { ...prev }; delete next[promoId]; return next; });
  };

  // Handlers unificados para el display del carrito
  const smartRemove = (id: string) => {
    if (carritoPromos[id] !== undefined) removePromoFromCart(id);
    else removeFromCart(id);
  };
  const smartAdd = (id: string) => {
    if (carritoPromos[id] !== undefined) {
      if (!permiteSumar(id)) return;
      setCarritoPromos((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    } else {
      const parts = id.split('__');
      addToCart(parts[0], parts[1], parts[2]);
    }
  };
  const smartDelete = (id: string) => {
    if (carritoPromos[id] !== undefined) deletePromoFromCart(id);
    else deleteFromCart(id);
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
      nota: notaCliente.trim() || null,
      fechaPedido: fechaPedido || null,
      franjaHoraria: franjaHoraria || null,
      items: items.map((item) => {
        const parts = item.id.split('__');
        const productId = parts[0];
        const extItem = item as CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] };
        const bundleSabores = extItem.bundleSabores;
        if (bundleSabores) {
          const totalSandwiches = bundleSabores.reduce((acc, s) => acc + s.cantidad, 0);
          const breakdown = bundleSabores.map((s) => `${s.cantidad}x ${s.sabor} (${s.tipoPan})`).join(' | ');
          return {
            id: productId,
            nombre: `${totalSandwiches} sandwiches · ${item.nombre}: ${breakdown}`,
            precio: item.precio,
            cantidad: item.qty,
            subtotal: item.precio * item.qty,
            ...(item.unidadDeVenta ? { unidadDeVenta: item.unidadDeVenta } : {}),
            ...(item.categoria ? { categoria: item.categoria } : {}),
          };
        }
        const sabor = extItem.sabor;
        const tipoPan = extItem.tipoPan;
        const sufijo = [sabor, tipoPan].filter(Boolean).join(' · ');
        return {
          id: productId,
          nombre: sufijo ? `${item.nombre} · ${sufijo}` : item.nombre,
          precio: item.precio,
          cantidad: item.qty,
          subtotal: item.precio * item.qty,
          sabor,
          tipoPan,
          ...(item.unidadDeVenta ? { unidadDeVenta: item.unidadDeVenta } : {}),
          // Dice QUE es el producto: el nombre del catalogo suele ser solo el
          // sabor ("Ternera y queso") y sin esto el ticket no aclara que va
          // sobre pebete.
          ...(item.categoria ? { categoria: item.categoria } : {}),
        };
      }),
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

  const buildWhatsappUrl = (message: string) =>
    `https://wa.me/${whatsappPhone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;

  const openWhatsApp = (message: string) => {
    const phone = whatsappPhone.replace(/\D/g, '');
    const text = encodeURIComponent(message);
    const appUrl = `whatsapp://send?phone=${phone}&text=${text}`;
    const webUrl = buildWhatsappUrl(message);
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
        // Solo resultados dentro de la zona de envíos más un margen.
        const params = parametrosBusquedaDireccion(query);
        const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
          },
        });
        if (!response.ok) throw new Error('Error consultando sugerencias de direcciones.');
        const data = (await response.json()) as SugerenciaNominatim[];
        const uniqueLabels = new Set<string>();
        const parsed = filtrarSugerencias(query, data ?? [])
          .map((item) => ({
            displayName: etiquetaSugerencia(query, item),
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
    if (confirmandoRef.current) return;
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
    // Para retiro la fecha es opcional; para envío, fecha y horario son
    // obligatorios. En ningún caso se admite fecha sin horario.
    if (!horarioDeEntregaCompleto(modalidadEntrega, fechaPedido, franjaHoraria)) {
      showToast(
        modalidadEntrega === 'delivery' && !fechaPedido
          ? 'Para delivery, elegí la fecha y el horario de entrega.'
          : 'Elegí un horario de retiro o envío.',
        'error'
      );
      return;
    }
    if (modalidadEntrega === 'delivery' && !direccionEntrega.trim()) {
      showToast('Para delivery, agrega una direccion.', 'error');
      return;
    }
    if (modalidadEntrega === 'delivery' && !coordsDireccion) {
      showToast('Elegí tu dirección de la lista de sugerencias para validar la zona de envío.', 'error');
      return;
    }
    if (modalidadEntrega === 'delivery' && !isDentroDeZonaEnvio(coordsDireccion.lat, coordsDireccion.lon)) {
      showToast('Esa dirección está fuera de nuestra zona de envío. Podés elegir retiro por el local.', 'error');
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

    confirmandoRef.current = true;
    setConfirming(true);
    try {
      const pedido = await createPendingOrder(cartItems);
      const detalleItems = cartItems.map((item) => {
        const subtotal = item.precio * item.qty;
        const extItem = item as CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] };
        if (extItem.bundleSabores) {
          const totalSandwiches = extItem.bundleSabores.reduce((acc, s) => acc + s.cantidad, 0);
          const breakdown = extItem.bundleSabores.map((s) => `  · ${s.cantidad}x ${s.sabor} (${s.tipoPan})`).join('\n');
          return `• ${totalSandwiches} sandwiches · ${item.nombre} = ${formatCurrency(subtotal)}\n${breakdown}`;
        }
        const sufijo = [extItem.sabor, extItem.tipoPan].filter(Boolean).join(' · ');
        const unidad = item.unidadDeVenta ? ` - ${item.unidadDeVenta}` : '';
        const nombreCompleto = (sufijo ? `${item.nombre} (${sufijo})` : item.nombre) + unidad;
        return `• ${item.qty} x ${nombreCompleto} = ${formatCurrency(subtotal)}`;
      });
      const esDelivery = modalidadEntrega === 'delivery';
      const costoEnvio = esDelivery ? Math.max(0, Math.round(Number((pedido as any).costoEnvio || 0))) : 0;
      const totalPagar = pedido.total + costoEnvio;
      const mapQuery = encodeURIComponent(
        esDelivery ? direccionEntrega.trim() || '-' : `${branchLabel(currentBranch)} - ${branchAddress(currentBranch)}`
      );
      const mapUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
      const fechaFormateada = fechaPedido
        ? new Date(fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : '';
      const metodoPagoTexto = esDelivery
        ? 'Transferencia'
        : medioPago === 'efectivo'
          ? 'Efectivo'
          : 'Transferencia';
      const message = [
        `\u{1F44B} Hola Las Delicias...`,
        '',
        `\u{1F4DD} Nuevo pedido #${pedido.id.toUpperCase()}`,
        '',
        `\u{1F464} Cliente: ${clienteNombre.trim()}`,
        ...(fechaFormateada
          ? [`\u{1F4C5} Fecha: ${fechaFormateada}${labelFranja(franjaHoraria) ? ` · Horario: ${labelFranja(franjaHoraria)}` : ''}`]
          : []),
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
        ...(notaCliente.trim() ? ['', `\u{1F4DD} Nota: ${notaCliente.trim()}`] : []),
        '',
        // El aviso del corte de las 13 hs solo tiene sentido en los envíos.
        ...(esDelivery
          ? ['\u{23F0} Los pedidos con envío tomados después de las 13 hs serán reprogramados para el día hábil siguiente.']
          : []),
      ].join('\n');

      setCarrito({});
      setCarritoPromos({});
      setShowConfirmModal(false);
      setClienteNombre('');
      setModalidadEntrega(null);
      setMedioPago(null);
      setDireccionEntrega('');
      setDireccionFueraDeZona(false);
      setCoordsDireccion(null);
      setNotaCliente('');
      setFechaPedido('');
      setConfirmedOrder(pedido);
      openWhatsApp(message);
    } catch (error) {
      console.error('Error generando pedido de tienda virtual:', error);
      // El mensaje del servidor se muestra tal cual: la API ya devuelve causas
      // concretas ("Ese horario no esta disponible para la fecha elegida") y
      // aplastarlas todas contra un "No se pudo enviar el pedido" dejaba al
      // cliente sin saber que corregir, y a nosotros sin saber que fallo.
      const detalle = error instanceof Error ? error.message.trim() : '';
      showToast(detalle || 'No se pudo enviar el pedido.', 'error');
    } finally {
      confirmandoRef.current = false;
      setConfirming(false);
    }
  };

  const openCheckout = () => {
    setModalidadEntrega(null);
    setMedioPago(null);
    setShowMobileCart(false);
    setShowConfirmModal(true);
  };

  // ── Piezas del carrito: las mismas en la columna de escritorio y en la hoja del celular.
  const encabezadoCarrito = (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-extrabold text-tv-tinta">Tu pedido</h2>
      {totalUnidadesCarrito > 0 && (
        <span className="rounded-full bg-tv-manteca px-3 py-1 text-sm font-bold tabular-nums text-tv-cafe">
          {totalUnidadesCarrito} {totalUnidadesCarrito === 1 ? 'producto' : 'productos'}
        </span>
      )}
    </div>
  );

  const listaCarrito =
    cartItems.length === 0 ? (
      <CarritoVacio />
    ) : (
      <ul className="divide-y divide-tv-borde">
        {sinLugarParaCombos && (
          <li className="py-3">
            <Aviso>{MENSAJE_LIMITE_COMBOS}</Aviso>
          </li>
        )}
        {cartItems.map((item) => {
          const extItem = item as CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] };
          const bundleSabores = extItem.bundleSabores;
          const detalles = bundleSabores
            ? bundleSabores.map((s) => `${s.cantidad}x ${s.sabor} · ${s.tipoPan}`)
            : [[extItem.sabor, extItem.tipoPan].filter(Boolean).join(' · ')].filter(Boolean);
          return (
            <FilaCarrito
              key={item.id}
              nombre={item.nombre}
              detalles={detalles}
              cantidad={item.qty}
              subtotal={formatCurrency(item.precio * item.qty)}
              onEliminar={() => smartDelete(item.id)}
              onSumar={bundleSabores ? undefined : () => smartAdd(item.id)}
              onRestar={bundleSabores ? undefined : () => smartRemove(item.id)}
              deshabilitarSumar={comboBloqueado(item.id)}
            />
          );
        })}
      </ul>
    );

  const pieCarrito = (
    <PieCarrito
      total={formatCurrency(totalCarrito)}
      onContinuar={openCheckout}
      deshabilitado={cartItems.length === 0}
      etiqueta="Finalizar pedido"
      siguiente="Después elegís cómo lo recibís y cómo pagás."
    />
  );

  const logo = (clase: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo-las-delicias.svg" alt="Las Delicias" className={`object-contain ${clase}`} />
  );

  if (settingsLoaded && !storeEnabled) {
    return (
      <div className="tienda flex min-h-[85dvh] items-center py-12">
        <ToastContainer />
        <EstadoCentral titulo="La tienda está cerrada por ahora">
          <p className="mt-2 text-base text-tv-tinta-2">
            En este momento no estamos recibiendo pedidos por la tienda virtual. Volvé a intentarlo más tarde.
          </p>
          {logo('mt-8 h-20 w-20 opacity-90')}
        </EstadoCentral>
      </div>
    );
  }

  if (!selectedBranch) {
    return (
      <div className="tienda relative mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col items-center px-4 pb-40 pt-6 text-center">
        <ToastContainer />
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-tv-manteca px-3.5 text-sm font-semibold text-tv-cafe">
          <MapPin className="h-4 w-4" strokeWidth={2.25} />
          Próximamente en Yerba Buena
        </span>
        {/* El bloque de marca se centra en el alto que deja libre el botón fijo. */}
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          {logo('h-56 w-56 sm:h-72 sm:w-72')}
          <h1 className="mt-2 text-balance text-[2rem] font-extrabold leading-[1.1] tracking-tight text-tv-tinta sm:text-4xl">
            Las Delicias, ahora desde tu casa
          </h1>
          <div className="mt-3 min-h-12">
            {!branchOptionsLoaded ? (
              <div className="tv-esqueleto mx-auto mt-2 h-4 w-64 rounded-full" aria-label="Cargando sucursal" />
            ) : (
              branchOptions
                .filter((option) => option.key !== 'fanzolato')
                .map((option) => (
                  <p key={option.key} className="text-base text-tv-tinta-2">
                    Estás por entrar a la tienda de{' '}
                    <span className="font-bold text-tv-tinta">{normalizeAddressLabel(option.direccion)}</span>.
                  </p>
                ))
            )}
          </div>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
          <button
            type="button"
            onClick={() => setShowZonaModal(true)}
            className="tv-btn-primario tv-press h-14 w-full max-w-sm text-lg"
          >
            Ingresar a la tienda
          </button>
        </div>

        {showZonaModal && (
          <Hoja
            onCerrar={() => setShowZonaModal(false)}
            titulo="Zona de envíos"
            ancho="sm"
            pie={
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowZonaModal(false)} className="tv-btn-secundario tv-press flex-1">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowZonaModal(false);
                    changeBranch('don_bosco');
                  }}
                  className="tv-btn-primario tv-press flex-[1.4]"
                >
                  Entrar a la tienda
                </button>
              </div>
            }
          >
            <p className="text-base leading-relaxed text-tv-tinta-2">
              Hacemos envíos a domicilio dentro del área delimitada por{' '}
              <strong className="text-tv-tinta">Av. Avellaneda, General Paz, Av. América y España</strong>.
            </p>
            <p className="mt-3 text-base text-tv-tinta-2">Si estás fuera de esa zona, podés retirar en el local.</p>
          </Hoja>
        )}
      </div>
    );
  }

  const renderItem = (item: CatalogItem) => {
    const esPromo = promoIds.has(item.id);
    const promo = esPromo ? promos.find((p) => p.id === item.id) : undefined;
    const requiereSeleccion = !esPromo && (requiereSeleccionDeSabor(item) || requiereSeleccionDePan(item));
    const inCart = esPromo
      ? (carritoPromos[item.id] || 0)
      : requiereSeleccion
      ? Object.entries(carrito)
          .filter(([k]) => k.startsWith(`${item.id}__`))
          .reduce((sum, [, q]) => sum + q, 0)
      : (carrito[item.id] || 0);
    const stockActivo = item.stockByBranch[currentBranch] ?? 0;
    const agotado = !esPromo && stockActivo <= 0;

    const control = esPromo ? (
      <ControlCantidad
        cantidad={inCart}
        nombre={item.nombre}
        onAgregar={() => promo && addPromoToCart(promo)}
        onQuitar={() => removePromoFromCart(item.id)}
        deshabilitarAgregar={comboBloqueado(item.id)}
      />
    ) : requiereSeleccion ? (
      <ControlCantidad
        cantidad={inCart}
        nombre={item.nombre}
        deshabilitarAgregar={comboBloqueado(item.id)}
        onAgregar={() =>
          requiereSeleccionDePan(item)
            ? setPanModal({ productId: item.id })
            : setSaborModal({ productId: item.id, maxSabores: getSaboresCount(item.nombre), totalUnidades: getTotalUnidades(item), panMode: getPanMode(item), selected: [] })
        }
      />
    ) : (
      <ControlCantidad
        cantidad={inCart}
        nombre={item.nombre}
        onAgregar={() => addToCart(item.id)}
        onQuitar={() => removeFromCart(item.id)}
        deshabilitarAgregar={comboBloqueado(item.id)}
      />
    );

    return (
      <article
        key={item.id}
        className={`relative flex items-center gap-4 rounded-2xl py-4 ${lastAddedId === item.id ? 'tv-agregado' : ''}`}
      >
        <button
          type="button"
          onClick={() => setDetalleItem(item)}
          className="-my-2 -ml-2 min-w-0 flex-1 rounded-2xl py-2 pl-2 pr-1 text-left transition-colors hover:bg-tv-manteca/70"
        >
          {item.etiqueta && (
            <span className="mb-1 inline-flex rounded-full bg-tv-aviso-suave px-2 py-0.5 text-xs font-bold text-tv-aviso">
              {item.etiqueta}
            </span>
          )}
          <span className="block text-[1.0625rem] font-bold leading-snug text-tv-tinta">{item.nombre}</span>
          {(item.unidadDeVenta || item.descripcion) && (
            <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-tv-tinta-2">
              {item.unidadDeVenta || item.descripcion}
            </span>
          )}
          <span className={`mt-1.5 block text-lg font-extrabold tabular-nums ${esPromo ? 'text-tv-cafe' : 'text-tv-tinta'}`}>
            {esPromo && item.precio <= 0 ? 'Consultar' : formatCurrency(item.precio)}
          </span>
          {agotado && <span className="mt-0.5 block text-sm font-semibold text-tv-error">No disponible hoy</span>}
          {!agotado && comboBloqueado(item.id) && (
            <span className="mt-0.5 block text-sm font-semibold text-tv-aviso">{MENSAJE_LIMITE_COMBOS}</span>
          )}
        </button>

        <div className="relative shrink-0">
          {item.imagenUrl && (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setDetalleItem(item)}
              className="block h-24 w-24 overflow-hidden rounded-2xl bg-tv-manteca"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.imagenUrl} alt="" className={`h-full w-full object-cover ${agotado ? 'opacity-50 grayscale' : ''}`} />
            </button>
          )}
          {!agotado && <div className={item.imagenUrl ? 'absolute -bottom-2.5 right-0' : ''}>{control}</div>}
        </div>
      </article>
    );
  };

  const hayBusqueda = Boolean(query.trim());

  return (
    <div className="tienda mx-auto w-full max-w-screen-xl px-4 pb-32 pt-(--tv-alto-ig) sm:px-6 lg:px-8 xl:pb-12">
      <ToastContainer />

      {/* Instagram: franja fina arriba con los colores de la marca de Instagram. */}
      <a
        href="https://www.instagram.com/lasdeliciasptucuman"
        target="_blank"
        rel="noopener noreferrer"
        className="tv-ig-barra fixed inset-x-0 top-0 z-[51] flex h-(--tv-alto-ig) items-end justify-center pb-2.5 text-sm font-semibold"
      >
        <span className="inline-flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
          </svg>
          Seguinos en Instagram
          <span className="opacity-90">@lasdeliciasptucuman</span>
        </span>
      </a>

      <header className="flex items-start justify-between gap-4 pb-2 pt-6">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-tv-cafe">
            <MapPin className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            <span className="truncate">Comprás en {normalizeAddressLabel(branchAddress(currentBranch))}</span>
          </p>
          <h1 className="mt-1 text-[1.75rem] font-extrabold leading-tight tracking-tight text-tv-tinta sm:text-4xl">
            ¿Qué se te antoja hoy?
          </h1>
        </div>
        {logo('hidden h-16 w-16 shrink-0 sm:block')}
      </header>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_22.5rem] xl:items-start xl:gap-10">
        <main className="min-w-0">
          {/* Buscador y secciones quedan pegados arriba: se cambia de sección desde cualquier altura. */}
          <div className="sticky top-(--tv-alto-ig) z-20 -mx-4 bg-tv-canvas px-4 pb-3 pt-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0">
            <label className="relative block">
              <span className="sr-only">Buscar productos</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-tv-tinta-3" strokeWidth={2.25} />
              <input
                type="search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim()) setSelectedSeccion(null); }}
                placeholder="Buscá un producto o categoría"
                className="tv-campo rounded-full pl-12 pr-12 [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Borrar búsqueda"
                  className="tv-press absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-tv-tinta-2 transition-colors hover:bg-tv-manteca hover:text-tv-tinta"
                >
                  <X className="h-5 w-5" strokeWidth={2.25} />
                </button>
              )}
            </label>

            {!hayBusqueda && secciones.length > 1 && (
              <div className="tv-carril -mx-4 mt-3 px-4 scroll-px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
                <Chip activo={!selectedSeccion} onClick={() => setSelectedSeccion(null)}>
                  Todo
                </Chip>
                {secciones.map((s) => (
                  <Chip
                    key={s}
                    activo={selectedSeccion === s}
                    onClick={() => setSelectedSeccion(s === selectedSeccion ? null : s)}
                    festivo={esSeccionFiestas(s)}
                    icono={iconoSeccion(s)}
                  >
                    {s}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          {(promos.length > 0 || (SANGUCHITOS_HABILITADO && !hayBusqueda)) && (
            <div className="mb-2 mt-2 grid gap-3 lg:grid-cols-2">
              {SANGUCHITOS_HABILITADO && !hayBusqueda && <BannerSanguchitos href="/tienda-virtual/sanguchitos" />}
              {promos.length > 0 && <BannerPromos onClick={() => setShowPromosModal(true)} />}
            </div>
          )}

          {loading ? (
            <div className="mt-4">
              <EsqueletoCatalogo />
            </div>
          ) : filteredCatalogo.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center">
              <p className="text-lg font-bold text-tv-tinta">
                {hayBusqueda ? 'No encontramos productos con esa búsqueda' : 'Todavía no hay productos para mostrar'}
              </p>
              <p className="mt-1 max-w-xs text-base text-tv-tinta-2">
                {hayBusqueda ? 'Probá con otra palabra, o mirá todo el catálogo.' : 'Volvé a entrar en un rato.'}
              </p>
              {hayBusqueda && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); setSelectedSeccion(null); }}
                  className="tv-btn-secundario tv-press mt-5"
                >
                  Ver todo el catálogo
                </button>
              )}
            </div>
          ) : groupedCatalogo ? (
            groupedCatalogo.map(({ categoria, items }) => (
              <section key={categoria} className="mt-6 first:mt-3">
                <h2 className="text-lg font-extrabold tracking-tight text-tv-cafe">{categoria}</h2>
                <div className={`mt-2 ${claseListaProductos}`}>{items.map(renderItem)}</div>
              </section>
            ))
          ) : (
            <div className={`mt-3 ${claseListaProductos}`}>{filteredCatalogo.map(renderItem)}</div>
          )}
        </main>

        <aside className="hidden xl:sticky xl:top-[calc(var(--tv-alto-ig)+1rem)] xl:block">
          <section className="flex max-h-[calc(100dvh-var(--tv-alto-ig)-2rem)] flex-col rounded-3xl border border-tv-borde bg-tv-superficie p-5 shadow-[var(--tv-sombra)]">
            {encabezadoCarrito}
            <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1">{listaCarrito}</div>
            <div className="mt-2 border-t border-tv-borde pt-4">{pieCarrito}</div>
          </section>
        </aside>
      </div>

      {cartItems.length > 0 && (
        <BarraCarrito unidades={totalUnidadesCarrito} total={formatCurrency(totalCarrito)} onVer={() => setShowMobileCart(true)} />
      )}

      {showMobileCart && (
        <Hoja
          onCerrar={() => setShowMobileCart(false)}
          titulo="Tu pedido"
          subtitulo={
            totalUnidadesCarrito > 0
              ? `${totalUnidadesCarrito} ${totalUnidadesCarrito === 1 ? 'producto' : 'productos'}`
              : undefined
          }
          etiquetaCerrar="Volver a la tienda"
          pie={pieCarrito}
        >
          {listaCarrito}
        </Hoja>
      )}

      {/* Selector de pan: bandejas de triples de sabor fijo. Dos opciones y
          listo: el sabor ya lo define el producto. Tocar una agrega. */}
      {panModal && (() => {
        const product = catalogo.find((p) => p.id === panModal.productId);
        if (!product) return null;
        return (
          <Hoja
            onCerrar={() => setPanModal(null)}
            titulo={product.nombre}
            subtitulo={product.unidadDeVenta ?? undefined}
            ancho="sm"
          >
            <p className="text-base text-tv-tinta-2">Elegí el pan. Toda la bandeja va de un solo tipo.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {TIPOS_PAN.map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => {
                    addToCart(product.id, undefined, tipo);
                    setPanModal(null);
                  }}
                  className="tv-press flex min-h-16 items-center justify-center rounded-2xl border-2 border-tv-borde bg-tv-superficie px-3 text-base font-bold text-tv-tinta transition-colors hover:border-tv-cafe hover:bg-tv-accion/8"
                >
                  {tipo}
                </button>
              ))}
            </div>
            <p className="mt-3 text-center text-sm text-tv-tinta-3">Al tocar un pan, la bandeja se suma a tu pedido.</p>
          </Hoja>
        );
      })()}

      {saborModal && (() => {
        const product = catalogo.find((p) => p.id === saborModal.productId);
        const { maxSabores, totalUnidades, selected, panMode } = saborModal;
        // cantidad fija por sabor = totalUnidades / maxSabores (siempre 8)
        const cantidadPorSabor = Math.round(totalUnidades / maxSabores);
        const esBundle = totalUnidades > 1;
        const listo = selected.length === maxSabores && selected.every((s) => {
          if (s.panCantidades) {
            const suma = TIPOS_PAN.reduce((acc, t) => acc + (s.panCantidades![t] ?? 0), 0);
            return suma === cantidadPorSabor;
          }
          return s.tipoPan.length > 0;
        });

        // Se puede repetir el mismo sabor con otro pan: cada selección es una entrada propia.
        const agregarSabor = (valor: string) => {
          if (selected.length >= maxSabores) return;
          // bundle + multi: distribuir cantidadPorSabor equitativamente entre tipos de pan
          const panCantidades = (esBundle && panMode === 'multi')
            ? Object.fromEntries(TIPOS_PAN.map((t, i) => [t, i === 0 ? cantidadPorSabor : 0]))
            : undefined;
          const uid = selected.reduce((max, s) => Math.max(max, s.uid), 0) + 1;
          setSaborModal((prev) => {
            if (!prev) return prev;
            return { ...prev, selected: [...prev.selected, { uid, sabor: valor, tipoPan: [], cantidad: cantidadPorSabor, panCantidades }] };
          });
          setSaborRecienAgregado(uid);
          window.setTimeout(() => setSaborRecienAgregado((actual) => (actual === uid ? null : actual)), 900);
        };

        const quitarSabor = (uid: number) => {
          setSaborModal((prev) => {
            if (!prev) return prev;
            return { ...prev, selected: prev.selected.filter((s) => s.uid !== uid) };
          });
        };

        const setPanCantidad = (uid: number, tipo: string, delta: number) => {
          setSaborModal((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              selected: prev.selected.map((entry) => {
                if (entry.uid !== uid) return entry;
                const current = entry.panCantidades ?? {};
                const nueva = Math.max(0, (current[tipo] ?? 0) + delta);
                // no exceder cantidadPorSabor en total
                const otrasTipos = TIPOS_PAN.filter((t) => t !== tipo);
                const sumaOtras = otrasTipos.reduce((acc, t) => acc + (current[t] ?? 0), 0);
                const clampada = Math.min(nueva, cantidadPorSabor - sumaOtras);
                return { ...entry, panCantidades: { ...current, [tipo]: clampada } };
              }),
            };
          });
        };

        const setTipoPan = (uid: number, tipo: string) => {
          setSaborModal((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              selected: prev.selected.map((entry) => {
                if (entry.uid !== uid) return entry;
                if (prev.panMode === 'single') return { ...entry, tipoPan: [tipo] };
                const yaEsta = entry.tipoPan.includes(tipo);
                return { ...entry, tipoPan: yaEsta ? entry.tipoPan.filter((t) => t !== tipo) : [...entry.tipoPan, tipo] };
              }),
            };
          });
        };

        const confirmar = () => {
          if (esBundle) {
            if (!permiteSumar(saborModal.productId)) return;
            const key = `${saborModal.productId}__bdl__${Date.now()}`;
            setCarrito((prev) => ({ ...prev, [key]: 1 }));
            const bundleEntries: BundleSabor[] = [];
            selected.forEach((s) => {
              if (s.panCantidades) {
                TIPOS_PAN.forEach((tipo) => {
                  const cant = s.panCantidades![tipo] ?? 0;
                  if (cant > 0) bundleEntries.push({ sabor: s.sabor, tipoPan: tipo, cantidad: cant });
                });
              } else {
                bundleEntries.push({ sabor: s.sabor, tipoPan: s.tipoPan.join(' y '), cantidad: cantidadPorSabor });
              }
            });
            setCarritoBundle((prev) => ({ ...prev, [key]: bundleEntries }));
            setLastAddedId(saborModal.productId);
            window.setTimeout(() => setLastAddedId(null), 400);
          } else {
            selected.forEach((s) => addToCart(saborModal.productId, s.sabor, s.tipoPan.join(' y '), 1));
          }
          setSaborModal(null);
        };

        return (
          <Hoja
            onCerrar={() => setSaborModal(null)}
            titulo={product?.nombre ?? 'Elegí los sabores'}
            subtitulo={
              <span className="flex flex-wrap items-center gap-x-2">
                <span>
                  {maxSabores} sabor{maxSabores !== 1 ? 'es' : ''} · {cantidadPorSabor} unidades por sabor
                </span>
                <span className="font-bold tabular-nums text-tv-tinta">
                  Elegiste {selected.length} de {maxSabores}
                </span>
              </span>
            }
            pie={
              <button
                type="button"
                onClick={confirmar}
                disabled={!listo || comboBloqueado(saborModal.productId)}
                className="tv-btn-primario tv-press w-full"
              >
                {comboBloqueado(saborModal.productId)
                  ? MENSAJE_LIMITE_COMBOS
                  : selected.length === 0
                  ? 'Elegí un sabor para empezar'
                  : selected.some((s) => s.tipoPan.length === 0 && !s.panCantidades)
                  ? 'Elegí el tipo de pan'
                  : selected.length < maxSabores
                  ? `Elegí ${maxSabores - selected.length} sabor${maxSabores - selected.length !== 1 ? 'es' : ''} más`
                  : 'Agregar al pedido'}
              </button>
            }
          >
            <ul className="space-y-2">
              {VARIEDADES_CATEGORIZADAS.filter((g) => g.label === 'Sandwiches').flatMap((g) => g.opciones).map((opcion) => {
                const entradas = selected.filter((s) => s.sabor === opcion.value);
                const yaElegido = entradas.length > 0;
                const sinCupo = selected.length >= maxSabores;
                const deshabilitado = !yaElegido && sinCupo;
                return (
                  <li
                    key={opcion.value}
                    className={`overflow-hidden rounded-2xl border-2 transition-colors ${
                      yaElegido
                        ? 'border-tv-cafe bg-tv-accion/6'
                        : deshabilitado
                        ? 'border-tv-borde bg-tv-canvas opacity-50'
                        : 'border-tv-borde bg-tv-superficie'
                    }`}
                  >
                    <div className="flex min-h-14 items-center gap-2 py-1.5 pl-4 pr-1.5">
                      <span className={`flex-1 text-base font-bold ${deshabilitado ? 'text-tv-tinta-3' : 'text-tv-tinta'}`}>
                        {opcion.value}
                        {'veggie' in opcion && opcion.veggie && (
                          <span className="ml-2 rounded-full bg-tv-ok-suave px-2 py-0.5 align-middle text-xs font-bold text-tv-ok">Veggie</span>
                        )}
                      </span>
                      {yaElegido && esBundle && (
                        <span className="rounded-full bg-tv-manteca px-2 py-0.5 text-sm font-bold tabular-nums text-tv-cafe">
                          {entradas.length * cantidadPorSabor} u.
                        </span>
                      )}
                      {yaElegido ? (
                        <button
                          type="button"
                          onClick={() => agregarSabor(opcion.value)}
                          disabled={sinCupo}
                          title={sinCupo ? 'Ya completaste los sabores' : 'Elegir de nuevo este sabor'}
                          className="tv-press inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold text-tv-cafe transition-colors hover:bg-tv-accion/10 disabled:opacity-35"
                        >
                          <Plus className="h-4 w-4" strokeWidth={3.5} /> Repetir
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => agregarSabor(opcion.value)}
                          disabled={sinCupo}
                          aria-label={`Elegir ${opcion.value}`}
                          className="tv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tv-accion text-tv-sobre-accion transition-colors hover:bg-tv-accion-hover disabled:opacity-35"
                        >
                          <Plus className="h-[1.15rem] w-[1.15rem]" strokeWidth={3.5} />
                        </button>
                      )}
                    </div>
                    {/* Una fila de pan por cada vez que se eligió el sabor */}
                    {entradas.map((s, orden) => (
                      <div
                        key={s.uid}
                        className={`border-t border-tv-cafe/15 px-4 py-3 transition-colors duration-700 ${
                          saborRecienAgregado === s.uid ? 'bg-tv-accion/12' : 'bg-transparent'
                        }`}
                      >
                        {entradas.length > 1 && (
                          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-tv-cafe">Selección {orden + 1}</p>
                        )}
                        {s.panCantidades ? (
                          // Bundle + multi: cantidad por tipo de pan
                          <div className="space-y-2">
                            {TIPOS_PAN.map((tipo) => {
                              const cant = s.panCantidades![tipo] ?? 0;
                              const suma = TIPOS_PAN.reduce((acc, t) => acc + (s.panCantidades![t] ?? 0), 0);
                              return (
                                <div key={tipo} className="flex items-center justify-between gap-2">
                                  <span className="text-base font-semibold text-tv-tinta">{tipo}</span>
                                  <div className="inline-flex items-center rounded-full border border-tv-borde bg-tv-superficie">
                                    <button
                                      type="button"
                                      onClick={() => setPanCantidad(s.uid, tipo, -1)}
                                      disabled={cant <= 0}
                                      aria-label={`Quitar uno de ${tipo}`}
                                      className="tv-press flex h-11 w-11 items-center justify-center rounded-full text-tv-cafe transition-colors hover:bg-tv-manteca disabled:opacity-30"
                                    >
                                      <Minus className="h-4 w-4" strokeWidth={3.5} />
                                    </button>
                                    <span className="min-w-7 text-center text-base font-extrabold tabular-nums text-tv-tinta">{cant}</span>
                                    <button
                                      type="button"
                                      onClick={() => setPanCantidad(s.uid, tipo, 1)}
                                      disabled={suma >= cantidadPorSabor}
                                      aria-label={`Sumar uno de ${tipo}`}
                                      className="tv-press flex h-11 w-11 items-center justify-center rounded-full text-tv-cafe transition-colors hover:bg-tv-manteca disabled:opacity-30"
                                    >
                                      <Plus className="h-4 w-4" strokeWidth={3.5} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                            {TIPOS_PAN.reduce((acc, t) => acc + (s.panCantidades![t] ?? 0), 0) !== cantidadPorSabor && (
                              <p className="text-sm font-semibold text-tv-aviso">
                                Repartí las {cantidadPorSabor} unidades entre los tipos de pan
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {TIPOS_PAN.map((tipo) => {
                              const activo = s.tipoPan.includes(tipo);
                              return (
                                <button
                                  key={tipo}
                                  type="button"
                                  onClick={() => setTipoPan(s.uid, tipo)}
                                  aria-pressed={activo}
                                  className={`tv-press min-h-11 rounded-xl border-2 px-3 text-sm font-bold transition-colors ${
                                    activo
                                      ? 'border-tv-accion bg-tv-accion text-tv-sobre-accion'
                                      : 'border-tv-borde bg-tv-superficie text-tv-tinta hover:border-tv-borde-campo'
                                  }`}
                                >
                                  {tipo}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          {!s.panCantidades && s.tipoPan.length === 0 ? (
                            <p className="text-sm font-semibold text-tv-aviso">
                              {panMode === 'multi' ? 'Podés elegir uno o ambos tipos de pan' : 'Elegí el tipo de pan'}
                            </p>
                          ) : <span />}
                          <button
                            type="button"
                            onClick={() => quitarSabor(s.uid)}
                            className="tv-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-tv-error transition-colors hover:bg-tv-error-suave"
                          >
                            <X className="h-4 w-4" strokeWidth={2.5} /> Quitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
          </Hoja>
        );
      })()}

      {showConfirmModal && (() => {
        const esDelivery = modalidadEntrega === 'delivery';
        const pasoNombre = Boolean(clienteNombre.trim());
        const pasoEntrega = Boolean(modalidadEntrega) && (!esDelivery || (Boolean(coordsDireccion) && !direccionFueraDeZona));
        const pasoHorario = modalidadEntrega !== null && horarioDeEntregaCompleto(modalidadEntrega, fechaPedido, franjaHoraria);
        const pasoPago = Boolean(medioPago);
        const bloqueadoEnvio = esDelivery && (!coordsDireccion || direccionFueraDeZona);
        const totalConEnvio = totalCarrito + (esDelivery ? deliveryCost : 0);
        const queSigue = !pasoNombre
          ? 'Escribí tu nombre para empezar.'
          : !modalidadEntrega
          ? 'Elegí si lo retirás o te lo enviamos.'
          : esDelivery && direccionFueraDeZona
          ? 'Esa dirección está fuera de la zona de envío.'
          : esDelivery && !coordsDireccion
          ? 'Elegí tu dirección de la lista de sugerencias.'
          : !pasoHorario
          ? esDelivery ? 'Elegí la fecha y el horario de entrega.' : 'Si elegiste fecha, elegí también el horario.'
          : !pasoPago
          ? 'Elegí cómo pagás.'
          : 'Se abre WhatsApp con tu pedido listo para mandar.';

        return (
          <Hoja
            onCerrar={() => setShowConfirmModal(false)}
            bloqueada={confirming}
            ancho="lg"
            titulo="Finalizar pedido"
            subtitulo={`${totalUnidadesCarrito} ${totalUnidadesCarrito === 1 ? 'producto' : 'productos'} · ${formatCurrency(totalCarrito)}`}
            etiquetaCerrar="Volver al pedido"
            pie={
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-base font-semibold text-tv-tinta-2">
                    {esDelivery ? 'Total con envío' : 'Total a pagar'}
                  </span>
                  <span className="text-2xl font-extrabold tabular-nums text-tv-tinta">{formatCurrency(totalConEnvio)}</span>
                </div>
                <button
                  type="button"
                  disabled={confirming || bloqueadoEnvio}
                  onClick={() => void confirmarCompra()}
                  className="tv-btn-primario tv-btn-whatsapp tv-press mt-3 w-full"
                >
                  {confirming ? (
                    <>
                      <LoaderCircle className="h-5 w-5 animate-spin" /> Enviando pedido
                    </>
                  ) : (
                    <>
                      <MessageCircle className="h-5 w-5" strokeWidth={2.25} /> Enviar pedido por WhatsApp
                    </>
                  )}
                </button>
                <p className="mt-2 text-center text-sm text-tv-tinta-2" aria-live="polite">{queSigue}</p>
              </div>
            }
          >
            <div className="divide-y divide-tv-borde">
              <Paso numero={1} titulo="Tu nombre" completo={pasoNombre} ayuda="Así sabemos de quién es el pedido.">
                <label htmlFor="tv-cliente-nombre" className="sr-only">¿Cómo es tu nombre?</label>
                <input
                  id="tv-cliente-nombre"
                  type="text"
                  value={clienteNombre}
                  onChange={(e) => setClienteNombre(e.target.value)}
                  autoComplete="name"
                  placeholder="Tu nombre"
                  className="tv-campo"
                />
              </Paso>

              <Paso
                numero={2}
                titulo="¿Cómo lo recibís?"
                completo={pasoEntrega}
                bloqueado={!pasoNombre}
                ayuda={!pasoNombre ? 'Primero escribí tu nombre.' : undefined}
              >
                <div role="radiogroup" aria-label="Modalidad de entrega" className="grid gap-2 sm:grid-cols-2">
                  <Opcion
                    seleccionada={modalidadEntrega === 'takeaway'}
                    onClick={() => {
                      setModalidadEntrega('takeaway');
                      setMedioPago(null);
                    }}
                    disabled={!pasoNombre}
                    icono={<Store className="h-5 w-5" strokeWidth={2.25} />}
                    titulo="Retiro en sucursal"
                    detalle={branchLabel(currentBranch)}
                  />
                  <Opcion
                    seleccionada={modalidadEntrega === 'delivery'}
                    onClick={() => {
                      setModalidadEntrega('delivery');
                      setMedioPago('transferencia');
                      // El corte solo corre para envíos: recién acá tiene
                      // sentido avisarlo. El efecto de fechaPedido ya empujó
                      // la fecha al día siguiente, esto lo explica.
                      if (pasoElCierreDePedidos()) avisarCorteEnvio();
                    }}
                    disabled={!pasoNombre}
                    icono={<Bike className="h-5 w-5" strokeWidth={2.25} />}
                    titulo="Envío a domicilio"
                    detalle={`Solo a la mañana · ${formatCurrency(deliveryCost)}`}
                  />
                </div>

                {modalidadEntrega === 'takeaway' && (
                  <p className="mt-3 flex items-start gap-2 text-sm text-tv-tinta-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tv-cafe" strokeWidth={2.25} />
                    {normalizeAddressLabel(branchAddress(currentBranch))}
                  </p>
                )}

                {esDelivery && (
                  <div className="mt-4">
                    <label htmlFor="tv-direccion" className="tv-etiqueta">Dirección de entrega</label>
                    <input
                      id="tv-direccion"
                      type="text"
                      value={direccionEntrega}
                      onFocus={() => setShowAddressSuggestions(true)}
                      onChange={(e) => {
                        setDireccionEntrega(e.target.value);
                        setShowAddressSuggestions(true);
                        setDireccionFueraDeZona(false);
                        // Al editar a mano se pierde la validación: hay que reelegir de la lista.
                        setCoordsDireccion(null);
                      }}
                      autoComplete="street-address"
                      placeholder="Calle y número"
                      className="tv-campo"
                    />
                    {showAddressSuggestions && (addressLoading || addressSuggestions.length > 0) && (
                      <div className="mt-2 max-h-56 overflow-y-auto rounded-2xl border border-tv-borde bg-tv-superficie shadow-[var(--tv-sombra)]">
                        {addressLoading ? (
                          <p className="flex items-center gap-2 px-4 py-3 text-sm text-tv-tinta-2">
                            <LoaderCircle className="h-4 w-4 animate-spin" /> Buscando direcciones
                          </p>
                        ) : (
                          addressSuggestions.map((suggestion, index) => (
                            <button
                              key={`${suggestion.lat}-${suggestion.lon}-${index}`}
                              type="button"
                              onClick={() => {
                                setDireccionEntrega(suggestion.displayName);
                                setShowAddressSuggestions(false);
                                setCoordsDireccion({ lat: suggestion.lat, lon: suggestion.lon });
                                setDireccionFueraDeZona(!isDentroDeZonaEnvio(suggestion.lat, suggestion.lon));
                              }}
                              className="flex min-h-12 w-full items-start gap-2.5 border-b border-tv-borde px-4 py-3 text-left text-sm text-tv-tinta transition-colors last:border-b-0 hover:bg-tv-manteca"
                            >
                              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tv-tinta-3" />
                              {suggestion.displayName}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                    <div className="mt-3">
                      {direccionFueraDeZona ? (
                        <Aviso tono="error">
                          Esta dirección está fuera de nuestra zona de envíos. No podemos entregar ahí; podés elegir retiro en el local.
                        </Aviso>
                      ) : coordsDireccion ? (
                        <Aviso tono="ok">Dirección dentro de la zona de envío.</Aviso>
                      ) : (
                        <p className="text-sm text-tv-tinta-2">
                          Elegí tu dirección de la lista. Solo enviamos dentro del área delimitada por{' '}
                          <span className="font-semibold text-tv-tinta">Av. Avellaneda, General Paz, Av. América y España</span>.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </Paso>

              <Paso
                numero={3}
                titulo="¿Para cuándo?"
                completo={pasoHorario && (Boolean(fechaPedido) || !esDelivery)}
                bloqueado={!pasoNombre}
                ayuda={
                  esDelivery
                    ? 'Para envío, la fecha y el horario son obligatorios.'
                    : 'Para retiro es opcional. Si elegís fecha, elegí también el horario.'
                }
              >
                <label htmlFor="tv-fecha" className="sr-only">¿Para qué fecha es el pedido?</label>
                <input
                  id="tv-fecha"
                  type="date"
                  value={fechaPedido}
                  onChange={(e) => setFechaPedido(e.target.value)}
                  min={getFechaMinPedido(modalidadEntrega)}
                  disabled={!pasoNombre}
                  className="tv-campo"
                />

                {fechaPedido && (
                  <div className="mt-4">
                    {franjasDelDia.length === 0 ? (
                      <Aviso tono="aviso">No quedan horarios para esa fecha. Elegí un día siguiente.</Aviso>
                    ) : (
                      <>
                        {/* Agrupado por turno: son dos tandas distintas del día,
                            no cuatro opciones sueltas. */}
                        <div className="space-y-3">
                          {porTurno(franjasDelDia).map(({ turno, label, franjas: delTurno }) => (
                            <div key={turno}>
                              <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-tv-cafe">
                                {turno === 'manana' ? (
                                  <Sun className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                                ) : (
                                  <Sunset className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                                )}
                                {label}
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                {delTurno.map((franja) => {
                                  const elegida = franjaHoraria === franja.id;
                                  return (
                                    <button
                                      key={franja.id}
                                      type="button"
                                      onClick={() => setFranjaHoraria(franja.id)}
                                      aria-pressed={elegida}
                                      className={`tv-press min-h-12 rounded-xl border-2 px-3 text-base font-bold tabular-nums transition-colors ${
                                        elegida
                                          ? 'border-tv-accion bg-tv-accion text-tv-sobre-accion'
                                          : 'border-tv-borde bg-tv-superficie text-tv-tinta hover:border-tv-borde-campo'
                                      }`}
                                    >
                                      {franja.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                        {/* Se explica por que faltan las franjas de tarde. Sin
                            esto el cliente ve dos botones y cree que es un error. */}
                        {soloManana(fechaPedido, feriados) ? (
                          <p className="mt-2 text-sm text-tv-tinta-2">
                            {new Date(`${fechaPedido}T12:00:00Z`).getUTCDay() === 0 ? 'Los domingos' : 'Los feriados'}{' '}
                            entregamos solo por la mañana.
                          </p>
                        ) : esDelivery && (
                          <p className="mt-2 text-sm text-tv-tinta-2">Los envíos se entregan solo por la mañana.</p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </Paso>

              <Paso
                numero={4}
                titulo="¿Cómo pagás?"
                completo={pasoPago}
                bloqueado={!modalidadEntrega}
                ayuda={!modalidadEntrega ? 'Aparece cuando elegís cómo lo recibís.' : esDelivery ? 'Los envíos se pagan por transferencia.' : undefined}
              >
                {modalidadEntrega && (
                  <>
                    <div role="radiogroup" aria-label="Medio de pago" className={`grid gap-2 ${modalidadEntrega === 'takeaway' ? 'sm:grid-cols-2' : ''}`}>
                      <Opcion
                        seleccionada={medioPago === 'transferencia'}
                        onClick={() => setMedioPago('transferencia')}
                        icono={<Landmark className="h-5 w-5" strokeWidth={2.25} />}
                        titulo="Transferencia"
                      />
                      {modalidadEntrega === 'takeaway' && (
                        <Opcion
                          seleccionada={medioPago === 'efectivo'}
                          onClick={() => setMedioPago('efectivo')}
                          icono={<Banknote className="h-5 w-5" strokeWidth={2.25} />}
                          titulo="Efectivo"
                          detalle="Pagás al retirar."
                        />
                      )}
                    </div>
                    {medioPago === 'transferencia' && (
                      <div className="mt-3">
                        <Aviso>
                          Para confirmar tu compra, transferí al alias <strong className="font-mono">{transferAlias}</strong>.
                        </Aviso>
                      </div>
                    )}
                    {esDelivery && (
                      <p className="mt-2 text-sm text-tv-tinta-2">
                        Costo de envío: <strong className="tabular-nums text-tv-tinta">{formatCurrency(deliveryCost)}</strong>
                      </p>
                    )}
                  </>
                )}
              </Paso>

              <div className="py-5">
                <label htmlFor="tv-nota" className="tv-etiqueta">
                  Nota para el local <span className="font-normal text-tv-tinta-3">(opcional)</span>
                </label>
                <textarea
                  id="tv-nota"
                  value={notaCliente}
                  onChange={(e) => setNotaCliente(e.target.value)}
                  placeholder="Ej: sin mayonesa, tocar timbre"
                  rows={2}
                  className="tv-campo resize-none"
                />
              </div>
            </div>
          </Hoja>
        );
      })()}

      {/* Corte de las 13 hs: se avisa solo cuando el cliente elige envío, que es
          la única modalidad a la que le corre. Es un aviso aparte y no un texto
          al pie porque llega junto con un cambio de fecha que ya se aplicó. */}
      {showCorteEnvioModal && (
        <Hoja
          onCerrar={() => setShowCorteEnvioModal(false)}
          ancho="sm"
          capa="alta"
          pie={
            <button type="button" onClick={() => setShowCorteEnvioModal(false)} className="tv-btn-primario tv-press w-full">
              Entendido
            </button>
          }
        >
          <div className="flex flex-col items-center text-center">
            <span className="tv-aparece flex h-16 w-16 items-center justify-center rounded-full bg-tv-aviso-suave text-tv-aviso">
              <Clock className="h-8 w-8" strokeWidth={2} />
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-tv-tinta">Ya pasaron las 13 hs</h2>
            <p className="mt-2 text-base leading-snug text-tv-tinta-2">
              Los pedidos <strong className="text-tv-tinta">con envío</strong> tomados después de las 13 hs se programan
              para el <strong className="text-tv-tinta">día siguiente</strong>.
            </p>
            <p className="mt-2 text-base leading-snug text-tv-tinta-2">
              Si lo querés para hoy, elegí <strong className="text-tv-tinta">Retiro en sucursal</strong>.
            </p>
          </div>
        </Hoja>
      )}

      {showHorarioModal && (
        <Hoja
          onCerrar={() => setShowHorarioModal(false)}
          ancho="sm"
          pie={
            <button type="button" onClick={() => setShowHorarioModal(false)} className="tv-btn-primario tv-press w-full">
              Entendido
            </button>
          }
        >
          <div className="flex flex-col items-center text-center">
            <span className="tv-aparece flex h-16 w-16 items-center justify-center rounded-full bg-tv-manteca text-tv-cafe">
              <Clock className="h-8 w-8" strokeWidth={2} />
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-tv-tinta">Horario de pedidos</h2>
          </div>
          <div className="mt-4 space-y-3">
            {[
              { dias: 'Lunes a sábado', franjas: FRANJAS },
              { dias: 'Domingos y feriados', franjas: FRANJAS.filter((f) => f.turno === 'manana') },
            ].map(({ dias, franjas }) => (
              <div key={dias} className="rounded-2xl bg-tv-canvas px-4 py-3">
                <p className="text-sm font-extrabold text-tv-tinta">{dias}</p>
                {porTurno(franjas).map(({ turno, label, franjas: delTurno }) => (
                  <div key={turno} className="mt-2 flex items-start gap-2.5">
                    {/* El ícono hace el trabajo de un vistazo; la palabra
                        queda para confirmar, no para tener que leerla. */}
                    <span className="mt-0.5 text-tv-cafe" aria-hidden="true">
                      {turno === 'manana' ? <Sun className="h-4 w-4" strokeWidth={2.25} /> : <Sunset className="h-4 w-4" strokeWidth={2.25} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-tv-tinta-2">{label}</p>
                      <p className="text-base tabular-nums text-tv-tinta">
                        {delTurno.map((f) => f.label.replace(' hs', '')).join('  ·  ')} hs
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm leading-snug text-tv-tinta-2">
            Los <strong className="text-tv-tinta">envíos</strong> se entregan solo <strong className="text-tv-tinta">a la mañana</strong>, y los
            pedidos con envío tomados después de las <strong className="text-tv-tinta">13 hs</strong> se programan para
            el <strong className="text-tv-tinta">día siguiente</strong>. El <strong className="text-tv-tinta">retiro en el local</strong> se puede
            pedir para hoy a cualquier hora, mientras quede algún horario disponible.
          </p>
        </Hoja>
      )}

      {/* Detalle del producto */}
      {detalleItem && (() => {
        const esPromo = promoIds.has(detalleItem.id);
        const promo = esPromo ? promos.find((p) => p.id === detalleItem.id) : undefined;
        const requiereSeleccion =
          !esPromo && (requiereSeleccionDeSabor(detalleItem) || requiereSeleccionDePan(detalleItem));
        const agotado = !esPromo && (detalleItem.stockByBranch[currentBranch] ?? 0) <= 0;
        const inCart = esPromo
          ? (carritoPromos[detalleItem.id] || 0)
          : requiereSeleccion
          ? Object.entries(carrito)
              .filter(([k]) => k.startsWith(`${detalleItem.id}__`))
              .reduce((sum, [, q]) => sum + q, 0)
          : (carrito[detalleItem.id] || 0);

        const restar = (onRestar: () => void) =>
          inCart > 0 && (
            <div className="inline-flex shrink-0 items-center rounded-2xl border border-tv-borde">
              <button
                type="button"
                onClick={onRestar}
                aria-label={`Quitar uno de ${detalleItem.nombre}`}
                className="tv-press flex h-[3.25rem] w-12 items-center justify-center rounded-2xl text-tv-cafe transition-colors hover:bg-tv-manteca"
              >
                <Minus className="h-5 w-5" strokeWidth={3.5} />
              </button>
              <span className="min-w-8 pr-3 text-center text-lg font-extrabold tabular-nums text-tv-tinta">
                <span key={inCart} className="tv-cuenta">{inCart}</span>
              </span>
            </div>
          );

        return (
          <Hoja
            onCerrar={() => setDetalleItem(null)}
            sinEncabezado
            pie={
              agotado ? (
                <button type="button" onClick={() => setDetalleItem(null)} className="tv-btn-secundario tv-press w-full">
                  Volver a la tienda
                </button>
              ) : esPromo ? (
                <div className="flex items-center gap-3">
                  {restar(() => removePromoFromCart(detalleItem.id))}
                  <button
                    type="button"
                    onClick={() => promo && addPromoToCart(promo)}
                    disabled={comboBloqueado(detalleItem.id)}
                    className="tv-btn-primario tv-press flex-1"
                  >
                    {inCart > 0 ? 'Agregar otra' : 'Agregar al pedido'}
                  </button>
                </div>
              ) : requiereSeleccion ? (
                <button
                  type="button"
                  disabled={comboBloqueado(detalleItem.id)}
                  onClick={() => {
                    if (requiereSeleccionDePan(detalleItem)) {
                      setPanModal({ productId: detalleItem.id });
                    } else {
                      setSaborModal({ productId: detalleItem.id, maxSabores: getSaboresCount(detalleItem.nombre), totalUnidades: getTotalUnidades(detalleItem), panMode: getPanMode(detalleItem), selected: [] });
                    }
                    setDetalleItem(null);
                  }}
                  className="tv-btn-primario tv-press w-full"
                >
                  {requiereSeleccionDePan(detalleItem) ? 'Elegir el pan' : 'Elegir sabores'}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  {restar(() => removeFromCart(detalleItem.id))}
                  <button
                    type="button"
                    onClick={() => addToCart(detalleItem.id)}
                    disabled={comboBloqueado(detalleItem.id)}
                    className="tv-btn-primario tv-press flex-1"
                  >
                    {inCart > 0 ? 'Agregar otro' : 'Agregar al pedido'}
                  </button>
                </div>
              )
            }
          >
            <div className="relative aspect-[4/3] w-full bg-tv-manteca">
              {detalleItem.imagenUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={detalleItem.imagenUrl} alt={detalleItem.nombre} className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full" />
              )}
              <button
                type="button"
                onClick={() => setDetalleItem(null)}
                aria-label="Cerrar"
                className="tv-press absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-tv-superficie text-tv-tinta shadow-[var(--tv-sombra)] transition-colors hover:bg-tv-manteca"
              >
                <X className="h-5 w-5" strokeWidth={2.25} />
              </button>
            </div>

            <div className="p-5">
              {detalleItem.etiqueta && (
                <span className="mb-2 inline-flex rounded-full bg-tv-aviso-suave px-2.5 py-0.5 text-sm font-bold text-tv-aviso">
                  {detalleItem.etiqueta}
                </span>
              )}
              <p className="text-sm font-semibold text-tv-cafe">{detalleItem.categoria}</p>
              <h2 className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-tv-tinta">{detalleItem.nombre}</h2>
              {detalleItem.unidadDeVenta && <p className="mt-1 text-base text-tv-tinta-2">{detalleItem.unidadDeVenta}</p>}
              {detalleItem.descripcion ? (
                <p className="mt-3 max-w-[65ch] whitespace-pre-line text-base leading-relaxed text-tv-tinta-2">{detalleItem.descripcion}</p>
              ) : (
                <p className="mt-3 text-base text-tv-tinta-3">Este producto todavía no tiene descripción.</p>
              )}
              <p className={`mt-4 text-3xl font-extrabold tabular-nums ${esPromo ? 'text-tv-cafe' : 'text-tv-tinta'}`}>
                {esPromo && detalleItem.precio <= 0 ? 'Consultar' : formatCurrency(detalleItem.precio)}
              </p>
              {agotado && <p className="mt-1 text-base font-semibold text-tv-error">No disponible hoy en esta sucursal.</p>}
              {!agotado && comboBloqueado(detalleItem.id) && (
                <div className="mt-3">
                  <Aviso tono="aviso">{MENSAJE_LIMITE_COMBOS}</Aviso>
                </div>
              )}
            </div>
          </Hoja>
        );
      })()}

      {/* Promos del día */}
      {showPromosModal && (
        <Hoja
          onCerrar={() => setShowPromosModal(false)}
          titulo="Promos del día"
          subtitulo="Precios especiales de Las Delicias. Sujeto a disponibilidad."
          pie={
            Object.values(carritoPromos).some((q) => q > 0) ? (
              <button type="button" onClick={() => setShowPromosModal(false)} className="tv-btn-primario tv-press w-full">
                Seguir comprando
              </button>
            ) : undefined
          }
        >
          {sinLugarParaCombos && (
            <div className="mb-3" aria-live="polite">
              <Aviso tono="aviso">{MENSAJE_LIMITE_COMBOS}</Aviso>
            </div>
          )}
          <ul className="divide-y divide-tv-borde">
            {promos.map((promo) => {
              const qty = carritoPromos[promo.id] || 0;
              return (
                <li key={promo.id} className="py-4 first:pt-0">
                  {promo.foto_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={promo.foto_url} alt={promo.nombre} className="mb-3 h-40 w-full rounded-2xl object-cover" />
                  )}
                  <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      {qty > 0 && (
                        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-tv-ok-suave px-2 py-0.5 text-xs font-bold text-tv-ok">
                          <Check className="h-3 w-3" strokeWidth={3} /> En tu pedido
                        </span>
                      )}
                      <p className="text-lg font-extrabold leading-tight text-tv-tinta">{promo.nombre}</p>
                      {promo.descripcion && <p className="mt-1 text-sm leading-relaxed text-tv-tinta-2">{promo.descripcion}</p>}
                      {promo.precio > 0 && (
                        <p className="mt-2 text-2xl font-extrabold tabular-nums text-tv-cafe">{formatCurrency(promo.precio)}</p>
                      )}
                    </div>
                    <div className="shrink-0">
                      <ControlCantidad
                        cantidad={qty}
                        nombre={promo.nombre}
                        onAgregar={() => addPromoToCart(promo)}
                        onQuitar={() => removePromoFromCart(promo.id)}
                        deshabilitarAgregar={sinLugarParaCombos}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Hoja>
      )}

      {/* Pedido enviado */}
      {confirmedOrder && (
        <ModalPortal>
          <div className="tienda fixed inset-0 z-[99999] overflow-y-auto overflow-x-hidden bg-tv-canvas px-4 py-10">
            <div className="flex min-h-full items-center">
              <EstadoCentral
                ilustracion={
                  <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-tv-ok-suave text-tv-ok">
                    <Check className="h-12 w-12" strokeWidth={2.5} />
                  </span>
                }
                titulo="¡Pedido enviado!"
              >
                <p className="mt-2 text-base text-tv-tinta-2">
                  Tu pedido <span className="font-extrabold tabular-nums text-tv-tinta">#{confirmedOrder.id.toUpperCase()}</span> quedó
                  registrado. Mandá el mensaje que se abrió en WhatsApp y te confirmamos por ahí.
                </p>

                <div className="mt-6 w-full rounded-3xl border border-tv-borde bg-tv-superficie p-5 text-left">
                  <p className="text-base font-extrabold text-tv-tinta">Detalle del pedido</p>
                  {confirmedOrder.fechaPedido && (
                    <p className="mt-1 text-sm text-tv-tinta-2">
                      {new Date(confirmedOrder.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      {labelFranja(confirmedOrder.franjaHoraria) ? ` · Horario: ${labelFranja(confirmedOrder.franjaHoraria)}` : ''}
                    </p>
                  )}
                  <ul className="mt-3 space-y-2">
                    {confirmedOrder.items.map((item, i) => (
                      <li key={i} className="flex justify-between gap-3 text-sm text-tv-tinta-2">
                        <span className="min-w-0">{item.cantidad} × {item.nombre}</span>
                        <span className="shrink-0 font-bold tabular-nums text-tv-tinta">{formatCurrency(item.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                  {confirmedOrder.costoEnvio > 0 && (
                    <div className="mt-3 flex justify-between gap-3 border-t border-tv-borde pt-3 text-sm">
                      <span className="text-tv-tinta-2">Costo de envío</span>
                      <span className="font-bold tabular-nums text-tv-tinta">{formatCurrency(confirmedOrder.costoEnvio)}</span>
                    </div>
                  )}
                  <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-tv-borde pt-3">
                    <span className="text-base font-bold text-tv-tinta">Total</span>
                    <span className="text-xl font-extrabold tabular-nums text-tv-tinta">
                      {formatCurrency(confirmedOrder.total + confirmedOrder.costoEnvio)}
                    </span>
                  </div>
                  {confirmedOrder.nota && (
                    <p className="mt-3 text-sm text-tv-tinta-2">
                      <span className="font-semibold text-tv-tinta">Nota:</span> {confirmedOrder.nota}
                    </p>
                  )}
                </div>

                <button type="button" onClick={() => setConfirmedOrder(null)} className="tv-btn-primario tv-press mt-6 h-14 w-full">
                  Hacer otro pedido
                </button>
              </EstadoCentral>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
