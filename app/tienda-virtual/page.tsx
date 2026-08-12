'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Bike, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Landmark, MessageCircle, Search, ShoppingCart, Store, Tag, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import { generateSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { usePauseOffscreen } from '@/hooks/usePauseOffscreen';
import { VARIEDADES_CATEGORIZADAS } from '@/lib/variedades';
import { TIPOS_PAN } from '@/lib/pedidos/form-constants';
import { hoyIsoLocal, horaAhoraLocal, sumarDias } from '@/lib/fechas';
import {
  CIERRE_PEDIDOS_HORA,
  FRANJAS,
  cierreAplicaA,
  franjasDisponibles,
  labelFranja,
  porTurno,
  soloManana,
  type ModalidadEntrega,
} from '@/lib/tiendaVirtual/franjas';
import { fetchFeriados } from '@/lib/tiendaVirtual/feriados';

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
const PROMOS_SECCION = 'Promos';

/**
 * Chip de la seccion Promos. Es el unico con animacion: entre seis categorias
 * iguales, la que tiene la oferta del dia tiene que ganar el ojo primero.
 *
 * Todo el movimiento es decorativo y va en elementos `aria-hidden`. El texto y
 * el rol del boton no dependen de nada de esto, asi que un lector de pantalla
 * lo escucha igual que a los demas chips.
 */
function PromoChip({ activo, onClick }: { activo: boolean; onClick: () => void }) {
  const ref = usePauseOffscreen<HTMLButtonElement>();

  // Las tres estrellas se posicionan a mano y no en un patron regular: puestas
  // simetricas parecen un borde decorativo, salteadas parecen destellos.
  const estrellas = [
    'left-1 top-0.5 text-[9px]',
    'right-2 bottom-0.5 text-[7px]',
    'right-0.5 top-1 text-[8px]',
  ];

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={`tv-promo-chip relative isolate overflow-hidden rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] ${activo
        ? 'bg-brand text-white'
        : 'border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 text-amber-700 hover:from-amber-100 hover:to-orange-100 dark:border-amber-500/40 dark:from-amber-500/10 dark:to-orange-500/10 dark:text-amber-300'
        }`}
    >
      {/* Barrido de luz. -z-10 + isolate para que quede detras del texto sin
          escaparse del stacking context del chip. */}
      <span
        className="tv-shimmer pointer-events-none absolute inset-y-0 -z-10 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent dark:via-white/25"
        aria-hidden="true"
      />
      {estrellas.map((pos, i) => (
        <span
          key={i}
          className={`tv-sparkle pointer-events-none absolute ${pos} ${activo ? 'text-white' : 'text-amber-400'}`}
          aria-hidden="true"
        >
          ✦
        </span>
      ))}
      {PROMOS_SECCION}
    </button>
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

// Zona de envíos: polígono real delimitado por Av. Avellaneda, General Paz,
// Av. América y España. Vértices en [lon, lat], recorriendo el perímetro en orden.
const DELIVERY_ZONE_POLYGON: Array<[number, number]> = [
  [-65.24799554855868, -26.807985454964314], // NO
  [-65.19387972385401, -26.81864012645304], // NE
  [-65.19850178502627, -26.838304614974888], // SE
  [-65.25265968615113, -26.826499944921938], // SO
];

// Bounding box del polígono, para orientar (viewbox) las sugerencias de Nominatim.
const DELIVERY_ZONE_BOUNDS = DELIVERY_ZONE_POLYGON.reduce(
  (acc, [lon, lat]) => ({
    minLat: Math.min(acc.minLat, lat),
    maxLat: Math.max(acc.maxLat, lat),
    minLon: Math.min(acc.minLon, lon),
    maxLon: Math.max(acc.maxLon, lon),
  }),
  { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity }
);

// Ray casting: ¿el punto (lat, lon) cae dentro del polígono de la zona de envíos?
const puntoEnPoligono = (lat: number, lon: number, poly: Array<[number, number]>) => {
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [lonI, latI] = poly[i];
    const [lonJ, latJ] = poly[j];
    const cruza = latI > lat !== latJ > lat && lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI;
    if (cruza) dentro = !dentro;
  }
  return dentro;
};

// Devuelve true solo si hay coordenadas válidas Y caen dentro del polígono.
// Sin coordenadas válidas => false (bloqueo duro: no se puede confirmar el envío).
const isDentroDeZonaEnvio = (lat: string, lon: string) => {
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (Number.isNaN(latNum) || Number.isNaN(lonNum)) return false;
  return puntoEnPoligono(latNum, lonNum, DELIVERY_ZONE_POLYGON);
};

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
  const [confirmedMedioPago, setConfirmedMedioPago] = useState<'transferencia' | 'efectivo' | null>(null);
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

  // Alto real del banner fijo de Instagram, publicado como `--tv-banner-h`.
  //
  // No se puede hardcodear: depende de `env(safe-area-inset-top)` (varía entre
  // un iPhone con notch y un Android), del tamaño de fuente raíz (la tienda lo
  // fuerza a 15.5px) y de si el texto entra en una o dos líneas. Cualquier
  // número fijo deja un túnel de unos píxeles entre el banner y la barra
  // anclada, por el que se ve desfilar el catálogo. Medirlo lo resuelve exacto
  // y se recalcula solo al rotar el teléfono o cambiar el ancho.
  // Es un ref de CALLBACK y no un useEffect con `[]`. Antes de elegir sucursal
  // el componente sale por un return temprano y el banner todavía no existe: un
  // efecto de montaje encontraba el ref en null, salía, y no volvía a correr
  // nunca, así que la variable quedaba sin publicar y el túnel reaparecía. El
  // callback se dispara cuando el nodo se monta de verdad, sea cuando sea.
  const observerRef = useRef<ResizeObserver | null>(null);
  const bannerRef = useCallback((el: HTMLAnchorElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!el) return;
    const publicar = () => {
      document.documentElement.style.setProperty('--tv-banner-h', `${el.offsetHeight}px`);
    };
    publicar();
    // ResizeObserver y no un listener de `resize`: el alto también cambia
    // cuando cambia la safe-area (la barra de URL de Safari que se esconde),
    // sin que haya ningún resize de ventana.
    const observer = new ResizeObserver(publicar);
    observer.observe(el);
    observerRef.current = observer;
  }, []);

  // Estado de desborde de la fila de categorías: si hay chips escondidos a la
  // izquierda o a la derecha. Con esto se dibujan los degradados y las flechas.
  // Sin ellos la fila parece completa y nadie descubre las que faltan — mucho
  // menos con un mouse, que no desliza en horizontal.
  const chipsRef = useRef<HTMLDivElement | null>(null);
  const [chipsDesborde, setChipsDesborde] = useState({ izq: false, der: false });
  const medirChips = useCallback(() => {
    const el = chipsRef.current;
    if (!el) return;
    const restante = el.scrollWidth - el.clientWidth - el.scrollLeft;
    // El margen de 4px absorbe los redondeos subpíxel: sin él la flecha derecha
    // sigue dibujada aunque ya no quede nada que mostrar.
    setChipsDesborde({ izq: el.scrollLeft > 4, der: restante > 4 });
  }, []);
  const chipsObserverRef = useRef<ResizeObserver | null>(null);
  const asignarChipsRef = useCallback((el: HTMLDivElement | null) => {
    chipsObserverRef.current?.disconnect();
    chipsObserverRef.current = null;
    chipsRef.current = el;
    if (!el) return;
    medirChips();
    const observer = new ResizeObserver(medirChips);
    observer.observe(el);
    chipsObserverRef.current = observer;
  }, [medirChips]);
  const desplazarChips = useCallback((direccion: -1 | 1) => {
    const el = chipsRef.current;
    if (!el) return;
    el.scrollBy({ left: direccion * Math.max(160, el.clientWidth * 0.7), behavior: 'smooth' });
  }, []);

  // Mismo tratamiento para la cabecera anclada (buscador + chips): su alto
  // cambia según entren o no los chips y según el ancho. El riel de categorías
  // se cuelga justo debajo, y con un número fijo se le monta encima o le queda
  // un hueco.
  const cabeceraObserverRef = useRef<ResizeObserver | null>(null);
  const cabeceraRef = useCallback((el: HTMLDivElement | null) => {
    cabeceraObserverRef.current?.disconnect();
    cabeceraObserverRef.current = null;
    if (!el) return;
    const publicar = () => {
      document.documentElement.style.setProperty('--tv-cabecera-h', `${el.offsetHeight}px`);
    };
    publicar();
    const observer = new ResizeObserver(publicar);
    observer.observe(el);
    cabeceraObserverRef.current = observer;
  }, []);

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
    return result;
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
          // Prioriza (sin bloquear) resultados dentro de la zona de envíos ampliada.
          viewbox: `${DELIVERY_ZONE_BOUNDS.minLon},${DELIVERY_ZONE_BOUNDS.maxLat},${DELIVERY_ZONE_BOUNDS.maxLon},${DELIVERY_ZONE_BOUNDS.minLat}`,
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
    // La fecha ya era opcional y sigue siéndolo. Lo que no se admite es fecha
    // sin horario: el pedido entraría a la agenda sin saber cuándo entregarlo.
    if (fechaPedido && !franjaHoraria) {
      showToast('Elegí un horario de retiro o envío.', 'error');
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

      const pagoActual = medioPago;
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
      setConfirmedMedioPago(pagoActual);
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
      setConfirming(false);
    }
  };

  const openCheckout = () => {
    setModalidadEntrega(null);
    setMedioPago(null);
    setShowMobileCart(false);
    setShowConfirmModal(true);
  };

  if (settingsLoaded && !storeEnabled) {
    return (
      <div className="app-module mx-auto flex min-h-[80vh] w-full max-w-2xl items-center px-4">
        <ToastContainer />
        <section className="module-hero w-full p-8 text-center">
          <img src="/logo-las-delicias.svg" alt="Las Delicias" className="mx-auto h-40 w-40 object-contain" />
          <h1 className="mt-4 text-2xl font-extrabold text-brand dark:text-dark-accent">Tienda cerrada</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            En este momento no estamos recibiendo pedidos por la tienda virtual. Volvé a intentarlo más tarde.
          </p>
        </section>
      </div>
    );
  }

  if (!selectedBranch) {
    return (
      <div className="relative app-module mx-auto flex min-h-[80vh] w-full max-w-5xl items-center px-3 py-8 sm:px-6 lg:px-8 overflow-x-hidden">
        <style>{`
          @keyframes tv-marquee {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
          .tv-marquee { animation: tv-marquee 18s linear infinite; }

        `}</style>
        {/* Banner scrolling Yerba Buena */}
        <div className="fixed left-0 right-0 top-0 z-50 overflow-hidden bg-brand/90 py-1.5">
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
          <h1 className="mt-2 text-2xl font-extrabold text-brand dark:text-dark-accent sm:text-3xl">Las Delicias, ahora desde tu casa</h1>
          <div className="mx-auto mt-6 max-w-2xl">
            {!branchOptionsLoaded ? (
              <p className="text-sm text-zinc-400 dark:text-zinc-500">Cargando...</p>
            ) : (
              branchOptions
                .filter((option) => option.key !== 'fanzolato')
                .map((option) => (
                  <p key={option.key} className="text-sm text-zinc-600 dark:text-zinc-300 sm:text-base">
                    Estás por ingresar a la tienda virtual de la calle{' '}
                    <span className="font-semibold text-brand dark:text-dark-accent">
                      {normalizeAddressLabel(option.direccion)}
                    </span>.
                  </p>
                ))
            )}
          </div>
        </section>
        {/* Botón ingreso (móvil y desktop) */}
        <div className="fixed bottom-10 left-0 right-0 z-40 flex justify-center px-6">
          <button
            type="button"
            onClick={() => setShowZonaModal(true)}
            className="w-full max-w-xs rounded-full bg-brand px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:bg-brand/90 active:scale-95 sm:w-auto"
          >
            Ingresar a la tienda
          </button>
        </div>

      {/* Modal zona de envíos */}
      {showZonaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={() => setShowZonaModal(false)}>
          <div className="relative w-full max-w-lg rounded-md bg-white shadow-xl dark:bg-zinc-900 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 pt-5 pb-5">
              <h2 className="text-base font-bold text-zinc-800 dark:text-zinc-100">Zona de envíos</h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Realizamos envíos a domicilio dentro del área delimitada por Av. Avellaneda, General Paz, Av. América y España.
              </p>
            </div>

            <div className="flex gap-2 px-5 pb-5">
              <button
                type="button"
                onClick={() => setShowZonaModal(false)}
                className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => { setShowZonaModal(false); changeBranch('don_bosco'); }}
                className="flex-1 rounded-xl bg-brand py-2.5 text-sm font-bold text-white transition hover:bg-brand/90"
              >
                Entrar a la tienda
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    );
  }

  // El padding superior reserva el alto del banner fijo. Sale de la misma
  // medida que usa la barra anclada, así los dos se mueven juntos.
  return (
    <div
      className="app-module mx-auto w-full max-w-screen-2xl space-y-3 px-0 pb-8 sm:px-6 lg:px-8"
      style={{ paddingTop: 'var(--tv-banner-h, 48px)' }}
    >
      <ToastContainer />
      <style>{`
        @keyframes tv-add-bounce {
          0% { transform: scale(1); }
          40% { transform: scale(1.06); box-shadow: 0 0 0 3px rgba(199,122,31,0.3); }
          100% { transform: scale(1); box-shadow: none; }
        }
        .tv-add-bounce { animation: tv-add-bounce 0.35s ease-out; }
        @keyframes tv-confirm-pop {
          0% { transform: scale(0.5); opacity: 0; }
          70% { transform: scale(1.1); }
          100% { transform: scale(1); opacity: 1; }
        }
        .tv-confirm-pop { animation: tv-confirm-pop 0.5s ease-out forwards; }
        @keyframes tv-suggestions-in {
          0% { transform: translateY(100%); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        .tv-suggestions-in { animation: tv-suggestions-in 0.3s ease-out forwards; }
        @keyframes tv-promo-shimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        .tv-promo-shimmer {
          background: linear-gradient(105deg, #3b1f0e 40%, #6b3a1a 50%, #3b1f0e 60%);
          background-size: 200% auto;
          animation: tv-promo-shimmer 3s linear infinite;
        }
        @keyframes tv-promo-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251,191,36,0.5); }
          50% { box-shadow: 0 0 0 6px rgba(251,191,36,0); }
        }
        .tv-promo-pulse { animation: tv-promo-pulse 2s ease-in-out infinite; }
      `}</style>
      <header className="module-hero flex flex-col gap-1.5 px-3 sm:px-0 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-lg font-extrabold leading-tight text-brand dark:text-dark-accent sm:text-2xl md:text-3xl">
              Hacé tu pedido online en Las Delicias
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
              Estás comprando en la sucursal de {normalizeAddressLabel(branchAddress(currentBranch))}
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">

          {/* Buscador y categorías quedan anclados al scrollear: son los controles
              con los que se navega el catálogo, y perderlos obliga a volver arriba
              cada vez. Los márgenes negativos cancelan el p-4 de la section para
              que el fondo tape el catálogo de borde a borde al pasar por debajo.

              El `top` sale de `--tv-banner-h`, que mide el banner fijo de
              Instagram en tiempo real. Con un valor fijo quedaba un túnel de unos
              píxeles entre ambos y se veía pasar el catálogo. El 48px es solo el
              fallback para el primer pintado, antes de que corra la medición. */}
          <div
            ref={cabeceraRef}
            className="sticky z-30 -mx-4 mb-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900"
            style={{ top: 'var(--tv-banner-h, 48px)' }}
          >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim()) setSelectedSeccion(null); }}
              placeholder="Buscar producto o categoria"
              className="w-full rounded-full border border-zinc-200 bg-zinc-50 py-2.5 pl-10 pr-3 text-sm text-zinc-700 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-100 dark:focus:bg-zinc-900"
            />
          </div>

          {/* Categorías en UNA sola fila que se desliza con el dedo. Envueltas
              antes se apilaban en tres renglones y el encabezado se comía media
              pantalla. Los márgenes negativos hacen que la fila arranque y
              termine contra el borde: así se ve que hay más para el costado.
              Promos va primero por ser la que se quiere mirar. */}
          {!query.trim() && secciones.length > 1 && (
            <div className="relative -mx-4 mt-2.5 lg:hidden">
            <div
              ref={asignarChipsRef}
              onScroll={medirChips}
              className="flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {secciones.includes(PROMOS_SECCION) && (
                <div className="shrink-0">
                  <PromoChip
                    activo={selectedSeccion === PROMOS_SECCION}
                    onClick={() => setSelectedSeccion(PROMOS_SECCION === selectedSeccion ? null : PROMOS_SECCION)}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelectedSeccion(null)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${!selectedSeccion ? 'bg-brand text-white' : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'}`}
              >
                Todo
              </button>
              {secciones.filter((s) => s !== PROMOS_SECCION).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSeccion(s === selectedSeccion ? null : s)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${selectedSeccion === s ? 'bg-brand text-white' : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'}`}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Degradados: el borde difuminado dice "esto sigue" sin ocupar
                lugar. Solo del lado donde realmente quedan chips escondidos. */}
            {chipsDesborde.izq && (
              <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white to-transparent dark:from-zinc-900" />
            )}
            {chipsDesborde.der && (
              <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent dark:from-zinc-900" />
            )}

            {/* Flechas solo donde hay puntero: con el dedo se desliza y sobran,
                pero con un mouse no hay forma de scrollear en horizontal y las
                categorías escondidas serían inalcanzables. */}
            {chipsDesborde.izq && (
              <button
                type="button"
                onClick={() => desplazarChips(-1)}
                aria-label="Ver categorías anteriores"
                className="absolute left-1 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-md transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 [@media(hover:hover)]:flex"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            {chipsDesborde.der && (
              <button
                type="button"
                onClick={() => desplazarChips(1)}
                aria-label="Ver más categorías"
                className="absolute right-1 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-md transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 [@media(hover:hover)]:flex"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            </div>
          )}
          </div>

          <div className="lg:flex lg:items-start lg:gap-4">
          {/* ── Paneles flotantes: promos y categorías ───────────────────────
              Siempre visibles, sin tener que abrir nada. Van pegados con
              `sticky` así acompañan el scroll del catálogo.

              El `top` se arma con las dos medidas reales: el banner fijo de
              Instagram más la cabecera anclada, y 12px de aire. Antes era un
              124px calculado a mano que dejó de valer apenas cambió el alto de
              cualquiera de los dos. */}
          <aside
            className="hidden lg:sticky lg:block lg:h-fit lg:w-52 lg:shrink-0 lg:space-y-3"
            style={{ top: 'calc(var(--tv-banner-h, 48px) + var(--tv-cabecera-h, 64px) + 12px)' }}
          >
            {promos.length > 0 && (
              <div className="tv-promo-shimmer overflow-hidden rounded-xl border border-amber-600/30 shadow-lg">
                <p className="px-3 pb-1 pt-3 text-sm font-bold tracking-wide text-amber-400">
                  🔥 Promos del día
                </p>
                <ul className="px-3 pb-2">
                  {promos.slice(0, 4).map((promo) => (
                    <li key={promo.id} className="truncate py-0.5 text-xs text-amber-100/90">
                      · {promo.nombre}
                    </li>
                  ))}
                  {promos.length > 4 && (
                    <li className="py-0.5 text-xs text-amber-200/70">y {promos.length - 4} más…</li>
                  )}
                </ul>
                <div className="px-3 pb-3">
                  <button
                    type="button"
                    onClick={() => setShowPromosModal(true)}
                    className="w-full rounded-lg bg-amber-400 py-2 text-xs font-bold text-[#3b1f0e] shadow transition-colors hover:bg-amber-300 active:scale-95"
                  >
                    VER TODAS →
                  </button>
                </div>
              </div>
            )}

            {secciones.length > 1 && (
              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
                <p className="border-b border-zinc-100 px-3 py-2 text-xs font-bold uppercase tracking-wide text-zinc-400 dark:border-zinc-800">
                  Categorías
                </p>
                {/* Con muchas categorías el panel no puede crecer sin fin: pasado
                    el alto disponible scrollea solo, sin empujar el catálogo. El
                    tope descuenta lo que ya ocupan el banner y la cabecera, más
                    el panel de promos que va arriba. */}
                <div
                  className="overflow-y-auto p-1.5"
                  style={{
                    maxHeight:
                      'calc(100dvh - var(--tv-banner-h, 48px) - var(--tv-cabecera-h, 64px) - 220px)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => { setSelectedSeccion(null); setQuery(''); }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                      !selectedSeccion
                        ? 'bg-brand/10 text-brand'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Todo
                    {!selectedSeccion && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                  {secciones.map((s) => {
                    const activo = selectedSeccion === s;
                    const elegir = () => { setSelectedSeccion(activo ? null : s); setQuery(''); };
                    // La sección Promos conserva su chip animado: entre categorías
                    // iguales, la de la oferta del día tiene que ganar el ojo.
                    return s === PROMOS_SECCION ? (
                      <div key={s} className="px-2.5 py-1.5">
                        <PromoChip activo={activo} onClick={elegir} />
                      </div>
                    ) : (
                      <button
                        key={s}
                        type="button"
                        onClick={elegir}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                          activo
                            ? 'bg-brand/10 text-brand'
                            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="min-w-0 truncate">{s}</span>
                        {activo && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          <div className="min-w-0 lg:flex-1">
          {loading ? (
            <p className="py-10 text-center text-sm text-zinc-500">Cargando productos...</p>
          ) : filteredCatalogo.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">No encontramos productos con esa busqueda.</p>
          ) : (() => {
            const renderItem = (item: CatalogItem) => {
              const esPromo = promoIds.has(item.id);
              const promo = esPromo ? promos.find((p) => p.id === item.id) : undefined;
              const requiereSeleccion =
                !esPromo && (requiereSeleccionDeSabor(item) || requiereSeleccionDePan(item));
              const inCart = esPromo
                ? (carritoPromos[item.id] || 0)
                : requiereSeleccion
                ? Object.entries(carrito)
                    .filter(([k]) => k.startsWith(`${item.id}__`))
                    .reduce((sum, [, q]) => sum + q, 0)
                : (carrito[item.id] || 0);
              const stockActivo = item.stockByBranch[currentBranch] ?? 0;
              const agotado = !esPromo && stockActivo <= 0;
              return (
                <article
                  key={item.id}
                  onClick={() => setDetalleItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetalleItem(item); } }}
                  aria-label={`Ver detalle de ${item.nombre}`}
                  className={`flex cursor-pointer gap-3 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40${lastAddedId === item.id ? ' tv-add-bounce' : ''}`}
                >
                  {/* Texto */}
                  <div className="flex min-w-0 flex-1 flex-col justify-center">
                    {item.etiqueta && (
                      <p className="mb-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {esPromo ? '🔥' : '⭐'} · {item.etiqueta}
                      </p>
                    )}
                    <p className="font-bold text-zinc-900 dark:text-white leading-snug">{item.nombre}</p>
                    {(item.unidadDeVenta || item.descripcion) && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                        {item.unidadDeVenta || item.descripcion}
                      </p>
                    )}
                    <p className={`mt-1.5 text-base font-bold ${esPromo ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-900 dark:text-white'}`}>
                      {esPromo && item.precio <= 0 ? 'Consultar' : formatCurrency(item.precio)}
                    </p>
                    {agotado && (
                      <p className="mt-0.5 text-xs font-semibold text-rose-500">Producto no disponible</p>
                    )}
                  </div>
                  {/* Imagen + controles */}
                  <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
                    {item.imagenUrl ? (
                      <img src={item.imagenUrl} alt={item.nombre} className="h-full w-full object-cover" />
                    ) : (
                      <div className={`flex h-full items-center justify-center ${esPromo ? 'bg-amber-50 text-amber-400 dark:bg-amber-900/20 dark:text-amber-500' : 'text-zinc-300 dark:text-zinc-600'}`}>
                        {esPromo ? <Tag className="h-10 w-10" /> : <Store className="h-10 w-10" />}
                      </div>
                    )}
                    {/* Los controles no deben abrir el detalle */}
                    {!agotado && (
                      <div onClick={(e) => e.stopPropagation()}>
                      {esPromo ? (
                        inCart > 0 ? (
                          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-full border border-zinc-200 bg-white px-1 shadow-md dark:border-zinc-700 dark:bg-zinc-900">
                            <button type="button" onClick={() => removePromoFromCart(item.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-amber-600 hover:bg-amber-600/10">−</button>
                            <span className="min-w-[18px] text-center text-sm font-bold text-zinc-900 dark:text-white">{inCart}</span>
                            <button type="button" onClick={() => promo && addPromoToCart(promo)} className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-amber-600 hover:bg-amber-600/10">+</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => promo && addPromoToCart(promo)}
                            className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-amber-600 text-xl font-bold text-white shadow-md transition hover:bg-amber-500 active:scale-90"
                          >
                            +
                          </button>
                        )
                      ) : requiereSeleccion ? (
                        <button
                          type="button"
                          onClick={() =>
                            requiereSeleccionDePan(item)
                              ? setPanModal({ productId: item.id })
                              : setSaborModal({ productId: item.id, maxSabores: getSaboresCount(item.nombre), totalUnidades: getTotalUnidades(item), panMode: getPanMode(item), selected: [] })
                          }
                          className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xl font-bold text-white shadow-md transition hover:bg-brand/90 active:scale-90"
                        >
                          +
                        </button>
                      ) : inCart > 0 ? (
                        <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-full border border-zinc-200 bg-white px-1 shadow-md dark:border-zinc-700 dark:bg-zinc-900">
                          <button type="button" onClick={() => removeFromCart(item.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-brand hover:bg-brand/10">−</button>
                          <span className="min-w-[18px] text-center text-sm font-bold text-zinc-900 dark:text-white">{inCart}</span>
                          <button type="button" onClick={() => addToCart(item.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-brand hover:bg-brand/10">+</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(item.id)}
                          className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xl font-bold text-white shadow-md transition hover:bg-brand/90 active:scale-90"
                        >
                          +
                        </button>
                      )}
                      </div>
                    )}
                  </div>
                </article>
              );
            };

            return groupedCatalogo ? (
              <div className="mt-2 space-y-4">
                {groupedCatalogo.map(({ categoria, items }) => (
                  <div key={categoria}>
                    {/* El -mx-4 sangra sobre el p-4 de la section para que la
                        cabecera tape de borde a borde. En lg se anula: ahí el
                        catálogo tiene el riel al lado y se le montaría encima. */}
                    <h3 className="sticky top-0 z-10 bg-white py-2 text-sm font-bold tracking-[0.08em] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 px-4 -mx-4 lg:mx-0 lg:px-1 border-b border-zinc-100 dark:border-zinc-800">
                      {categoria}
                    </h3>
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 px-1">
                      {items.map(renderItem)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800 px-1">
                {filteredCatalogo.map(renderItem)}
              </div>
            );
          })()}
          </div>
          </div>
        </section>

        <aside className="hidden xl:block xl:sticky xl:top-6 xl:h-fit">
          <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-zinc-500">
                  <ShoppingCart className="h-4 w-4" />
                  Tu carrito
                </h2>
                <p className="text-sm text-zinc-500">Revisa tu pedido antes de enviarlo.</p>
              </div>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                {totalUnidadesCarrito} productos
              </span>
            </div>

            {cartItems.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">Todavia no agregaste productos a tu carrito.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {cartItems.map((item) => {
                  const extItem = item as CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] };
                  const saborItem = extItem.sabor;
                  const tipoPanItem = extItem.tipoPan;
                  const bundleSabores = extItem.bundleSabores;
                  return (
                    <div key={item.id} className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{item.nombre}</p>
                          {bundleSabores ? (
                            <div className="mt-0.5 space-y-0.5">
                              {bundleSabores.map((s, i) => (
                                <p key={i} className="text-xs text-brand font-medium dark:text-dark-accent">
                                  {s.cantidad}x {s.sabor} · {s.tipoPan}
                                </p>
                              ))}
                            </div>
                          ) : (saborItem || tipoPanItem) && (
                            <p className="text-xs text-brand font-medium dark:text-dark-accent">
                              {[saborItem, tipoPanItem].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <button type="button" onClick={() => smartDelete(item.id)} className="shrink-0 rounded p-0.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between">
                        {bundleSabores ? (
                          <button type="button" onClick={() => smartDelete(item.id)} className="text-xs text-zinc-400 hover:text-rose-500">Quitar</button>
                        ) : (
                          <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                            <button type="button" onClick={() => smartRemove(item.id)} className="px-2 py-0.5 text-sm font-bold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">-</button>
                            <span className="min-w-[24px] text-center text-xs font-semibold text-zinc-700 dark:text-zinc-200">{item.qty}</span>
                            <button type="button" onClick={() => smartAdd(item.id)} className="px-2 py-0.5 text-sm font-bold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">+</button>
                          </div>
                        )}
                        <p className="text-sm font-bold text-brand">{formatCurrency(item.precio * item.qty)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
              <span className="text-sm font-bold text-zinc-700 dark:text-zinc-200">Total</span>
              <span className="text-base font-bold text-zinc-900 dark:text-white">{formatCurrency(totalCarrito)}</span>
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

      {/* Modal selección de sabor (SANGUCHERIA) */}
      {/* Selector de pan — bandejas de triples de sabor fijo. Dos opciones y
          listo: el sabor ya lo define el producto. */}
      {panModal && (() => {
        const product = catalogo.find((p) => p.id === panModal.productId);
        if (!product) return null;
        return (
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setPanModal(null)}
          >
            <div
              className="w-full max-w-sm rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-bold text-zinc-900 dark:text-white">{product.nombre}</h3>
                  {product.unidadDeVenta && (
                    <p className="text-xs text-zinc-500">{product.unidadDeVenta}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPanModal(null)}
                  className="shrink-0 rounded-full p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                  aria-label="Cerrar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-sm text-zinc-500">
                Elegí el pan. Toda la bandeja va de un solo tipo.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {TIPOS_PAN.map((tipo) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => {
                      addToCart(product.id, undefined, tipo);
                      setPanModal(null);
                    }}
                    className="rounded-xl border-2 border-zinc-200 px-3 py-4 text-sm font-bold text-zinc-700 transition hover:border-brand hover:bg-brand/5 hover:text-brand active:scale-95 dark:border-zinc-700 dark:text-zinc-200"
                  >
                    {tipo}
                  </button>
                ))}
              </div>
            </div>
          </div>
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
          <ModalPortal>
            <div
              className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 sm:items-center"
              onClick={() => setSaborModal(null)}
            >
              <div
                className="flex w-full max-w-md flex-col rounded-t-2xl bg-white shadow-xl dark:bg-zinc-900 sm:rounded-md"
                style={{ maxHeight: '85dvh' }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Cabecera fija */}
                <div className="flex items-start justify-between gap-2 border-b border-zinc-100 px-5 pt-5 pb-3 dark:border-zinc-800">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                      {product?.nombre ?? 'Elegí los sabores'}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {maxSabores} sabor{maxSabores !== 1 ? 'es' : ''} · {cantidadPorSabor} unidades por sabor
                    </p>
                  </div>
                  <button type="button" onClick={() => setSaborModal(null)} className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    <X className="h-5 w-5" />
                  </button>
                </div>


                {/* Contenido scrolleable — lista completa con controles inline */}
                <div className="flex-1 overflow-y-auto px-4 py-3">
                  <div className="space-y-1.5">
                    {VARIEDADES_CATEGORIZADAS.filter((g) => g.label === 'Sandwiches').flatMap((g) => g.opciones).map((opcion) => {
                      const entradas = selected.filter((s) => s.sabor === opcion.value);
                      const yaElegido = entradas.length > 0;
                      const sinCupo = selected.length >= maxSabores;
                      const deshabilitado = !yaElegido && sinCupo;
                      return (
                        <div key={opcion.value} className={`overflow-hidden rounded-xl border transition ${
                          yaElegido
                            ? 'border-brand bg-brand/5 dark:bg-brand/10'
                            : deshabilitado
                            ? 'border-zinc-100 bg-zinc-50 opacity-40 dark:border-zinc-800 dark:bg-zinc-900'
                            : 'border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800'
                        }`}>
                          {/* Fila principal: nombre + agregar */}
                          <div className="flex items-center gap-2 px-3 py-2.5">
                            {'veggie' in opcion && opcion.veggie && <span className="text-sm">🌿</span>}
                            <span className={`flex-1 text-sm font-semibold ${yaElegido ? 'text-brand' : deshabilitado ? 'text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'}`}>
                              {opcion.value}
                            </span>
                            {yaElegido && esBundle && (
                              <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">
                                {entradas.length * cantidadPorSabor} u.
                              </span>
                            )}
                            {yaElegido ? (
                              <button
                                type="button"
                                onClick={() => agregarSabor(opcion.value)}
                                disabled={sinCupo}
                                title={sinCupo ? 'Ya completaste los sabores' : 'Elegir de nuevo este sabor'}
                                className="flex shrink-0 items-center gap-1 rounded-full border border-brand/40 bg-white px-2.5 py-1 text-xs font-bold text-brand shadow-sm transition-colors hover:border-brand hover:bg-brand-light active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-brand/40 disabled:hover:bg-white dark:border-brand-tint/40 dark:bg-zinc-900 dark:text-brand-tint dark:hover:border-brand-tint dark:hover:bg-brand/10 dark:disabled:hover:bg-zinc-900"
                              >
                                <span className="text-sm leading-none">+</span> Agregar más
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => agregarSabor(opcion.value)}
                                disabled={sinCupo}
                                title="Agregar"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-white font-bold text-base shadow-sm transition hover:bg-brand/90 disabled:opacity-30"
                              >+</button>
                            )}
                          </div>
                          {/* Una fila de pan por cada vez que se eligió el sabor */}
                          {entradas.map((s, orden) => (
                            <div
                              key={s.uid}
                              className={`border-t border-brand/10 px-3 py-2 transition-colors duration-700 ${
                                saborRecienAgregado === s.uid ? 'bg-brand/15' : 'bg-transparent'
                              }`}
                            >
                              {entradas.length > 1 && (
                                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-brand/70">
                                  Selección {orden + 1}
                                </p>
                              )}
                              {s.panCantidades ? (
                                // Bundle + multi: controles de cantidad por tipo de pan
                                <div className="space-y-1.5">
                                  {TIPOS_PAN.map((tipo) => {
                                    const cant = s.panCantidades![tipo] ?? 0;
                                    const suma = TIPOS_PAN.reduce((acc, t) => acc + (s.panCantidades![t] ?? 0), 0);
                                    return (
                                      <div key={tipo} className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">{tipo}</span>
                                        <div className="flex items-center gap-0.5 rounded-full border border-brand/30 bg-white px-1 dark:bg-zinc-900">
                                          <button type="button" onClick={() => setPanCantidad(s.uid, tipo, -1)} disabled={cant <= 0}
                                            className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-brand hover:bg-brand/10 disabled:opacity-30">−</button>
                                          <span className="min-w-[22px] text-center text-sm font-bold text-zinc-900 dark:text-white">{cant}</span>
                                          <button type="button" onClick={() => setPanCantidad(s.uid, tipo, 1)} disabled={suma >= cantidadPorSabor}
                                            className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-brand hover:bg-brand/10 disabled:opacity-30">+</button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                  {TIPOS_PAN.reduce((acc, t) => acc + (s.panCantidades![t] ?? 0), 0) !== cantidadPorSabor && (
                                    <p className="text-[11px] font-medium text-amber-500">
                                      Distribuí las {cantidadPorSabor} unidades entre los tipos de pan
                                    </p>
                                  )}
                                </div>
                              ) : (
                                // Single o no-bundle: checkboxes
                                <div className="flex flex-wrap gap-1.5">
                                  {TIPOS_PAN.map((tipo) => (
                                    <button key={tipo} type="button" onClick={() => setTipoPan(s.uid, tipo)}
                                      className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                                        s.tipoPan.includes(tipo)
                                          ? 'border-brand bg-brand text-white'
                                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-brand hover:text-brand dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                                      }`}
                                    >{tipo}</button>
                                  ))}
                                </div>
                              )}
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                {!s.panCantidades && s.tipoPan.length === 0 ? (
                                  <p className="text-[11px] font-medium text-amber-500">
                                    {panMode === 'multi' ? 'Podés elegir uno o ambos tipos de pan' : 'Elegí el tipo de pan'}
                                  </p>
                                ) : <span />}
                                <button
                                  type="button"
                                  onClick={() => quitarSabor(s.uid)}
                                  className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-500 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-900/20 dark:text-rose-400"
                                >
                                  Quitar
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Botón confirmar fijo abajo */}
                <div className="border-t border-zinc-100 p-4 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={confirmar}
                    disabled={!listo}
                    className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {selected.length === 0
                      ? 'Elegí un sabor para empezar'
                      : selected.some((s) => s.tipoPan.length === 0)
                      ? 'Elegí el tipo de pan'
                      : selected.length < maxSabores
                      ? `Elegí ${maxSabores - selected.length} sabor${maxSabores - selected.length !== 1 ? 'es' : ''} más`
                      : 'Agregar al carrito'}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Corte de las 13 hs: se avisa solo cuando el cliente elige envío, que es
          la única modalidad a la que le corre. Es un pop-up y no un texto al pie
          porque el aviso llega junto con un cambio de fecha que ya se aplicó. */}
      {showCorteEnvioModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 px-4"
            onClick={() => setShowCorteEnvioModal(false)}
          >
            <div
              className="tv-confirm-pop w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col items-center px-6 pt-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <Clock className="h-7 w-7" />
                </div>
                <h2 className="mt-3 text-lg font-extrabold text-zinc-800 dark:text-zinc-100">
                  Ya pasaron las 13 hs
                </h2>
                <p className="mt-2 text-sm leading-snug text-zinc-600 dark:text-zinc-300">
                  Los pedidos <strong>con envío</strong> tomados después de las 13 hs se
                  programan para el <strong>día siguiente</strong>.
                </p>
                <p className="mt-2 text-sm leading-snug text-zinc-500 dark:text-zinc-400">
                  Si lo querés para hoy, elegí <strong>Retiro en sucursal</strong>.
                </p>
              </div>
              <div className="px-6 pb-6 pt-5">
                <button
                  type="button"
                  onClick={() => setShowCorteEnvioModal(false)}
                  className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {showHorarioModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 px-4"
            onClick={() => setShowHorarioModal(false)}
          >
            <div
              className="tv-confirm-pop w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col items-center px-6 pt-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <Clock className="h-7 w-7" />
                </div>
                <h2 className="mt-3 text-lg font-extrabold text-zinc-800 dark:text-zinc-100">
                  Horario de pedidos
                </h2>
                <div className="mt-3 w-full space-y-3 text-left">
                  {[
                    { dias: 'Lunes a sábado', franjas: FRANJAS },
                    { dias: 'Domingos y feriados', franjas: FRANJAS.filter((f) => f.turno === 'manana') },
                  ].map(({ dias, franjas }) => (
                    <div key={dias} className="rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-700">
                      <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{dias}</p>
                      {porTurno(franjas).map(({ turno, label, franjas: delTurno }) => (
                        <div key={turno} className="mt-2 flex items-start gap-2.5">
                          {/* El icono hace el trabajo de un vistazo; la palabra
                              queda para confirmar, no para tener que leerla. */}
                          <span className="mt-0.5 text-base leading-none" aria-hidden="true">
                            {turno === 'manana' ? '☀️' : '🌆'}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-zinc-500">{label}</p>
                            <p className="text-sm text-zinc-700 dark:text-zinc-200">
                              {delTurno.map((f) => f.label.replace(' hs', '')).join('  ·  ')} hs
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-snug text-zinc-500 dark:text-zinc-400">
                  Los pedidos <strong>con envío</strong> tomados después de las <strong>13 hs</strong>{' '}
                  se programan para el <strong>día siguiente</strong>. El <strong>retiro en el
                  local</strong> se puede pedir para hoy a cualquier hora, mientras quede algún
                  horario disponible.
                </p>
              </div>
              <div className="px-6 pb-6 pt-5">
                <button
                  type="button"
                  onClick={() => setShowHorarioModal(false)}
                  className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Banner Instagram fijo - debajo del marquee */}
      <a
        href="https://www.instagram.com/lasdeliciasptucuman"
        target="_blank"
        rel="noopener noreferrer"
        ref={bannerRef}
        className="!mt-0 fixed left-0 right-0 top-0 z-[51] flex items-center justify-center gap-3 py-2.5 text-sm font-bold text-white shadow-md transition active:opacity-90"
        style={{ background: 'linear-gradient(90deg, #f58529 0%, #dd2a7b 50%, #8134af 100%)', paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)' }}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
        </svg>
        <span>Seguínos en Instagram</span>
        <span className="opacity-80">@lasdeliciasptucuman</span>
      </a>

      {/* Sticky cart bar - móvil */}
      <div className="fixed bottom-0 left-0 right-0 z-[80] xl:hidden">
        {cartItems.length > 0 ? (
          <div className="bg-white/95 px-3 py-3 shadow-xl backdrop-blur-sm dark:bg-zinc-900/95">
            <button
              type="button"
              onClick={() => setShowMobileCart(true)}
              className="relative flex w-full items-center justify-between rounded-md bg-emerald-500 px-5 py-3.5 shadow-lg transition active:scale-[0.98] hover:bg-emerald-600"
            >
              <div className="relative">
                <ShoppingCart className="h-5 w-5 text-white" />
                <span className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-bold text-emerald-600">
                  {totalUnidadesCarrito}
                </span>
              </div>
              <span className="text-xl font-bold text-white">{formatCurrency(totalCarrito)}</span>
              <span className="w-5" />
            </button>
          </div>
        ) : null}
      </div>

      {showMobileCart && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm xl:hidden"
            onClick={() => setShowMobileCart(false)}
          >
            <div
              className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header sticky completo (handle + titulo + cerrar). Tiene que ser
                  un solo bloque opaco: si solo el handle es sticky, el titulo se
                  esconde a medias debajo y queda cortado al scrollear. */}
              <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-2 rounded-t-2xl bg-white px-4 pt-2 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setShowMobileCart(false)}
                  aria-label="Volver a la tienda"
                  className="-mx-4 flex w-[calc(100%+2rem)] justify-center pb-1 text-zinc-300 transition hover:text-zinc-500 dark:text-zinc-600 dark:hover:text-zinc-400"
                >
                  <ChevronDown className="h-6 w-10" strokeWidth={2.5} />
                </button>

                <div className="flex items-start justify-between gap-3 pb-2">
                  <div>
                    <h2 className="inline-flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-zinc-500">
                      <ShoppingCart className="h-4 w-4" />
                      Tu carrito
                    </h2>
                    <p className="text-sm text-zinc-500">Revisa tu pedido antes de enviarlo.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMobileCart(false)}
                    className="shrink-0 rounded-full border border-zinc-200 p-1.5 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                    aria-label="Cerrar carrito"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {cartItems.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-500">Todavia no agregaste productos a tu carrito.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {cartItems.map((item) => {
                    const extItem = item as CatalogItem & { qty: number; sabor?: string; tipoPan?: string; bundleSabores?: BundleSabor[] };
                    const saborItem = extItem.sabor;
                    const tipoPanItem = extItem.tipoPan;
                    const bundleSabores = extItem.bundleSabores;
                    return (
                      <div key={item.id} className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{item.nombre}</p>
                            {bundleSabores ? (
                              <div className="mt-0.5 space-y-0.5">
                                {bundleSabores.map((s, i) => (
                                  <p key={i} className="text-xs text-brand font-medium dark:text-dark-accent">
                                    {s.cantidad}x {s.sabor} · {s.tipoPan}
                                  </p>
                                ))}
                              </div>
                            ) : (saborItem || tipoPanItem) && (
                              <p className="text-xs text-brand font-medium dark:text-dark-accent">
                                {[saborItem, tipoPanItem].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <button type="button" onClick={() => smartDelete(item.id)} className="shrink-0 rounded p-0.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          {bundleSabores ? (
                            <button type="button" onClick={() => smartDelete(item.id)} className="text-xs text-zinc-400 hover:text-rose-500">Quitar</button>
                          ) : (
                            <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                              <button type="button" onClick={() => smartRemove(item.id)} className="px-2 py-0.5 text-sm font-bold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">-</button>
                              <span className="min-w-[24px] text-center text-xs font-semibold text-zinc-700 dark:text-zinc-200">{item.qty}</span>
                              <button type="button" onClick={() => smartAdd(item.id)} className="px-2 py-0.5 text-sm font-bold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">+</button>
                            </div>
                          )}
                          <p className="text-sm font-bold text-brand">{formatCurrency(item.precio * item.qty)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
                <span className="text-sm font-bold text-zinc-700 dark:text-zinc-200">Total</span>
                <span className="text-base font-bold text-zinc-900 dark:text-white">{formatCurrency(totalCarrito)}</span>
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
            className="fixed inset-x-0 bottom-0 top-0 z-[9999] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => (confirming ? null : setShowConfirmModal(false))}
          >
            <div
              className="w-full max-w-xl overflow-x-hidden overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 sm:rounded-md sm:p-6"
              style={{ maxHeight: '92dvh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Finalizar pedido</h3>

              {/* Barra de progreso */}
              {(() => {
                const step = !clienteNombre.trim() ? 1 : !modalidadEntrega || !medioPago ? 2 : 3;
                const labels = ['Tu nombre', 'Modalidad y pago', 'Listo'];
                return (
                  <div className="mt-3 flex items-center gap-1.5">
                    {[1, 2, 3].map((s) => (
                      <div key={s} className="flex items-center gap-1.5">
                        <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${step >= s ? 'bg-brand text-white' : 'bg-zinc-200 text-zinc-400 dark:bg-zinc-700'}`}>
                          {step > s ? <Check className="h-3.5 w-3.5" /> : s}
                        </div>
                        {s < 3 && <div className={`h-0.5 w-6 rounded transition ${step > s ? 'bg-brand' : 'bg-zinc-200 dark:bg-zinc-700'}`} />}
                      </div>
                    ))}
                    <span className="ml-1 text-xs text-zinc-500 dark:text-zinc-400">{labels[step - 1]}</span>
                  </div>
                );
              })()}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
                    {'\u00BFC\u00F3mo es tu nombre?'}
                  </label>
                  <input
                    type="text"
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    placeholder="Escribe tu nombre"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
                    ¿Para qué fecha es el pedido?
                  </label>
                  <input
                    type="date"
                    value={fechaPedido}
                    onChange={(e) => setFechaPedido(e.target.value)}
                    min={getFechaMinPedido(modalidadEntrega)}
                    disabled={!clienteNombre.trim()}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                {fechaPedido && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
                      ¿En qué horario?
                    </label>

                    {franjasDelDia.length === 0 ? (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-300">
                        No quedan horarios para esa fecha. Elegí un día siguiente.
                      </p>
                    ) : (
                      <>
                        {/* Agrupado por turno: son dos tandas distintas del día,
                            no cuatro opciones sueltas. */}
                        <div className="space-y-2.5">
                          {porTurno(franjasDelDia).map(({ turno, label, franjas: delTurno }) => (
                            <div key={turno}>
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-zinc-400">
                                <span aria-hidden="true">{turno === 'manana' ? '☀️' : '🌆'}</span>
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
                                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${elegida
                                        ? 'border-brand bg-brand/10 text-brand'
                                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-brand/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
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
                        {soloManana(fechaPedido, feriados) && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {new Date(`${fechaPedido}T12:00:00Z`).getUTCDay() === 0 ? 'Los domingos' : 'Los feriados'}{' '}
                            entregamos solo por la mañana.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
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
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
                        // El corte solo corre para envíos: recién acá tiene
                        // sentido avisarlo. El efecto de fechaPedido ya empujó
                        // la fecha al día siguiente, esto lo explica.
                        if (pasoElCierreDePedidos()) avisarCorteEnvio();
                      }}
                      disabled={!clienteNombre.trim()}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        modalidadEntrega === 'delivery'
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
                    <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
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
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      Para confirmar tu compra, realiza una transferencia al alias <strong>"{transferAlias}"</strong>.
                    </p>
                  )}
                  {modalidadEntrega === 'delivery' && (
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      Costo de envio: <strong>{formatCurrency(deliveryCost)}</strong>
                    </p>
                  )}
                </div>
                )}

                {modalidadEntrega === 'delivery' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
                        Direccion
                      </label>
                      <input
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
                        placeholder="Calle, numero, referencia"
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                      <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        Solo realizamos envíos dentro del área delimitada por{' '}
                        <span className="font-medium text-zinc-600 dark:text-zinc-300">Av. Avellaneda</span>,{' '}
                        <span className="font-medium text-zinc-600 dark:text-zinc-300">General Paz</span>,{' '}
                        <span className="font-medium text-zinc-600 dark:text-zinc-300">Av. América</span> y{' '}
                        <span className="font-medium text-zinc-600 dark:text-zinc-300">España</span>.
                      </p>
                      {direccionFueraDeZona && (
                        <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                          Esta dirección está fuera de nuestra zona de envíos. No podemos entregar ahí; podés elegir retiro por el local.
                        </p>
                      )}
                      {showAddressSuggestions && (addressLoading || addressSuggestions.length > 0) && (
                        <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
                          {addressLoading ? (
                            <p className="px-3 py-2 text-xs text-zinc-500">Buscando direcciones...</p>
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
                                className="block w-full border-b border-zinc-100 px-3 py-2 text-left text-xs text-zinc-700 transition hover:bg-zinc-50 last:border-b-0 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800"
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

              <div className="mt-4">
                <label className="mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500">
                  Nota (opcional)
                </label>
                <textarea
                  value={notaCliente}
                  onChange={(e) => setNotaCliente(e.target.value)}
                  placeholder=""
                  rows={2}
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => setShowConfirmModal(false)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirming || (modalidadEntrega === 'delivery' && (!coordsDireccion || direccionFueraDeZona))}
                  onClick={() => void confirmarCompra()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {!confirming && <MessageCircle className="h-4 w-4" />}
                  {confirming ? 'Procesando...' : 'Enviar pedido por WhatsApp'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}


      {/* Modal de detalle del producto */}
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

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
              onClick={() => setDetalleItem(null)}
            >
              <div
                className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl dark:bg-zinc-900 sm:rounded-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex-1 overflow-y-auto">
                  {/* Foto grande */}
                  <div className="relative aspect-[4/3] w-full bg-zinc-100 dark:bg-zinc-800">
                    {detalleItem.imagenUrl ? (
                      <img src={detalleItem.imagenUrl} alt={detalleItem.nombre} className="h-full w-full object-cover" />
                    ) : (
                      <div className={`flex h-full w-full items-center justify-center ${esPromo ? 'bg-amber-50 text-amber-300 dark:bg-amber-900/20 dark:text-amber-600' : 'text-zinc-300 dark:text-zinc-600'}`}>
                        {esPromo ? <Tag className="h-16 w-16" /> : <Store className="h-16 w-16" />}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetalleItem(null)}
                      aria-label="Cerrar"
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition hover:bg-black/70"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="p-5">
                    {detalleItem.etiqueta && (
                      <p className="mb-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {esPromo ? '🔥' : '⭐'} · {detalleItem.etiqueta}
                      </p>
                    )}
                    <p className="text-[11px] font-bold tracking-[0.12em] text-zinc-400">{detalleItem.categoria}</p>
                    <h3 className="mt-0.5 text-2xl font-bold leading-tight text-zinc-900 dark:text-white">
                      {detalleItem.nombre}
                    </h3>

                    {detalleItem.unidadDeVenta && (
                      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{detalleItem.unidadDeVenta}</p>
                    )}

                    {detalleItem.descripcion ? (
                      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {detalleItem.descripcion}
                      </p>
                    ) : (
                      <p className="mt-3 text-sm italic text-zinc-400 dark:text-zinc-500">
                        Este producto todavía no tiene descripción.
                      </p>
                    )}

                    <p className={`mt-4 text-3xl font-bold ${esPromo ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-900 dark:text-white'}`}>
                      {esPromo && detalleItem.precio <= 0 ? 'Consultar' : formatCurrency(detalleItem.precio)}
                    </p>
                    {agotado && (
                      <p className="mt-1 text-sm font-semibold text-rose-500">Producto no disponible</p>
                    )}
                  </div>
                </div>

                {/* Acciones */}
                <div className="border-t border-zinc-100 p-4 dark:border-zinc-800">
                  {agotado ? (
                    <button
                      type="button"
                      onClick={() => setDetalleItem(null)}
                      className="w-full rounded-xl border border-zinc-200 py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Volver a la tienda
                    </button>
                  ) : esPromo ? (
                    <div className="flex items-center gap-3">
                      {inCart > 0 && (
                        <div className="flex items-center gap-0.5 rounded-xl border border-zinc-200 px-1 dark:border-zinc-700">
                          <button type="button" onClick={() => removePromoFromCart(detalleItem.id)} className="flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold text-amber-600 hover:bg-amber-600/10">−</button>
                          <span className="min-w-[24px] text-center text-base font-bold text-zinc-900 dark:text-white">{inCart}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => promo && addPromoToCart(promo)}
                        className="flex-1 rounded-xl bg-amber-600 py-3 text-sm font-bold text-white transition hover:bg-amber-500 active:scale-[0.98]"
                      >
                        {inCart > 0 ? 'Agregar otra' : 'Agregar al carrito'}
                      </button>
                    </div>
                  ) : requiereSeleccion ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (requiereSeleccionDePan(detalleItem)) {
                          setPanModal({ productId: detalleItem.id });
                        } else {
                          setSaborModal({ productId: detalleItem.id, maxSabores: getSaboresCount(detalleItem.nombre), totalUnidades: getTotalUnidades(detalleItem), panMode: getPanMode(detalleItem), selected: [] });
                        }
                        setDetalleItem(null);
                      }}
                      className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90 active:scale-[0.98]"
                    >
                      Elegir sabores
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">
                      {inCart > 0 && (
                        <div className="flex items-center gap-0.5 rounded-xl border border-zinc-200 px-1 dark:border-zinc-700">
                          <button type="button" onClick={() => removeFromCart(detalleItem.id)} className="flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold text-brand hover:bg-brand/10">−</button>
                          <span className="min-w-[24px] text-center text-base font-bold text-zinc-900 dark:text-white">{inCart}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => addToCart(detalleItem.id)}
                        className="flex-1 rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90 active:scale-[0.98]"
                      >
                        {inCart > 0 ? 'Agregar otro' : 'Agregar al carrito'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Modal de promos */}
      {showPromosModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setShowPromosModal(false)}
          >
            <div
              className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl dark:bg-zinc-900 sm:rounded-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex-1 overflow-y-auto p-5">
              {/* Header del modal */}
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-amber-600" />
                    <p className="text-[11px] font-bold tracking-[0.15em] text-amber-600">Las Delicias</p>
                  </div>
                  <h3 className="mt-0.5 text-2xl font-bold text-zinc-900 dark:text-white">
                    🔥 Promos del día
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPromosModal(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Cards */}
              <div className="space-y-3">
                {promos.map((promo) => {
                  const qty = carritoPromos[promo.id] || 0;
                  return (
                    <div
                      key={promo.id}
                      className={`relative overflow-hidden rounded-md border-2 p-4 transition ${qty > 0 ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/10' : 'border-zinc-100 bg-white dark:border-zinc-800 dark:bg-zinc-800/50'}`}
                    >
                      {/* Badge */}
                      {qty === 0 ? (
                        <span className="absolute right-3 top-3 rounded-full bg-amber-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                          OFERTA
                        </span>
                      ) : (
                        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                          <Check className="h-2.5 w-2.5" /> En tu carrito
                        </span>
                      )}

                      {promo.foto_url && (
                        <img
                          src={promo.foto_url}
                          alt={promo.nombre}
                          className="mb-3 h-36 w-full rounded-lg object-cover"
                        />
                      )}
                      <p className="pr-24 text-base font-bold leading-tight tracking-wide text-zinc-900 dark:text-white">
                        {promo.nombre}
                      </p>
                      {promo.descripcion && (
                        <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{promo.descripcion}</p>
                      )}

                      <div className="mt-3 flex items-center justify-between gap-2">
                        {promo.precio > 0 ? (
                          <div>
                            <p className="text-[10px] font-semibold text-zinc-400">Precio especial</p>
                            <p className="text-3xl font-bold leading-none text-amber-600">
                              {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(promo.precio)}
                            </p>
                          </div>
                        ) : <span />}

                        {qty > 0 ? (
                          <div className="flex items-center gap-0.5 rounded-md border-2 border-zinc-200 bg-white p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
                            <button
                              type="button"
                              onClick={() => removePromoFromCart(promo.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-xl font-bold text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >−</button>
                            <span className="min-w-[28px] text-center text-base font-bold text-zinc-900 dark:text-white">{qty}</span>
                            <button
                              type="button"
                              onClick={() => addPromoToCart(promo)}
                              className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-xl font-bold text-white transition hover:bg-amber-400"
                            >+</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addPromoToCart(promo)}
                            className="flex items-center gap-1.5 rounded-md bg-amber-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-400 active:scale-95"
                          >
                            + Agregar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-5 text-center text-[11px] text-zinc-300 dark:text-zinc-600">Sujeto a disponibilidad · Las Delicias</p>
              </div>{/* fin scroll */}
              {Object.values(carritoPromos).some((q) => q > 0) && (
                <div className="border-t border-zinc-100 p-4 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setShowPromosModal(false)}
                    className="w-full rounded-xl bg-amber-600 py-3 text-sm font-bold text-white transition hover:bg-amber-500 active:scale-95"
                  >
                    Agregar al carrito
                  </button>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Pantalla de confirmación (idea #10) */}
      {confirmedOrder && (
        <ModalPortal>
          <div className="fixed inset-0 z-[99999] flex items-center justify-center overflow-x-hidden overflow-y-auto bg-white px-4 py-8 dark:bg-zinc-950">
            <div className="w-full max-w-sm min-w-0 text-center">
              <div className="tv-confirm-pop mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                <Check className="h-12 w-12 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="text-3xl font-bold text-zinc-900 dark:text-white">¡Pedido enviado!</h2>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                Tu pedido <span className="font-bold text-brand">#{confirmedOrder.id.toUpperCase()}</span> fue registrado correctamente.
              </p>

              <div className="mt-6 rounded-md border border-zinc-100 bg-zinc-50 p-4 text-left dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">¿Qué sigue?</p>
                <ol className="mt-3 space-y-2.5 text-sm text-zinc-600 dark:text-zinc-400">
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">1</span>
                    Se abrió WhatsApp con el detalle de tu pedido.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">2</span>
                    Enviá el mensaje para confirmar tu compra.
                  </li>
                  {confirmedMedioPago === 'transferencia' && (
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">3</span>
                      Realizá la transferencia al alias <strong className="break-all text-brand">"{transferAlias}"</strong> por el monto total.
                    </li>
                  )}
                  {confirmedMedioPago === 'efectivo' && (
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">3</span>
                      Pagás en efectivo al retirar en el local. ¡Listo!
                    </li>
                  )}
                </ol>
              </div>

              <div className="mt-4 rounded-md border border-zinc-100 bg-zinc-50 p-4 text-left dark:border-zinc-800 dark:bg-zinc-900">
                <p className="mb-2 text-sm font-bold text-zinc-700 dark:text-zinc-200">Detalle del pedido</p>
                {confirmedOrder.fechaPedido && (
                  <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
                    📅 {new Date(confirmedOrder.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                    {labelFranja(confirmedOrder.franjaHoraria) ? ` · Horario: ${labelFranja(confirmedOrder.franjaHoraria)}` : ''}
                  </p>
                )}
                <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {confirmedOrder.items.map((item, i) => (
                    <li key={i} className="flex justify-between gap-2">
                      <span>{item.cantidad} × {item.nombre}</span>
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(item.subtotal)}</span>
                    </li>
                  ))}
                </ul>
                {confirmedOrder.costoEnvio > 0 && (
                  <div className="mt-2 flex justify-between gap-2 border-t border-zinc-200 pt-2 text-xs dark:border-zinc-700">
                    <span className="text-zinc-500 dark:text-zinc-400">Costo de envío</span>
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(confirmedOrder.costoEnvio)}</span>
                  </div>
                )}
                <div className="mt-1.5 flex justify-between gap-2 border-t border-zinc-200 pt-1.5 dark:border-zinc-700">
                  <span className="text-sm font-bold text-zinc-800 dark:text-white">Total</span>
                  <span className="text-sm font-bold text-brand">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(confirmedOrder.total + confirmedOrder.costoEnvio)}</span>
                </div>
                {confirmedOrder.nota && (
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold">Nota:</span> {confirmedOrder.nota}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                className="mt-6 w-full rounded-full bg-brand py-3 text-base font-bold text-white shadow-lg transition hover:bg-brand/90 active:scale-95"
              >
                Hacer otro pedido
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}




