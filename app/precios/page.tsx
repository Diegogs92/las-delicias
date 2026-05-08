'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeDollarSign, Clock3, Pencil, ShieldAlert, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { formatCurrency, formatNumberInput, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';
import { VARIEDADES_CATEGORIZADAS } from '@/lib/variedades';
import SkeletonLoader from '@/components/SkeletonLoader';

import { DashboardStats } from './components/DashboardStats';
import { AccionesRapidas } from './components/AccionesRapidas';
import { TabHistorial } from './components/TabHistorial';
import { TabFanzolato } from './components/TabFanzolato';
import { ImportExportModal } from './components/ImportExportModal';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';
import { usePreciosStats } from './hooks/usePreciosStats';
import { useHistorialUnificado } from './hooks/useHistorialUnificado';
import type { ParsedCSVRow } from './lib/csv';

type VariedadPrecio = {
  variedad: string;
  precio: number;
  categoria?: string | null;
  destino?: string | null;
  activo?: boolean;
  updated_at?: string | null;
};

type VariedadPrecioHistorial = {
  variedad: string;
  precio: number;
  cambiado_en?: string | null;
};

type ReventaPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  updated_at?: string | null;
};

type SalonPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  updated_at?: string | null;
};

type EmpleadoPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  updated_at?: string | null;
};

type ReventaPrecioHistorial = {
  producto_id: string;
  precio: number;
  cambiado_en?: string | null;
  reventa_productos?: { nombre?: string | null } | null;
};

type EmpleadoPrecioHistorial = {
  producto_id: string;
  precio: number;
  cambiado_en?: string | null;
  reventa_productos_empleados?: { nombre?: string | null } | null;
};

type PromocionPrecio = {
  id: string;
  producto: string;
  cantidad: number;
  unidad?: 'un' | 'kg' | 'paq' | 'gr';
  precio: number;
  destino: 'pedidos' | 'salon' | 'reventa';
  detalle?: PromocionDetalle | null;
  activo?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
};

type PromocionDetalleItem = {
  nombre: string;
  cantidad: number;
};

type PromocionDetalle = {
  tipo: 'surtidas' | 'detalle';
  items?: PromocionDetalleItem[];
};

type EditTarget =
  | {
    tipo: 'variedad';
    id: string;
    label: string;
    precio: number;
    categoria?: VariedadCategoria | null;
    destino?: 'pedidos' | null;
  }
  | {
    tipo: 'catalogo';
    label: string;
    nombre: string;
    categoria?: string | null;
    reventaId?: string;
    salonId?: string;
    empleadosId?: string;
    precioReventa?: number;
    precioSalon?: number;
    precioEmpleados?: number;
    permite_gr?: boolean | null;
    permite_kg?: boolean | null;
    permite_un?: boolean | null;
    permite_paq?: boolean | null;
  };

type VariedadCategoria = (typeof VARIEDADES_CATEGORIZADAS)[number]['label'];

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-AR');
};

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function PreciosPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [preciosVariedad, setPreciosVariedad] = useState<VariedadPrecio[]>([]);
  const [preciosReventa, setPreciosReventa] = useState<ReventaPrecio[]>([]);
  const [preciosSalon, setPreciosSalon] = useState<SalonPrecio[]>([]);
  const [preciosEmpleados, setPreciosEmpleados] = useState<EmpleadoPrecio[]>([]);
  const [promociones, setPromociones] = useState<PromocionPrecio[]>([]);
  const [historialVariedad, setHistorialVariedad] = useState<VariedadPrecioHistorial[]>([]);
  const [historialReventa, setHistorialReventa] = useState<ReventaPrecioHistorial[]>([]);
  const [historialEmpleados, setHistorialEmpleados] = useState<EmpleadoPrecioHistorial[]>([]);
  const [loadingVariedad, setLoadingVariedad] = useState(false);
  const [loadingReventa, setLoadingReventa] = useState(false);
  const [loadingSalon, setLoadingSalon] = useState(false);
  const [loadingEmpleados, setLoadingEmpleados] = useState(false);
  const [loadingPromociones, setLoadingPromociones] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPromocion, setSavingPromocion] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [nuevoPrecio, setNuevoPrecio] = useState('');
  const [nuevoPrecioPedidos, setNuevoPrecioPedidos] = useState('');
  const [nuevoPrecioReventa, setNuevoPrecioReventa] = useState('');
  const [nuevoPrecioSalon, setNuevoPrecioSalon] = useState('');
  const [nuevoPrecioEmpleados, setNuevoPrecioEmpleados] = useState('');
  const [nuevoNombreEditar, setNuevoNombreEditar] = useState('');
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoDestino, setNuevoDestino] = useState({ pedidos: true, reventa: false, salon: false, empleados: false, fanzolato: false });
  const [nuevoPrecioFanzolato, setNuevoPrecioFanzolato] = useState('');
  const [nuevoPermiteGr, setNuevoPermiteGr] = useState(false);
  const [nuevoPermiteKg, setNuevoPermiteKg] = useState(false);
  const [nuevoPermiteUn, setNuevoPermiteUn] = useState(true);
  const [nuevoPermitePaq, setNuevoPermitePaq] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [nuevaCategoriaVariedad, setNuevaCategoriaVariedad] = useState<VariedadCategoria>(
    VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches'
  );
  const [nuevaCategoriaCatalogo, setNuevaCategoriaCatalogo] = useState('');
  const [nuevaCategoriaCatalogoNueva, setNuevaCategoriaCatalogoNueva] = useState('');
  const [usarCategoriaCatalogoNueva, setUsarCategoriaCatalogoNueva] = useState(false);
  const [editarVariedadNombre, setEditarVariedadNombre] = useState('');
  const [editarVariedadCategoria, setEditarVariedadCategoria] = useState<VariedadCategoria>(
    VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches'
  );
  const [editarProductoCategoria, setEditarProductoCategoria] = useState<string>(
    VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches'
  );
  const [editarPermiteGr, setEditarPermiteGr] = useState(false);
  const [editarPermiteKg, setEditarPermiteKg] = useState(false);
  const [editarPermiteUn, setEditarPermiteUn] = useState(true);
  const [editarPermitePaq, setEditarPermitePaq] = useState(true);
  const [renombrarCategoria, setRenombrarCategoria] = useState(false);
  const [nuevoNombreCategoria, setNuevoNombreCategoria] = useState('');
  const [aplicarPrecioCategoria, setAplicarPrecioCategoria] = useState(false);
  const [editarDestinoCatalogo, setEditarDestinoCatalogo] = useState<'reventa' | 'salon' | 'empleados' | 'ambos' | 'todos'>('reventa');
  const [search, setSearch] = useState('');
  const [listaActiva, setListaActiva] = useState<'fiestas' | 'catalogo' | 'fanzolato' | 'promociones' | 'historial'>('fiestas');
  const [showImportExport, setShowImportExport] = useState(false);
  const [filtroCategoriaVariedad, setFiltroCategoriaVariedad] = useState('Todas');
  const [filtroCategoriaUnificada, setFiltroCategoriaUnificada] = useState('Todas');
  const [promoProducto, setPromoProducto] = useState('');
  const [promoCantidad, setPromoCantidad] = useState('');
  const [promoUnidad, setPromoUnidad] = useState<'un' | 'kg' | 'paq' | 'gr'>('un');
  const [promoPrecio, setPromoPrecio] = useState('');
  const [promoDestino] = useState<'pedidos' | 'salon' | 'reventa'>('reventa');
  const [promoDetalleTipo, setPromoDetalleTipo] = useState<'surtidas' | 'detalle'>('surtidas');
  const [promoDetalleItems, setPromoDetalleItems] = useState<Array<{ nombre: string; cantidad: string }>>([]);
  const [editPromo, setEditPromo] = useState<PromocionPrecio | null>(null);
  const [editPromoProducto, setEditPromoProducto] = useState('');
  const [editPromoCantidad, setEditPromoCantidad] = useState('');
  const [editPromoUnidad, setEditPromoUnidad] = useState<'un' | 'kg' | 'paq' | 'gr'>('un');
  const [editPromoPrecio, setEditPromoPrecio] = useState('');
  const [editPromoDestino, setEditPromoDestino] = useState<'pedidos' | 'salon' | 'reventa'>('pedidos');
  const [editPromoDetalleTipo, setEditPromoDetalleTipo] = useState<'surtidas' | 'detalle'>('surtidas');
  const [editPromoDetalleItems, setEditPromoDetalleItems] = useState<Array<{ nombre: string; cantidad: string }>>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    label: string;
    onConfirm: (destino: 'reventa' | 'salon' | 'empleados' | 'ambos' | 'todos') => Promise<void> | void;
    destinos: Array<'reventa' | 'salon' | 'empleados'>;
  } | null>(null);
  const [confirmCategoria, setConfirmCategoria] = useState<{
    categoria: string;
    destino: 'fiestas' | 'reventa' | 'salon' | 'empleados';
    onConfirm: (aplicarATodos: boolean) => void;
  } | null>(null);
  const [deleteDestinoCatalogo, setDeleteDestinoCatalogo] = useState<'reventa' | 'salon' | 'empleados' | 'ambos' | 'todos'>('reventa');
  const destinoPedidos = nuevoDestino.pedidos;
  const destinoReventa = nuevoDestino.reventa;
  const destinoSalon = nuevoDestino.salon;
  const destinoEmpleados = nuevoDestino.empleados;
  const destinoFanzolato = nuevoDestino.fanzolato;
  const destinoCatalogo = destinoReventa || destinoSalon || destinoEmpleados || destinoFanzolato;

  const fetchPreciosVariedad = useCallback(async () => {
    setLoadingVariedad(true);
    try {
      const [preciosRes, historialRes] = await Promise.all([
        supabase
          .from('variedad_precios')
          .select('variedad, precio, updated_at, activo, categoria, destino')
          .eq('activo', true)
          .eq('destino', 'pedidos')
          .order('variedad', { ascending: true }),
        supabase
          .from('variedad_precios_historial')
          .select('variedad, precio, cambiado_en')
          .order('cambiado_en', { ascending: false })
          .limit(40),
      ]);

      if (preciosRes.error) throw preciosRes.error;
      if (preciosRes.data) setPreciosVariedad(preciosRes.data as VariedadPrecio[]);

      if (historialRes.error) throw historialRes.error;
      if (historialRes.data) setHistorialVariedad(historialRes.data as VariedadPrecioHistorial[]);
    } catch (err) {
      console.error('Error cargando precios de variedades:', err);
      showToast('No se pudieron cargar los precios de sandwiches.', 'error');
    } finally {
      setLoadingVariedad(false);
    }
  }, [showToast]);

  const fetchPreciosReventa = useCallback(async () => {
    setLoadingReventa(true);
    try {
      const [preciosRes, historialRes] = await Promise.all([
        supabase
          .from('reventa_productos')
          .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
          .eq('activo', true)
          .order('nombre'),
        supabase
          .from('reventa_productos_historial')
          .select('producto_id, precio, cambiado_en, reventa_productos(nombre)')
          .order('cambiado_en', { ascending: false })
          .limit(40),
      ]);

      if (preciosRes.error) throw preciosRes.error;
      if (preciosRes.data) setPreciosReventa(preciosRes.data as ReventaPrecio[]);

      if (historialRes.error) throw historialRes.error;
      if (historialRes.data) setHistorialReventa(historialRes.data as ReventaPrecioHistorial[]);
    } catch (err) {
      console.error('Error cargando precios de reventa:', err);
      showToast('No se pudo cargar el catálogo de reventa.', 'error');
    } finally {
      setLoadingReventa(false);
    }
  }, [showToast]);

  const fetchPreciosSalon = useCallback(async () => {
    setLoadingSalon(true);
    try {
      const { data, error } = await supabase
        .from('reventa_productos_salon')
        .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
        .eq('activo', true)
        .order('nombre');

      if (error) throw error;
      if (data) setPreciosSalon(data as SalonPrecio[]);
    } catch (err) {
      console.error('Error cargando precios de salon:', err);
      showToast('No se pudo cargar el catalogo de salon.', 'error');
    } finally {
      setLoadingSalon(false);
    }
  }, [showToast]);

  const fetchPreciosEmpleados = useCallback(async () => {
    setLoadingEmpleados(true);
    try {
      const [preciosRes, historialRes] = await Promise.all([
        supabase
          .from('reventa_productos_empleados')
          .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
          .eq('activo', true)
          .order('nombre'),
        supabase
          .from('reventa_productos_empleados_historial')
          .select('producto_id, precio, cambiado_en, reventa_productos_empleados(nombre)')
          .order('cambiado_en', { ascending: false })
          .limit(40),
      ]);

      if (preciosRes.error) throw preciosRes.error;
      if (preciosRes.data) setPreciosEmpleados(preciosRes.data as EmpleadoPrecio[]);

      if (historialRes.error) throw historialRes.error;
      if (historialRes.data) setHistorialEmpleados(historialRes.data as EmpleadoPrecioHistorial[]);
    } catch (err) {
      console.error('Error cargando precios de empleados:', err);
      showToast('No se pudo cargar el catalogo de empleados.', 'error');
    } finally {
      setLoadingEmpleados(false);
    }
  }, [showToast]);

  const fetchPromociones = useCallback(async () => {
    setLoadingPromociones(true);
    try {
      const { data, error } = await supabase
        .from('promociones')
        .select('id, producto, cantidad, unidad, precio, destino, detalle, updated_at, activo, created_at')
        .eq('activo', true)
        .order('producto', { ascending: true });
      if (error) throw error;
      if (data) setPromociones(data as PromocionPrecio[]);
    } catch (err) {
      console.error('Error cargando promociones:', err);
      showToast('No se pudieron cargar las promociones.', 'error');
    } finally {
      setLoadingPromociones(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchPreciosVariedad();
    void fetchPreciosReventa();
    void fetchPreciosSalon();
    void fetchPreciosEmpleados();
    void fetchPromociones();
  }, [fetchPreciosVariedad, fetchPreciosReventa, fetchPreciosSalon, fetchPreciosEmpleados, fetchPromociones]);

  const productosUnificados = useMemo(() => {
    const map = new Map<string, {
      nombre: string;
      reventa?: ReventaPrecio;
      salon?: SalonPrecio;
      empleados?: EmpleadoPrecio;
      categoria: string;
      diferenciaPorcentual: number | null;
    }>();

    preciosReventa.forEach((item) => {
      map.set(item.nombre, {
        nombre: item.nombre,
        reventa: item,
        categoria: item.categoria ?? 'Sin categoría',
        diferenciaPorcentual: null,
      });
    });

    preciosSalon.forEach((item) => {
      const existing = map.get(item.nombre);
      if (existing) {
        existing.salon = item;
        if (existing.reventa && item.precio > 0) {
          existing.diferenciaPorcentual = Math.round(
            ((item.precio - existing.reventa.precio) / existing.reventa.precio) * 100
          );
        }
      } else {
        map.set(item.nombre, {
          nombre: item.nombre,
          salon: item,
          categoria: item.categoria ?? 'Sin categoría',
          diferenciaPorcentual: null,
        });
      }
    });

    preciosEmpleados.forEach((item) => {
      const existing = map.get(item.nombre);
      if (existing) {
        existing.empleados = item;
        if (existing.categoria === 'Sin categoría' && item.categoria) {
          existing.categoria = item.categoria;
        }
      } else {
        map.set(item.nombre, {
          nombre: item.nombre,
          empleados: item,
          categoria: item.categoria ?? 'Sin categoría',
          diferenciaPorcentual: null,
        });
      }
    });

    return Array.from(map.values());
  }, [preciosReventa, preciosSalon, preciosEmpleados]);

  const preciosStats = usePreciosStats(preciosVariedad, preciosReventa, preciosSalon, preciosEmpleados, productosUnificados);
  const historialUnificado = useHistorialUnificado(historialVariedad, historialReventa, historialEmpleados);

  const categoriasFiestas = useMemo(() => {
    const map = new Map<string, number>();
    preciosVariedad.forEach((p) => {
      const cat = p.categoria ?? 'Sin categoría';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  }, [preciosVariedad]);

  const categoriasCatalogoContadas = useMemo(() => {
    const map = new Map<string, number>();
    productosUnificados.forEach((p) => {
      map.set(p.categoria, (map.get(p.categoria) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  }, [productosUnificados]);

  const handleAjustarFiestas = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosVariedad.filter((p) => (p.categoria ?? 'Sin categoría') === categoria);
        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await (supabase as any).from('variedad_precios').update({ precio: nuevoPrecio }).eq('variedad', producto.variedad);
        }
        await fetchPreciosVariedad();
      } finally {
        setSaving(false);
      }
    },
    [preciosVariedad, fetchPreciosVariedad]
  );

  const handleAjustarReventa = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosReventa.filter((p) => (p.categoria ?? 'Sin categoría') === categoria);
        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await (supabase as any).from('reventa_productos').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }
        await fetchPreciosReventa();
      } finally {
        setSaving(false);
      }
    },
    [preciosReventa, fetchPreciosReventa]
  );

  const handleAjustarSalon = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosSalon.filter((p) => (p.categoria ?? 'Sin categoría') === categoria);
        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await (supabase as any).from('reventa_productos_salon').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }
        await fetchPreciosSalon();
      } finally {
        setSaving(false);
      }
    },
    [preciosSalon, fetchPreciosSalon]
  );

  const handleAjustarEmpleados = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosEmpleados.filter((p) => (p.categoria ?? 'Sin categoría') === categoria);
        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await (supabase as any).from('reventa_productos_empleados').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }
        await fetchPreciosEmpleados();
      } finally {
        setSaving(false);
      }
    },
    [preciosEmpleados, fetchPreciosEmpleados]
  );


  const handleRenombrarCategoria = useCallback(
    async (categoriaActual: string, categoriaNueva: string) => {
      setSaving(true);
      try {
        await (supabase as any).from('reventa_productos').update({ categoria: categoriaNueva }).eq('categoria', categoriaActual);
        await (supabase as any).from('reventa_productos_salon').update({ categoria: categoriaNueva }).eq('categoria', categoriaActual);
        await (supabase as any).from('reventa_productos_empleados').update({ categoria: categoriaNueva }).eq('categoria', categoriaActual);
        await Promise.all([fetchPreciosReventa(), fetchPreciosSalon(), fetchPreciosEmpleados()]);
      } finally {
        setSaving(false);
      }
    },
    [fetchPreciosReventa, fetchPreciosSalon, fetchPreciosEmpleados]
  );

  const handleImportarCatalogo = useCallback(
    async (rows: ParsedCSVRow[]) => {
      setSaving(true);
      try {
        for (const row of rows) {
          if (row.precioReventa) {
            await (supabase as any).from('reventa_productos').upsert(
              {
                nombre: row.nombre,
                precio: row.precioReventa,
                categoria: row.categoria ?? 'Sin categoría',
                activo: true,
              },
              { onConflict: 'nombre' }
            );
          }
          if (row.precioSalon) {
            await (supabase as any).from('reventa_productos_salon').upsert(
              {
                nombre: row.nombre,
                precio: row.precioSalon,
                categoria: row.categoria ?? 'Sin categoría',
                activo: true,
              },
              { onConflict: 'nombre' }
            );
          }
          if (row.precioEmpleados) {
            await (supabase as any).from('reventa_productos_empleados').upsert(
              {
                nombre: row.nombre,
                precio: row.precioEmpleados,
                categoria: row.categoria ?? 'Sin categoría',
                activo: true,
              },
              { onConflict: 'nombre' }
            );
          }
        }
        await Promise.all([fetchPreciosReventa(), fetchPreciosSalon(), fetchPreciosEmpleados()]);
      } finally {
        setSaving(false);
      }
    },
    [fetchPreciosReventa, fetchPreciosSalon, fetchPreciosEmpleados]
  );

  const handleImportarFiestas = useCallback(
    async (rows: ParsedCSVRow[]) => {
      setSaving(true);
      try {
        for (const row of rows) {
          await (supabase as any).from('variedad_precios').upsert({
            variedad: row.nombre,
            precio: row.precio,
            categoria: row.categoria ?? 'Sin categoría',
            destino: 'pedidos',
            activo: true,
          }, { onConflict: 'variedad' });
        }
        await fetchPreciosVariedad();
      } finally {
        setSaving(false);
      }
    },
    [fetchPreciosVariedad]
  );

  const variedadesSugeridas = useMemo(() => {
    const categoria = VARIEDADES_CATEGORIZADAS.find((cat) => cat.label === nuevaCategoriaVariedad);
    return categoria?.opciones ?? [];
  }, [nuevaCategoriaVariedad]);

  const variedadesSugeridasEdicion = useMemo(() => {
    const categoria = VARIEDADES_CATEGORIZADAS.find((cat) => cat.label === editarVariedadCategoria);
    return categoria?.opciones ?? [];
  }, [editarVariedadCategoria]);

  const categoriasCatalogo = useMemo(() => {
    const base = VARIEDADES_CATEGORIZADAS.map((categoria) => categoria.label);
    const set = new Set<string>(base);
    preciosReventa.forEach((item) => {
      if (item.categoria) set.add(item.categoria);
    });
    preciosSalon.forEach((item) => {
      if (item.categoria) set.add(item.categoria);
    });
    preciosEmpleados.forEach((item) => {
      if (item.categoria) set.add(item.categoria);
    });
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [preciosReventa, preciosSalon, preciosEmpleados]);

  const promocionesFiltradas = useMemo(() => {
    const term = normalizeStr(search);
    if (!term) return promociones;
    return promociones.filter((promo) => normalizeStr(promo.producto).includes(term));
  }, [promociones, search]);

  const opcionesProductoPromo = useMemo(() => {
    const fiestas = preciosVariedad.map((row) => row.variedad);
    const reventa = preciosReventa.map((row) => row.nombre);
    const salon = preciosSalon.map((row) => row.nombre);
    return {
      pedidos: Array.from(new Set(fiestas)).sort((a, b) => a.localeCompare(b, 'es')),
      reventa: Array.from(new Set(reventa)).sort((a, b) => a.localeCompare(b, 'es')),
      salon: Array.from(new Set(salon)).sort((a, b) => a.localeCompare(b, 'es')),
    };
  }, [preciosVariedad, preciosReventa, preciosSalon]);

  const construirDetallePromo = (
    tipo: 'surtidas' | 'detalle',
    items: Array<{ nombre: string; cantidad: string }>
  ): PromocionDetalle | null => {
    if (tipo === 'surtidas') {
      return { tipo: 'surtidas' };
    }
    const normalizados = items
      .map((item) => ({
        nombre: item.nombre.trim(),
        cantidad: Number(item.cantidad),
      }))
      .filter((item) => item.nombre && Number.isFinite(item.cantidad) && item.cantidad > 0);
    return { tipo: 'detalle', items: normalizados };
  };

  useEffect(() => {
    if (!usarCategoriaCatalogoNueva && !nuevaCategoriaCatalogo && categoriasCatalogo.length > 0) {
      setNuevaCategoriaCatalogo(categoriasCatalogo[0]);
    }
  }, [categoriasCatalogo, nuevaCategoriaCatalogo, usarCategoriaCatalogoNueva]);

  const obtenerCategoriaDeVariedad = (variedad: string): VariedadCategoria =>
    VARIEDADES_CATEGORIZADAS.find((cat) => cat.opciones.some((op) => op.value === variedad))?.label ??
    (VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');

  const filtradosVariedad = useMemo(() => {
    const term = normalizeStr(search);
    if (!term) return preciosVariedad;
    return preciosVariedad.filter((p) => normalizeStr(p.variedad).includes(term));
  }, [preciosVariedad, search]);

  const seccionesVariedad = useMemo(() => {
    const map = new Map<string, VariedadPrecio[]>();
    filtradosVariedad.forEach((row) => {
      const categoria = row.categoria ?? obtenerCategoriaDeVariedad(row.variedad);
      const entries = map.get(categoria) ?? [];
      entries.push(row);
      map.set(categoria, entries);
    });
    const base = VARIEDADES_CATEGORIZADAS.map((categoria) => categoria.label);
    const baseSet = new Set<string>(base);
    const otras = Array.from(map.keys())
      .filter((categoria) => !baseSet.has(categoria))
      .sort((a, b) => a.localeCompare(b, 'es'));
    return [...base, ...otras].reduce((acc, categoria) => {
      const rows = map.get(categoria);
      if (!rows?.length) return acc;
      acc.push({ categoria, rows });
      return acc;
    }, [] as Array<{ categoria: string; rows: VariedadPrecio[] }>);
  }, [filtradosVariedad, obtenerCategoriaDeVariedad]);

  const categoriasVariedad = useMemo(() => seccionesVariedad.map((seccion) => seccion.categoria), [seccionesVariedad]);

  const seccionesVariedadFiltradas = useMemo(() => {
    if (filtroCategoriaVariedad === 'Todas') return seccionesVariedad;
    return seccionesVariedad.filter((seccion) => seccion.categoria === filtroCategoriaVariedad);
  }, [seccionesVariedad, filtroCategoriaVariedad]);

  const totalVariedadFiltradas = useMemo(
    () => seccionesVariedadFiltradas.reduce((acc, seccion) => acc + seccion.rows.length, 0),
    [seccionesVariedadFiltradas]
  );

  const preciosUnificados = useMemo(() => {
    const map = new Map<string, { nombre: string; reventa?: ReventaPrecio; salon?: SalonPrecio; empleados?: EmpleadoPrecio }>();
    preciosReventa.forEach((item) => {
      map.set(item.nombre, { nombre: item.nombre, reventa: item });
    });
    preciosSalon.forEach((item) => {
      const existing = map.get(item.nombre);
      map.set(item.nombre, { nombre: item.nombre, reventa: existing?.reventa, salon: item, empleados: existing?.empleados });
    });
    preciosEmpleados.forEach((item) => {
      const existing = map.get(item.nombre);
      map.set(item.nombre, { nombre: item.nombre, reventa: existing?.reventa, salon: existing?.salon, empleados: item });
    });
    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [preciosReventa, preciosSalon, preciosEmpleados]);

  const filtradosUnificados = useMemo(() => {
    const term = normalizeStr(search);
    if (!term) return preciosUnificados;
    return preciosUnificados.filter((item) => normalizeStr(item.nombre).includes(term));
  }, [preciosUnificados, search]);

  const seccionesUnificadas = useMemo(() => {
    const map = new Map<string, typeof filtradosUnificados>();
    filtradosUnificados.forEach((row) => {
      const categoria = row.reventa?.categoria || row.salon?.categoria || row.empleados?.categoria || 'Sin categoría';
      const entries = map.get(categoria) ?? [];
      entries.push(row);
      map.set(categoria, entries);
    });
    const base = categoriasCatalogo.filter((categoria) => map.has(categoria));
    const otras = Array.from(map.keys())
      .filter((categoria) => !base.includes(categoria))
      .sort((a, b) => a.localeCompare(b, 'es'));
    return [...base, ...otras].reduce((acc, categoria) => {
      const rows = map.get(categoria);
      if (!rows?.length) return acc;
      acc.push({ categoria, rows });
      return acc;
    }, [] as Array<{ categoria: string; rows: typeof filtradosUnificados }>);
  }, [filtradosUnificados, categoriasCatalogo]);

  const obtenerUnidadesDisponibles = useCallback((row: (typeof filtradosUnificados)[number]) => {
    const permiteGr = row.reventa?.permite_gr ?? row.salon?.permite_gr ?? row.empleados?.permite_gr ?? false;
    const permiteKg = row.reventa?.permite_kg ?? row.salon?.permite_kg ?? row.empleados?.permite_kg ?? false;
    const permiteUn = row.reventa?.permite_un ?? row.salon?.permite_un ?? row.empleados?.permite_un ?? false;
    const permitePaq = row.reventa?.permite_paq ?? row.salon?.permite_paq ?? row.empleados?.permite_paq ?? false;
    const unidades: string[] = [];
    if (permiteGr) unidades.push('gr');
    if (permiteKg) unidades.push('kg');
    if (permiteUn) unidades.push('un');
    if (permitePaq) unidades.push('paq');
    return unidades;
  }, []);

  const categoriasUnificadas = useMemo(
    () => seccionesUnificadas.map((seccion) => seccion.categoria),
    [seccionesUnificadas]
  );

  const seccionesUnificadasFiltradas = useMemo(() => {
    if (filtroCategoriaUnificada === 'Todas') return seccionesUnificadas;
    return seccionesUnificadas.filter((seccion) => seccion.categoria === filtroCategoriaUnificada);
  }, [seccionesUnificadas, filtroCategoriaUnificada]);

  const totalUnificadasFiltradas = useMemo(
    () => seccionesUnificadasFiltradas.reduce((acc, seccion) => acc + seccion.rows.length, 0),
    [seccionesUnificadasFiltradas]
  );

  useEffect(() => {
    if (filtroCategoriaVariedad !== 'Todas' && !categoriasVariedad.includes(filtroCategoriaVariedad)) {
      setFiltroCategoriaVariedad('Todas');
    }
  }, [categoriasVariedad, filtroCategoriaVariedad]);

  useEffect(() => {
    if (filtroCategoriaUnificada !== 'Todas' && !categoriasUnificadas.includes(filtroCategoriaUnificada)) {
      setFiltroCategoriaUnificada('Todas');
    }
  }, [categoriasUnificadas, filtroCategoriaUnificada]);

  useEffect(() => {
    const channel = supabase
      .channel('precios-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'variedad_precios' },
        () => void fetchPreciosVariedad()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos' },
        () => void fetchPreciosReventa()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos_salon' },
        () => void fetchPreciosSalon()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos_empleados' },
        () => void fetchPreciosEmpleados()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'promociones' },
        () => void fetchPromociones()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPreciosVariedad, fetchPreciosReventa, fetchPreciosSalon, fetchPreciosEmpleados, fetchPromociones]);

  const crearPromocion = async () => {
    const producto = promoProducto.trim();
    const cantidadNumber = Number(promoCantidad);
    const precioNumber = Number(promoPrecio);
    if (!producto) {
      showToast('Ingresa un producto para la promo.', 'error');
      return;
    }
    if (!Number.isFinite(cantidadNumber) || cantidadNumber <= 0) {
      showToast('Ingresa una cantidad valida para la promo.', 'error');
      return;
    }
    if (!Number.isFinite(precioNumber) || precioNumber <= 0) {
      showToast('Ingresa un precio valido para la promo.', 'error');
      return;
    }
    if (promoDetalleTipo === 'detalle') {
      const itemsValidos = promoDetalleItems.some(
        (item) => item.nombre.trim() && Number(item.cantidad) > 0
      );
      if (!itemsValidos) {
        showToast('Agrega al menos un detalle para la promo.', 'error');
        return;
      }
    }

    setSavingPromocion(true);
    try {
      const payload = {
        producto,
        cantidad: Number(cantidadNumber),
        unidad: promoUnidad,
        precio: Math.round(precioNumber),
        destino: promoDestino,
        detalle: construirDetallePromo(promoDetalleTipo, promoDetalleItems),
        activo: true,
      };
      const { error } = await (supabase as any).from('promociones').insert(payload);
      if (error) throw error;
      showToast('Promoción creada.', 'success');
      setPromoProducto('');
      setPromoCantidad('');
      setPromoPrecio('');
      setPromoUnidad('un');
      setPromoDetalleTipo('surtidas');
      setPromoDetalleItems([]);
      await fetchPromociones();
    } catch (err) {
      console.error('Error creando promoción:', err);
      showToast('No se pudo crear la promoción.', 'error');
    } finally {
      setSavingPromocion(false);
    }
  };

  const abrirEdicionPromocion = (promo: PromocionPrecio) => {
    setEditPromo(promo);
    setEditPromoProducto(promo.producto ?? '');
    setEditPromoCantidad(String(promo.cantidad ?? ''));
    setEditPromoUnidad((promo.unidad ?? 'un') as 'un' | 'kg' | 'paq' | 'gr');
    setEditPromoPrecio(String(promo.precio ?? ''));
    setEditPromoDestino(promo.destino ?? 'pedidos');
    const detalle = promo.detalle ?? { tipo: 'surtidas' as const };
    setEditPromoDetalleTipo(detalle.tipo ?? 'surtidas');
    const items = detalle.items ?? [];
    setEditPromoDetalleItems(
      items.map((item) => ({ nombre: item.nombre ?? '', cantidad: String(item.cantidad ?? '') }))
    );
  };

  const cerrarEdicionPromocion = () => {
    setEditPromo(null);
    setEditPromoProducto('');
    setEditPromoCantidad('');
    setEditPromoUnidad('un');
    setEditPromoPrecio('');
    setEditPromoDestino('pedidos');
    setEditPromoDetalleTipo('surtidas');
    setEditPromoDetalleItems([]);
  };

  const guardarEdicionPromocion = async () => {
    if (!editPromo) return;
    const producto = editPromoProducto.trim();
    const cantidadNumber = Number(editPromoCantidad);
    const precioNumber = Number(editPromoPrecio);
    if (!producto) {
      showToast('Ingresa un producto para la promo.', 'error');
      return;
    }
    if (!Number.isFinite(cantidadNumber) || cantidadNumber <= 0) {
      showToast('Ingresa una cantidad valida para la promo.', 'error');
      return;
    }
    if (!Number.isFinite(precioNumber) || precioNumber <= 0) {
      showToast('Ingresa un precio valido para la promo.', 'error');
      return;
    }
    if (editPromoDetalleTipo === 'detalle') {
      const itemsValidos = editPromoDetalleItems.some(
        (item) => item.nombre.trim() && Number(item.cantidad) > 0
      );
      if (!itemsValidos) {
        showToast('Agrega al menos un detalle para la promo.', 'error');
        return;
      }
    }

    setSavingPromocion(true);
    try {
      const payload = {
        producto,
        cantidad: Number(cantidadNumber),
        unidad: editPromoUnidad,
        precio: Math.round(precioNumber),
        destino: editPromoDestino,
        detalle: construirDetallePromo(editPromoDetalleTipo, editPromoDetalleItems),
      };
      const { error } = await (supabase as any)
        .from('promociones')
        .update(payload)
        .eq('id', editPromo.id);
      if (error) throw error;
      showToast('Promoción actualizada.', 'success');
      cerrarEdicionPromocion();
      await fetchPromociones();
    } catch (err) {
      console.error('Error actualizando promoción:', err);
      showToast('No se pudo actualizar la promoción.', 'error');
    } finally {
      setSavingPromocion(false);
    }
  };

  const eliminarPromocion = async (promo: PromocionPrecio) => {
    setSavingPromocion(true);
    try {
      const { error } = await (supabase as any)
        .from('promociones')
        .update({ activo: false })
        .eq('id', promo.id);
      if (error) throw error;
      showToast('Promoción eliminada.', 'success');
      await fetchPromociones();
    } catch (err) {
      console.error('Error eliminando promoción:', err);
      showToast('No se pudo eliminar la promoción.', 'error');
    } finally {
      setSavingPromocion(false);
    }
  };

  const abrirEdicion = (target: EditTarget) => {
    setEditTarget(target);
    setNuevoNombreEditar(target.tipo === 'catalogo' ? target.nombre : '');
    if (target.tipo === 'variedad') {
      setNuevoPrecio(String(target.precio ?? ''));
      setEditarVariedadNombre(target.label);
      setEditarVariedadCategoria(target.categoria || obtenerCategoriaDeVariedad(target.label));
      setEditarProductoCategoria(VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
      setEditarPermiteGr(false);
      setEditarPermiteKg(false);
      setEditarPermiteUn(true);
      setEditarPermitePaq(true);
    } else {
      setEditarProductoCategoria(target.categoria ?? VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
      setEditarVariedadNombre('');
      setEditarPermiteGr(Boolean(target.permite_gr));
      setEditarPermiteKg(Boolean(target.permite_kg));
      setEditarPermiteUn(Boolean(target.permite_un));
      setEditarPermitePaq(Boolean(target.permite_paq));
      const tieneReventa = Boolean(target.reventaId);
      const tieneSalon = Boolean(target.salonId);
      const tieneEmpleados = Boolean(target.empleadosId);
      if (tieneReventa && tieneSalon && tieneEmpleados) {
        setEditarDestinoCatalogo('todos');
        setNuevoPrecio(String(target.precioReventa ?? target.precioSalon ?? target.precioEmpleados ?? ''));
      } else if (tieneReventa && tieneSalon) {
        setEditarDestinoCatalogo('ambos');
        setNuevoPrecio(String(target.precioReventa ?? target.precioSalon ?? ''));
      } else if (tieneReventa) {
        setEditarDestinoCatalogo('reventa');
        setNuevoPrecio(String(target.precioReventa ?? ''));
      } else if (tieneSalon) {
        setEditarDestinoCatalogo('salon');
        setNuevoPrecio(String(target.precioSalon ?? ''));
      } else {
        setEditarDestinoCatalogo('empleados');
        setNuevoPrecio(String(target.precioEmpleados ?? ''));
      }
    }
    setRenombrarCategoria(false);
    setNuevoNombreCategoria('');
    setAplicarPrecioCategoria(false);
  };

  const cerrarEdicion = () => {
    setEditTarget(null);
    setNuevoPrecio('');
    setNuevoNombreEditar('');
    setEditarVariedadNombre('');
    setEditarVariedadCategoria(VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
    setEditarProductoCategoria(VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
    setEditarPermiteGr(false);
    setEditarPermiteKg(false);
    setEditarPermiteUn(true);
    setEditarPermitePaq(true);
    setEditarDestinoCatalogo('reventa');
    setRenombrarCategoria(false);
    setNuevoNombreCategoria('');
    setAplicarPrecioCategoria(false);
  };
  const guardarPrecio = async (decisionAplicarCategoria?: boolean) => {
    if (!editTarget) return;
    if (editTarget.tipo === 'catalogo' && !nuevoNombreEditar.trim()) {
      showToast('Ingresa un nombre para el producto.', 'error');
      return;
    }
    if (editTarget.tipo === 'catalogo' && !editarProductoCategoria.trim()) {
      showToast('Ingresa una categoria.', 'error');
      return;
    }
    if (
      editTarget.tipo === 'catalogo' &&
      !editarPermiteGr &&
      !editarPermiteKg &&
      !editarPermiteUn &&
      !editarPermitePaq
    ) {
      showToast('Selecciona al menos una unidad de venta.', 'error');
      return;
    }
    if (
      editTarget.tipo === 'catalogo' &&
      renombrarCategoria &&
      !nuevoNombreCategoria.trim()
    ) {
      showToast('Ingresa el nuevo nombre de la categoria.', 'error');
      return;
    }
    if (editTarget.tipo === 'variedad' && !editarVariedadNombre.trim()) {
      showToast('Ingresa una variedad.', 'error');
      return;
    }
    const precioNumber = Number(nuevoPrecio);
    if (!Number.isFinite(precioNumber) || precioNumber <= 0) {
      showToast('Ingresa un monto valido.', 'error');
      return;
    }

    const precioNuevo = Math.round(precioNumber);
    const skipConfirm = decisionAplicarCategoria !== undefined;
    let aplicarPorCategoria =
      decisionAplicarCategoria !== undefined ? decisionAplicarCategoria : aplicarPrecioCategoria;
    const precioAnterior =
      editTarget.tipo === 'variedad'
        ? Math.round(Number(editTarget.precio ?? 0))
        : Math.round(
          Number(
            editarDestinoCatalogo === 'salon'
              ? editTarget.precioSalon ?? editTarget.precioReventa ?? editTarget.precioEmpleados ?? 0
              : editarDestinoCatalogo === 'empleados'
                ? editTarget.precioEmpleados ?? editTarget.precioReventa ?? editTarget.precioSalon ?? 0
                : editTarget.precioReventa ?? editTarget.precioSalon ?? editTarget.precioEmpleados ?? 0
          )
        );
    const precioCambio = precioNuevo !== precioAnterior;
    const categoriaOriginal =
      (editTarget.tipo === 'variedad' ? editarVariedadCategoria : editTarget.categoria)?.trim() ||
      editarProductoCategoria.trim();
    const categoriaProducto = renombrarCategoria ? nuevoNombreCategoria.trim() : editarProductoCategoria.trim();
    const categoriaActual = editTarget.tipo === 'variedad' ? editarVariedadCategoria : categoriaProducto;
    if (precioCambio && categoriaActual && !aplicarPorCategoria && !skipConfirm) {
      const destino =
        editTarget.tipo === 'variedad'
          ? 'fiestas'
          : editarDestinoCatalogo === 'salon'
            ? 'salon'
            : editarDestinoCatalogo === 'empleados'
              ? 'empleados'
              : 'reventa';
      setConfirmCategoria({
        categoria: categoriaActual,
        destino,
        onConfirm: (aplicarATodos) => {
          setConfirmCategoria(null);
          if (aplicarATodos) {
            setAplicarPrecioCategoria(true);
          }
          void guardarPrecio(aplicarATodos);
        },
      });
      return;
    }

    setSaving(true);
    try {
      if (editTarget.tipo === 'variedad') {
        const variedadNueva = editarVariedadNombre.trim();
        if (aplicarPorCategoria) {
          const { error: categoriaError } = await (supabase as any)
            .from('variedad_precios')
            .update({ precio: precioNuevo, activo: true })
            .eq('categoria', editarVariedadCategoria)
            .eq('destino', 'pedidos');
          if (categoriaError) throw categoriaError;
        }
        const { error } = await (supabase as any)
          .from('variedad_precios')
          .update({
            variedad: variedadNueva,
            precio: precioNuevo,
            activo: true,
            categoria: editarVariedadCategoria,
            destino: 'pedidos',
          })
          .eq('variedad', editTarget.id);
        if (error) throw error;
        await fetchPreciosVariedad();
      } else if (editTarget.tipo === 'catalogo') {
        const aplicarReventa =
          editarDestinoCatalogo === 'reventa' || editarDestinoCatalogo === 'ambos' || editarDestinoCatalogo === 'todos';
        const aplicarSalon =
          editarDestinoCatalogo === 'salon' || editarDestinoCatalogo === 'ambos' || editarDestinoCatalogo === 'todos';
        const aplicarEmpleados = editarDestinoCatalogo === 'empleados' || editarDestinoCatalogo === 'todos';

        if (renombrarCategoria && categoriaOriginal && categoriaProducto && categoriaOriginal !== categoriaProducto) {
          if (aplicarReventa) {
            const { error: renameError } = await (supabase as any)
              .from('reventa_productos')
              .update({ categoria: categoriaProducto })
              .eq('categoria', categoriaOriginal);
            if (renameError) throw renameError;
          }
          if (aplicarSalon) {
            const { error: renameError } = await (supabase as any)
              .from('reventa_productos_salon')
              .update({ categoria: categoriaProducto })
              .eq('categoria', categoriaOriginal);
            if (renameError) throw renameError;
          }
          if (aplicarEmpleados) {
            const { error: renameError } = await (supabase as any)
              .from('reventa_productos_empleados')
              .update({ categoria: categoriaProducto })
              .eq('categoria', categoriaOriginal);
            if (renameError) throw renameError;
          }
        }

        if (aplicarPorCategoria) {
          if (aplicarReventa) {
            const { error: categoriaError } = await (supabase as any)
              .from('reventa_productos')
              .update({ precio: precioNuevo })
              .eq('categoria', categoriaProducto);
            if (categoriaError) throw categoriaError;
          }
          if (aplicarSalon) {
            const { error: categoriaError } = await (supabase as any)
              .from('reventa_productos_salon')
              .update({ precio: precioNuevo })
              .eq('categoria', categoriaProducto);
            if (categoriaError) throw categoriaError;
          }
          if (aplicarEmpleados) {
            const { error: categoriaError } = await (supabase as any)
              .from('reventa_productos_empleados')
              .update({ precio: precioNuevo })
              .eq('categoria', categoriaProducto);
            if (categoriaError) throw categoriaError;
          }
        }

        if (aplicarReventa) {
          if (editTarget.reventaId) {
            const { error } = await (supabase as any)
              .from('reventa_productos')
              .update({
                precio: precioNuevo,
                nombre: nuevoNombreEditar.trim(),
                categoria: categoriaProducto,
                permite_gr: editarPermiteGr,
                permite_kg: editarPermiteKg,
                permite_un: editarPermiteUn,
                permite_paq: editarPermitePaq,
              })
              .eq('id', editTarget.reventaId);
            if (error) throw error;
          } else {
            const { error } = await (supabase as any)
              .from('reventa_productos')
              .upsert(
                {
                  nombre: nuevoNombreEditar.trim(),
                  precio: precioNuevo,
                  categoria: categoriaProducto,
                  permite_gr: editarPermiteGr,
                  permite_kg: editarPermiteKg,
                  permite_un: editarPermiteUn,
                  permite_paq: editarPermitePaq,
                  activo: true,
                },
                { onConflict: 'nombre' }
              );
            if (error) throw error;
          }
        }

        if (aplicarSalon) {
          if (editTarget.salonId) {
            const { error } = await (supabase as any)
              .from('reventa_productos_salon')
              .update({
                precio: precioNuevo,
                nombre: nuevoNombreEditar.trim(),
                categoria: categoriaProducto,
                permite_gr: editarPermiteGr,
                permite_kg: editarPermiteKg,
                permite_un: editarPermiteUn,
                permite_paq: editarPermitePaq,
              })
              .eq('id', editTarget.salonId);
            if (error) throw error;
          } else {
            const { error } = await (supabase as any)
              .from('reventa_productos_salon')
              .upsert(
                {
                  nombre: nuevoNombreEditar.trim(),
                  precio: precioNuevo,
                  categoria: categoriaProducto,
                  permite_gr: editarPermiteGr,
                  permite_kg: editarPermiteKg,
                  permite_un: editarPermiteUn,
                  permite_paq: editarPermitePaq,
                  activo: true,
                },
                { onConflict: 'nombre' }
              );
            if (error) throw error;
          }
        }

        if (aplicarEmpleados) {
          if (editTarget.empleadosId) {
            const { error } = await (supabase as any)
              .from('reventa_productos_empleados')
              .update({
                precio: precioNuevo,
                nombre: nuevoNombreEditar.trim(),
                categoria: categoriaProducto,
                permite_gr: editarPermiteGr,
                permite_kg: editarPermiteKg,
                permite_un: editarPermiteUn,
                permite_paq: editarPermitePaq,
              })
              .eq('id', editTarget.empleadosId);
            if (error) throw error;
          } else {
            const { error } = await (supabase as any)
              .from('reventa_productos_empleados')
              .upsert(
                {
                  nombre: nuevoNombreEditar.trim(),
                  precio: precioNuevo,
                  categoria: categoriaProducto,
                  permite_gr: editarPermiteGr,
                  permite_kg: editarPermiteKg,
                  permite_un: editarPermiteUn,
                  permite_paq: editarPermitePaq,
                  activo: true,
                },
                { onConflict: 'nombre' }
              );
            if (error) throw error;
          }
        }

        await Promise.all([fetchPreciosReventa(), fetchPreciosSalon(), fetchPreciosEmpleados()]);
      }
      showToast('Cambios guardados correctamente.', 'success');
      cerrarEdicion();
    } catch (err) {
      console.error('Error guardando precio:', err);
      showToast('No se pudo guardar el nuevo precio.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const doEliminarVariedad = async (variedad: VariedadPrecio) => {
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('variedad_precios')
        .update({ activo: false })
        .eq('variedad', variedad.variedad);
      if (error) throw error;
      showToast('Producto eliminado del catálogo.', 'success');
      await fetchPreciosVariedad();
    } catch (err) {
      console.error('Error eliminando variedad:', err);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setSaving(false);
      setConfirmDelete(null);
    }
  };

  const doEliminarProductoReventa = async (producto: ReventaPrecio) => {
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_productos')
        .update({ activo: false })
        .eq('id', producto.id);
      if (error) throw error;
      showToast('Producto eliminado del catálogo.', 'success');
      await fetchPreciosReventa();
    } catch (err) {
      console.error('Error eliminando producto de reventa:', err);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setSaving(false);
      setConfirmDelete(null);
    }
  };

  const doEliminarProductoSalon = async (producto: SalonPrecio) => {
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_productos_salon')
        .update({ activo: false })
        .eq('id', producto.id);
      if (error) throw error;
      showToast('Producto eliminado del catalogo.', 'success');
      await fetchPreciosSalon();
    } catch (err) {
      console.error('Error eliminando producto de salon:', err);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setSaving(false);
      setConfirmDelete(null);
    }
  };

  const doEliminarProductoEmpleados = async (producto: EmpleadoPrecio) => {
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_productos_empleados')
        .update({ activo: false })
        .eq('id', producto.id);
      if (error) throw error;
      showToast('Producto eliminado del catalogo.', 'success');
      await fetchPreciosEmpleados();
    } catch (err) {
      console.error('Error eliminando producto de empleados:', err);
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setSaving(false);
      setConfirmDelete(null);
    }
  };

  const crearProducto = async () => {
    const nombre = nuevoNombre.trim();
    const categoriaCatalogoFinal = usarCategoriaCatalogoNueva
      ? nuevaCategoriaCatalogoNueva.trim()
      : nuevaCategoriaCatalogo.trim();
    const precioPedidosNumber = destinoPedidos ? Number(nuevoPrecioPedidos) : null;
    const precioReventaNumber = destinoReventa ? Number(nuevoPrecioReventa) : null;
    const precioSalonNumber = destinoSalon ? Number(nuevoPrecioSalon) : null;
    const precioEmpleadosNumber = destinoEmpleados ? Number(nuevoPrecioEmpleados) : null;
    const precioFanzolatolNumber = destinoFanzolato ? Number(nuevoPrecioFanzolato) : null;

    if (!nombre) {
      showToast('Ingresa un nombre.', 'error');
      return;
    }
    if (destinoPedidos && (!Number.isFinite(precioPedidosNumber) || Number(precioPedidosNumber) <= 0)) {
      showToast('Ingresa un precio valido para fiestas.', 'error');
      return;
    }
    if (destinoReventa && (!Number.isFinite(precioReventaNumber) || Number(precioReventaNumber) <= 0)) {
      showToast('Ingresa un precio valido para reventa.', 'error');
      return;
    }
    if (destinoSalon && (!Number.isFinite(precioSalonNumber) || Number(precioSalonNumber) <= 0)) {
      showToast('Ingresa un precio valido para salon.', 'error');
      return;
    }
    if (destinoEmpleados && (!Number.isFinite(precioEmpleadosNumber) || Number(precioEmpleadosNumber) <= 0)) {
      showToast('Ingresa un precio valido para empleados.', 'error');
      return;
    }
    if (destinoFanzolato && (!Number.isFinite(precioFanzolatolNumber) || Number(precioFanzolatolNumber) <= 0)) {
      showToast('Ingresa un precio válido para Fanzolato.', 'error');
      return;
    }
    if (!destinoPedidos && !destinoReventa && !destinoSalon && !destinoEmpleados && !destinoFanzolato) {
      showToast('Selecciona al menos un destino.', 'error');
      return;
    }
    if (destinoPedidos && !nuevaCategoriaVariedad.trim()) {
      showToast('Ingresa una categoria.', 'error');
      return;
    }
    if ((destinoReventa || destinoSalon || destinoEmpleados || destinoFanzolato) && !categoriaCatalogoFinal) {
      showToast('Ingresa una categoria.', 'error');
      return;
    }
    if (
      (destinoReventa || destinoSalon || destinoEmpleados || destinoFanzolato) &&
      !nuevoPermiteGr &&
      !nuevoPermiteKg &&
      !nuevoPermiteUn &&
      !nuevoPermitePaq
    ) {
      showToast('Selecciona al menos una unidad de venta.', 'error');
      return;
    }

    const upsertVariedad = async () => {
      const payload = {
        variedad: nombre,
        precio: Math.round(Number(precioPedidosNumber ?? 0)),
        activo: true,
        categoria: nuevaCategoriaVariedad.trim(),
        destino: 'pedidos',
      };
      const { error } = await (supabase as any).from('variedad_precios').upsert(payload);
      if (error && String(error?.message || '').toLowerCase().includes('activo')) {
        const fallback = await (supabase as any)
          .from('variedad_precios')
          .upsert({
            variedad: nombre,
            precio: Math.round(Number(precioPedidosNumber ?? 0)),
            categoria: nuevaCategoriaVariedad.trim(),
          });
        if (fallback.error) throw fallback.error;
      } else if (error) {
        throw error;
      }
    };

    const upsertReventa = async () => {
      const payload = {
        nombre,
        precio: Math.round(Number(precioReventaNumber ?? 0)),
        activo: true,
        categoria: categoriaCatalogoFinal,
        permite_gr: nuevoPermiteGr,
        permite_kg: nuevoPermiteKg,
        permite_un: nuevoPermiteUn,
        permite_paq: nuevoPermitePaq,
      };
      const { error } = await (supabase as any)
        .from('reventa_productos')
        .upsert(payload, { onConflict: 'nombre' });
      if (error && String(error?.message || '').toLowerCase().includes('activo')) {
        const fallback = await (supabase as any)
          .from('reventa_productos')
          .upsert(
            {
              nombre,
              precio: Math.round(Number(precioReventaNumber ?? 0)),
              categoria: categoriaCatalogoFinal,
              permite_gr: nuevoPermiteGr,
              permite_kg: nuevoPermiteKg,
              permite_un: nuevoPermiteUn,
              permite_paq: nuevoPermitePaq,
            },
            { onConflict: 'nombre' }
          );
        if (fallback.error) throw fallback.error;
      } else if (error) {
        throw error;
      }
    };

    const upsertSalon = async () => {
      const payload = {
        nombre,
        precio: Math.round(Number(precioSalonNumber ?? 0)),
        activo: true,
        categoria: categoriaCatalogoFinal,
        permite_gr: nuevoPermiteGr,
        permite_kg: nuevoPermiteKg,
        permite_un: nuevoPermiteUn,
        permite_paq: nuevoPermitePaq,
      };
      const { error } = await (supabase as any)
        .from('reventa_productos_salon')
        .upsert(payload, { onConflict: 'nombre' });
      if (error && String(error?.message || '').toLowerCase().includes('activo')) {
        const fallback = await (supabase as any)
          .from('reventa_productos_salon')
          .upsert(
            {
              nombre,
              precio: Math.round(Number(precioSalonNumber ?? 0)),
              categoria: categoriaCatalogoFinal,
              permite_gr: nuevoPermiteGr,
              permite_kg: nuevoPermiteKg,
              permite_un: nuevoPermiteUn,
              permite_paq: nuevoPermitePaq,
            },
            { onConflict: 'nombre' }
          );
        if (fallback.error) throw fallback.error;
      } else if (error) {
        throw error;
      }
    };

    const upsertEmpleados = async () => {
      const payload = {
        nombre,
        precio: Math.round(Number(precioEmpleadosNumber ?? 0)),
        activo: true,
        categoria: categoriaCatalogoFinal,
        permite_gr: nuevoPermiteGr,
        permite_kg: nuevoPermiteKg,
        permite_un: nuevoPermiteUn,
        permite_paq: nuevoPermitePaq,
      };
      const { error } = await (supabase as any)
        .from('reventa_productos_empleados')
        .upsert(payload, { onConflict: 'nombre' });
      if (error && String(error?.message || '').toLowerCase().includes('activo')) {
        const fallback = await (supabase as any)
          .from('reventa_productos_empleados')
          .upsert(
            {
              nombre,
              precio: Math.round(Number(precioEmpleadosNumber ?? 0)),
              categoria: categoriaCatalogoFinal,
              permite_gr: nuevoPermiteGr,
              permite_kg: nuevoPermiteKg,
              permite_un: nuevoPermiteUn,
              permite_paq: nuevoPermitePaq,
            },
            { onConflict: 'nombre' }
          );
        if (fallback.error) throw fallback.error;
      } else if (error) {
        throw error;
      }
    };

    const upsertFanzolato = async () => {
      const payload = {
        nombre,
        precio: Math.round(Number(precioFanzolatolNumber ?? 0)),
        activo: true,
        categoria: categoriaCatalogoFinal,
        permite_gr: nuevoPermiteGr,
        permite_kg: nuevoPermiteKg,
        permite_un: nuevoPermiteUn,
        permite_paq: nuevoPermitePaq,
      };
      const { error } = await (supabase as any)
        .from('fanzolato_productos')
        .upsert(payload, { onConflict: 'nombre' });
      if (error) throw error;
    };

    setSaving(true);
    try {
      if (destinoPedidos) {
        await upsertVariedad();
      }
      if (destinoReventa) {
        await upsertReventa();
      }
      if (destinoSalon) {
        await upsertSalon();
      }
      if (destinoEmpleados) {
        await upsertEmpleados();
      }
      if (destinoFanzolato) {
        await upsertFanzolato();
      }
      showToast('Producto agregado.', 'success');
      setNuevoNombre('');
      setNuevoPrecioPedidos('');
      setNuevoPrecioReventa('');
      setNuevoPrecioSalon('');
      setNuevoPrecioEmpleados('');
      setNuevoPrecioFanzolato('');
      setNuevoDestino({ pedidos: true, reventa: false, salon: false, empleados: false, fanzolato: false });
      setNuevaCategoriaVariedad(VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
      setNuevaCategoriaCatalogoNueva('');
      setUsarCategoriaCatalogoNueva(false);
      setNuevoPermiteGr(false);
      setNuevoPermiteKg(false);
      setNuevoPermiteUn(true);
      setNuevoPermitePaq(true);
      setAddModalOpen(false);
      await Promise.all([fetchPreciosVariedad(), fetchPreciosReventa(), fetchPreciosSalon(), fetchPreciosEmpleados()]);
    } catch (err) {
      console.error('Error creando producto:', err);
      const detail = (err as any)?.message ? ` Detalle: ${(err as any).message}` : '';
      showToast(`No se pudo crear el producto.${detail}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const historialReciente = useMemo(() => {
    const entradas: Array<{ tipo: string; etiqueta: string; precio: number; fecha: string }> = [];
    historialVariedad.forEach((item) => {
      entradas.push({
        tipo: 'Sandwiches',
        etiqueta: item.variedad,
        precio: Number(item.precio ?? 0),
        fecha: item.cambiado_en || '',
      });
    });
    historialReventa.forEach((item) => {
      entradas.push({
        tipo: 'Reventa',
        etiqueta: item.reventa_productos?.nombre || item.producto_id,
        precio: Number(item.precio ?? 0),
        fecha: item.cambiado_en || '',
      });
    });
    historialEmpleados.forEach((item) => {
      entradas.push({
        tipo: 'Empleados',
        etiqueta: item.reventa_productos_empleados?.nombre || item.producto_id,
        precio: Number(item.precio ?? 0),
        fecha: item.cambiado_en || '',
      });
    });
    return entradas
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
      .slice(0, 14);
  }, [historialReventa, historialVariedad, historialEmpleados]);

  if (!isAdmin) {
    return (
      <div className="app-module module-precios mx-auto max-w-3xl space-y-4">
        <div className="card flex items-center gap-3">
          <ShieldAlert className="h-8 w-8 text-red-500" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Acceso restringido</h1>
            <p className="text-slate-600 dark:text-dark-text-secondary">
              Solo el administrador puede editar precios y ver el historial de cambios.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module module-precios mx-auto max-w-screen-2xl space-y-6">
      <header className="module-hero flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Precios</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Productos, promociones y ajustes por categoría.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="module-tab inline-flex h-10 items-center gap-2"
            onClick={() => setListaActiva('promociones')}
          >
            <Clock3 className="h-4 w-4" />
            Nueva promoción
          </button>
          <button
            type="button"
            className="btn-primary inline-flex h-10 items-center gap-2 px-4 text-sm"
            onClick={() => setAddModalOpen(true)}
          >
            <BadgeDollarSign className="h-4 w-4" />
            Nuevo producto
          </button>
        </div>
      </header>

      <section className="space-y-4">
        <DashboardStats stats={preciosStats} />
        <AccionesRapidas
          categoriasFiestas={categoriasFiestas}
          categoriasCatalogo={categoriasCatalogoContadas}
          preciosFiestas={preciosVariedad}
          preciosReventa={preciosReventa}
          preciosSalon={preciosSalon}
          preciosEmpleados={preciosEmpleados}
          onAjustarFiestas={handleAjustarFiestas}
          onAjustarReventa={handleAjustarReventa}
          onAjustarSalon={handleAjustarSalon}
          onAjustarEmpleados={handleAjustarEmpleados}
          onRenombrarCategoria={handleRenombrarCategoria}
          onShowToast={showToast}
          onOpenImportExport={() => setShowImportExport(true)}
        />
      </section>

      <div className="grid gap-6">
        <div className="space-y-6">

          <div className="card space-y-4">
            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
                      Agregar producto
                    </p>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Carga guiada por destino</h3>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setAddModalOpen(true)}
                  >
                    Agregar producto
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-dark-text-secondary">
                  Crea productos para fiestas, salón, reventa o empleados con categoría y precio.
                </p>
              </div>
              <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
                <div className="mb-3">
                  <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
                    Buscar productos
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Filtro general</h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-dark-text-secondary mb-2">
                  Aplica a fiestas, salón, reventa y empleados.
                </p>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input-field"
                  placeholder="Ej. Jamón, Facturas..."
                />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="module-subnav flex flex-wrap items-center gap-2">
              {[
                { key: 'fiestas', label: 'Fiestas' },
                { key: 'catalogo', label: 'Reventa / Salón / Empleados' },
                { key: 'fanzolato', label: 'Fanzolato' },
                { key: 'promociones', label: 'Promociones' },
                { key: 'historial', label: 'Historial' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setListaActiva(item.key as typeof listaActiva)}
                  className={`module-tab ${listaActiva === item.key ? 'module-tab-active' : ''}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {listaActiva === 'fiestas' && (
            <section className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">Fiestas</p>
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Lista de precios de productos para fiestas</h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                    Resultados {totalVariedadFiltradas}/{filtradosVariedad.length}
                  </span>
                  <div className="min-w-[190px]">
                    <label className="sr-only" htmlFor="filtro-categoria-variedad">
                      Filtro categoría
                    </label>
                    <select
                      id="filtro-categoria-variedad"
                      className="input-field"
                      value={filtroCategoriaVariedad}
                      onChange={(e) => setFiltroCategoriaVariedad(e.target.value)}
                    >
                      <option value="Todas">Todas las categorías</option>
                      {categoriasVariedad.map((categoria) => (
                        <option key={categoria} value={categoria}>
                          {categoria}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {loadingVariedad ? (
                <div className="rounded-xl border border-primary/20 p-4 dark:border-dark-border">
                  <SkeletonLoader type="table" />
                </div>
              ) : filtradosVariedad.length === 0 ? (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <p className="p-4 text-sm text-slate-600 dark:text-dark-text-secondary">No hay precios configurados.</p>
                </div>
              ) : seccionesVariedadFiltradas.length === 0 ? (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <p className="p-4 text-sm text-slate-600 dark:text-dark-text-secondary">
                    No hay productos en la categoría seleccionada.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {seccionesVariedadFiltradas.map((seccion) => (
                    <div key={seccion.categoria} className="rounded-xl border border-primary/20 dark:border-dark-border">
                      <div className="border-b border-primary/10 bg-primary/5 px-4 py-2 dark:border-dark-border dark:bg-dark-hover">
                        <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                          Categoria
                        </p>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{seccion.categoria}</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead className="bg-primary/5 dark:bg-dark-hover">
                            <tr className="text-left text-slate-900 dark:text-white">
                              <th className="px-4 py-2 font-semibold">Variedad</th>
                              <th className="px-4 py-2 font-semibold">Precio actual</th>
                              <th className="px-4 py-2 font-semibold">Actualizado</th>
                              <th className="px-4 py-2 text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody>
                            {seccion.rows.map((row) => (
                              <tr key={row.variedad} className="border-t border-primary/10 dark:border-dark-border">
                                <td className="px-4 py-2 font-medium text-slate-900 dark:text-white">{row.variedad}</td>
                                <td className="px-4 py-2 text-slate-900 dark:text-white">{formatCurrency(row.precio)}</td>
                                <td className="px-4 py-2 text-slate-600 dark:text-dark-text-secondary">
                                  {formatDateTime(row.updated_at)}
                                </td>
                                <td className="px-4 py-2 text-right space-x-2">
                                  <button
                                    type="button"
                                    className="btn-outline-primary btn-sm inline-flex items-center gap-2"
                                    onClick={() =>
                                      abrirEdicion({
                                        tipo: 'variedad',
                                        id: row.variedad,
                                        label: row.variedad,
                                        precio: row.precio,
                                        categoria:
                                          (row.categoria as VariedadCategoria | null) ?? obtenerCategoriaDeVariedad(row.variedad),
                                        destino: (row.destino as 'pedidos' | null) ?? null,
                                      })
                                    }
                                  >
                                    <Pencil className="h-4 w-4" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-outline-danger btn-sm inline-flex items-center gap-2"
                                    onClick={() => {
                                      setDeleteDestinoCatalogo('reventa');
                                      setConfirmDelete({
                                        label: row.variedad,
                                        destinos: [],
                                        onConfirm: () => doEliminarVariedad(row),
                                      });
                                    }}
                                    disabled={saving}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Eliminar
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {listaActiva === 'catalogo' && (
            <section className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
                    Salón, reventa y empleados
                  </p>
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Lista de precios</h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                    Resultados {totalUnificadasFiltradas}/{filtradosUnificados.length}
                  </span>
                  <div className="min-w-[190px]">
                    <label className="sr-only" htmlFor="filtro-categoria-unificada">
                      Filtro categoría
                    </label>
                    <select
                      id="filtro-categoria-unificada"
                      className="input-field"
                      value={filtroCategoriaUnificada}
                      onChange={(e) => setFiltroCategoriaUnificada(e.target.value)}
                    >
                      <option value="Todas">Todas las categorías</option>
                      {categoriasUnificadas.map((categoria) => (
                        <option key={categoria} value={categoria}>
                          {categoria}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {loadingReventa || loadingSalon || loadingEmpleados ? (
                <div className="rounded-xl border border-primary/20 p-4 dark:border-dark-border">
                  <SkeletonLoader type="table" />
                </div>
              ) : filtradosUnificados.length === 0 ? (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <p className="p-4 text-sm text-slate-600 dark:text-dark-text-secondary">No hay productos configurados.</p>
                </div>
              ) : seccionesUnificadasFiltradas.length === 0 ? (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <p className="p-4 text-sm text-slate-600 dark:text-dark-text-secondary">
                    No hay productos en la categoría seleccionada.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {seccionesUnificadasFiltradas.map((seccion) => (
                    <div key={seccion.categoria} className="rounded-xl border border-primary/20 dark:border-dark-border">
                      <div className="border-b border-primary/10 bg-primary/5 px-4 py-2 dark:border-dark-border dark:bg-dark-hover">
                        <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                          Categoria
                        </p>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{seccion.categoria}</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                          <thead className="bg-primary/5 dark:bg-dark-hover">
                            <tr className="text-left text-slate-900 dark:text-white">
                              <th className="px-4 py-2 font-semibold">Producto</th>
                              <th className="px-4 py-2 font-semibold">Precio Reventa</th>
                              <th className="px-4 py-2 font-semibold">Precio Salón</th>
                              <th className="px-4 py-2 font-semibold">Precio Empleados</th>
                              <th className="px-4 py-2 font-semibold">Unidades</th>
                              <th className="px-4 py-2 text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody>
                            {seccion.rows.map((row) => (
                              <tr key={row.nombre} className="border-t border-primary/10 dark:border-dark-border">
                                <td className="px-4 py-2 font-medium text-slate-900 dark:text-white">{row.nombre}</td>
                                <td className="px-4 py-2 text-slate-900 dark:text-white">
                                  {row.reventa ? formatCurrency(row.reventa.precio) : '-'}
                                </td>
                                <td className="px-4 py-2 text-slate-900 dark:text-white">
                                  {row.salon ? formatCurrency(row.salon.precio) : '-'}
                                </td>
                                <td className="px-4 py-2 text-slate-900 dark:text-white">
                                  {row.empleados ? formatCurrency(row.empleados.precio) : '-'}
                                </td>
                                <td className="px-4 py-2">
                                  {(() => {
                                    const unidades = obtenerUnidadesDisponibles(row);
                                    if (!unidades.length) {
                                      return (
                                        <span className="text-xs text-slate-500 dark:text-dark-text-secondary">-</span>
                                      );
                                    }
                                    return (
                                      <div className="flex flex-wrap gap-2">
                                        {unidades.map((unidad) => (
                                          <span
                                            key={unidad}
                                            className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-semibold uppercase text-slate-900 dark:border-dark-border dark:bg-dark-hover dark:text-dark-text"
                                          >
                                            {unidad === 'paq' ? 'Paquetes' : unidad}
                                          </span>
                                        ))}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td className="px-4 py-2 text-right space-x-2">
                                  <button
                                    type="button"
                                    className="btn-outline-primary btn-sm inline-flex items-center gap-2"
                                    onClick={() =>
                                      abrirEdicion({
                                        tipo: 'catalogo',
                                        label: row.nombre,
                                        nombre: row.nombre,
                                        categoria:
                                          (row.reventa?.categoria as VariedadCategoria | null) ??
                                          (row.salon?.categoria as VariedadCategoria | null) ??
                                          (row.empleados?.categoria as VariedadCategoria | null) ??
                                          null,
                                        reventaId: row.reventa?.id,
                                        salonId: row.salon?.id,
                                        empleadosId: row.empleados?.id,
                                        precioReventa: row.reventa?.precio ?? undefined,
                                        precioSalon: row.salon?.precio ?? undefined,
                                        precioEmpleados: row.empleados?.precio ?? undefined,
                                        permite_gr:
                                          row.reventa?.permite_gr ?? row.salon?.permite_gr ?? row.empleados?.permite_gr ?? null,
                                        permite_kg:
                                          row.reventa?.permite_kg ?? row.salon?.permite_kg ?? row.empleados?.permite_kg ?? null,
                                        permite_un:
                                          row.reventa?.permite_un ?? row.salon?.permite_un ?? row.empleados?.permite_un ?? null,
                                        permite_paq:
                                          row.reventa?.permite_paq ?? row.salon?.permite_paq ?? row.empleados?.permite_paq ?? null,
                                      })
                                    }
                                  >
                                    <Pencil className="h-4 w-4" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-outline-danger btn-sm inline-flex items-center gap-2"
                                    onClick={() => {
                                      const destinos: Array<'reventa' | 'salon' | 'empleados'> = [];
                                      if (row.reventa) destinos.push('reventa');
                                      if (row.salon) destinos.push('salon');
                                      if (row.empleados) destinos.push('empleados');
                                      const tieneReventa = destinos.includes('reventa');
                                      const tieneSalon = destinos.includes('salon');
                                      const tieneEmpleados = destinos.includes('empleados');
                                      const defaultDestino =
                                        tieneReventa && tieneSalon && tieneEmpleados
                                          ? 'todos'
                                          : tieneReventa && tieneSalon
                                            ? 'ambos'
                                            : destinos[0] || 'reventa';
                                      setDeleteDestinoCatalogo(defaultDestino);
                                      setConfirmDelete({
                                        label: row.nombre,
                                        destinos,
                                        onConfirm: async (destino) => {
                                          if (
                                            (destino === 'reventa' || destino === 'ambos' || destino === 'todos') &&
                                            row.reventa
                                          ) {
                                            await doEliminarProductoReventa(row.reventa as ReventaPrecio);
                                          }
                                          if (
                                            (destino === 'salon' || destino === 'ambos' || destino === 'todos') &&
                                            row.salon
                                          ) {
                                            await doEliminarProductoSalon(row.salon as SalonPrecio);
                                          }
                                          if (
                                            (destino === 'empleados' || destino === 'todos') &&
                                            row.empleados
                                          ) {
                                            await doEliminarProductoEmpleados(row.empleados as EmpleadoPrecio);
                                          }
                                        },
                                      });
                                    }}
                                    disabled={saving}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Eliminar
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {listaActiva === 'fanzolato' && <TabFanzolato />}

          {listaActiva === 'promociones' && (
            <section className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">Promociones</p>
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Promos por destino</h2>
                </div>
                <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                  Resultados {promocionesFiltradas.length}/{promociones.length}
                </span>
              </div>

              <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
                <div className="mb-3">
                  <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
                    Crear promoción
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Producto, cantidad y precio</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-5">
                  <div className="space-y-1 md:col-span-2">
                    <label className="label-field">Producto</label>
                    <ProductCombobox
                      className="input-field"
                      value={promoProducto}
                      options={(opcionesProductoPromo[promoDestino] ?? []).map((opcion) => ({
                        id: opcion,
                        nombre: opcion,
                      }))}
                      onChange={(nextId) => setPromoProducto(nextId)}
                      allowCustomValue
                      placeholder="Escribe o selecciona una promoción"
                    />
                    <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                      Puedes escribir un nombre nuevo aunque no esté en la lista.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label className="label-field">Cantidad</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]*[.,]?[0-9]*"
                      className="input-field"
                      value={promoCantidad}
                      onChange={(e) => setPromoCantidad(stripNonDigitsAllowDecimal(e.target.value))}
                      placeholder="1"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="label-field">Unidad</label>
                    <select
                      className="input-field"
                      value={promoUnidad}
                      onChange={(e) => setPromoUnidad(e.target.value as typeof promoUnidad)}
                    >
                      <option value="un">Unidades</option>
                      <option value="paq">Paquetes</option>
                      <option value="kg">Kg</option>
                      <option value="gr">Gr</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="label-field">Precio promo ($)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="input-field"
                      value={formatNumberInput(promoPrecio)}
                      onChange={(e) => setPromoPrecio(stripNonDigits(e.target.value))}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="label-field">Destino</label>
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-semibold text-slate-900 dark:border-dark-accent dark:text-dark-text">
                        Reventa
                      </span>
                      <span className="text-xs text-slate-500 dark:text-dark-text-secondary self-center">
                        Todas las promociones se crean para reventa.
                      </span>
                    </div>
                  </div>
                  <div className="md:col-span-4 flex justify-end">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void crearPromocion()}
                      disabled={savingPromocion}
                    >
                      {savingPromocion ? 'Guardando...' : 'Crear promoción'}
                    </button>
                  </div>
                </div>
              </div>

              {loadingPromociones ? (
                <div className="rounded-xl border border-primary/20 p-4 dark:border-dark-border">
                  <SkeletonLoader type="table" />
                </div>
              ) : promocionesFiltradas.length === 0 ? (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <p className="p-4 text-sm text-slate-600 dark:text-dark-text-secondary">No hay promociones configuradas.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-slate-900 dark:text-white">
                        <th className="px-4 py-2 font-semibold">Producto</th>
                        <th className="px-4 py-2 font-semibold">Cantidad</th>
                        <th className="px-4 py-2 font-semibold">Unidad</th>
                        <th className="px-4 py-2 font-semibold">Precio promo</th>
                        <th className="px-4 py-2 font-semibold">Destino</th>
                        <th className="px-4 py-2 font-semibold">Actualizado</th>
                        <th className="px-4 py-2 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {promocionesFiltradas.map((promo) => (
                        <tr key={promo.id} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2 font-medium text-slate-900 dark:text-white">{promo.producto}</td>
                          <td className="px-4 py-2 text-slate-900 dark:text-white">{promo.cantidad}</td>
                          <td className="px-4 py-2 text-slate-900 dark:text-white">
                            {promo.unidad === 'paq' ? 'Paquetes' : promo.unidad ?? 'un'}
                          </td>
                          <td className="px-4 py-2 text-slate-900 dark:text-white">{formatCurrency(promo.precio)}</td>
                          <td className="px-4 py-2 text-slate-900 dark:text-white">
                            {promo.destino === 'pedidos' ? 'Fiestas' : promo.destino === 'salon' ? 'Salón' : 'Reventa'}
                          </td>
                          <td className="px-4 py-2 text-slate-600 dark:text-dark-text-secondary">
                            {formatDateTime(promo.updated_at)}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <button
                              type="button"
                              className="btn-outline-primary btn-sm mr-2 inline-flex items-center gap-2"
                              onClick={() => abrirEdicionPromocion(promo)}
                              disabled={savingPromocion}
                            >
                              <Pencil className="h-4 w-4" />
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn-outline-danger btn-sm inline-flex items-center gap-2"
                              onClick={() => void eliminarPromocion(promo)}
                              disabled={savingPromocion}
                            >
                              <Trash2 className="h-4 w-4" />
                              Eliminar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="card space-y-3">
            <div className="flex items-center gap-2">
              <Clock3 className="h-5 w-5 text-primary dark:text-dark-accent" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Cambios recientes</h3>
            </div>
            {historialReciente.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-dark-text-secondary">Todavía no hay cambios registrados.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {historialReciente.map((item, idx) => (
                  <div
                    key={`${item.etiqueta}-${idx}`}
                    className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover"
                  >
                    <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                      {item.tipo}
                    </p>
                    <p className="text-base font-semibold text-slate-900 dark:text-white">{item.etiqueta}</p>
                    <p className="text-sm font-bold text-primary dark:text-dark-accent">{formatCurrency(item.precio)}</p>
                    <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                      {formatDateTime(item.fecha)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {editPromo && (
            <ModalPortal>
              <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
                <div className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                        Editar promoción
                      </p>
                      <h4 className="text-lg font-semibold text-slate-900 dark:text-white">Actualizar datos</h4>
                    </div>
                    <button
                      type="button"
                      className="btn-icon btn-icon-ghost"
                      onClick={cerrarEdicionPromocion}
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-5">
                    <div className="space-y-1 md:col-span-2">
                      <label className="label-field">Producto</label>
                      <ProductCombobox
                        className="input-field"
                        value={editPromoProducto}
                        options={(opcionesProductoPromo[editPromoDestino] ?? []).map((opcion) => ({
                          id: opcion,
                          nombre: opcion,
                        }))}
                        onChange={(nextId) => setEditPromoProducto(nextId)}
                        allowCustomValue
                        placeholder="Selecciona promoción"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Cantidad</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9]*[.,]?[0-9]*"
                        className="input-field"
                        value={editPromoCantidad}
                        onChange={(e) => setEditPromoCantidad(stripNonDigitsAllowDecimal(e.target.value))}
                        placeholder="1"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Unidad</label>
                      <select
                        className="input-field"
                        value={editPromoUnidad}
                        onChange={(e) => setEditPromoUnidad(e.target.value as typeof editPromoUnidad)}
                      >
                        <option value="un">Unidades</option>
                        <option value="paq">Paquetes</option>
                        <option value="kg">Kg</option>
                        <option value="gr">Gr</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Precio promo ($)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="input-field"
                        value={formatNumberInput(editPromoPrecio)}
                        onChange={(e) => setEditPromoPrecio(stripNonDigits(e.target.value))}
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Destino</label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { key: 'pedidos', label: 'Fiestas' },
                          { key: 'salon', label: 'Salón' },
                          { key: 'reventa', label: 'Reventa' },
                        ].map((destino) => {
                          const checked = editPromoDestino === destino.key;
                          return (
                            <label
                              key={destino.key}
                              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold transition ${checked
                                ? 'border-primary bg-primary/10 text-slate-900 dark:border-dark-accent dark:text-dark-text'
                                : 'border-primary/20 text-slate-600 dark:border-dark-border dark:text-dark-text-secondary'
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => setEditPromoDestino(destino.key as typeof editPromoDestino)}
                              />
                              {destino.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={cerrarEdicionPromocion}
                      disabled={savingPromocion}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void guardarEdicionPromocion()}
                      disabled={savingPromocion}
                    >
                      {savingPromocion ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {addModalOpen && (
            <ModalPortal>
              <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
                <div className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                        Agregar producto
                      </p>
                      <h4 className="text-lg font-semibold text-slate-900 dark:text-white">Carga guiada por destino</h4>
                    </div>
                    <button
                      type="button"
                      className="btn-icon btn-icon-ghost"
                      onClick={() => setAddModalOpen(false)}
                    >
                      X
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-1 md:col-span-2">
                      <label className="label-field">Destino</label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { key: 'pedidos', label: 'Fiestas', checked: destinoPedidos },
                          { key: 'salon', label: 'Salón', checked: destinoSalon },
                          { key: 'reventa', label: 'Reventa', checked: destinoReventa },
                          { key: 'empleados', label: 'Empleados', checked: destinoEmpleados },
                          { key: 'fanzolato', label: 'Fanzolato', checked: destinoFanzolato },
                        ].map((destino) => (
                          <label
                            key={destino.key}
                            className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold transition ${destino.checked
                              ? 'border-primary bg-primary/10 text-slate-900 dark:border-dark-accent dark:text-dark-text'
                              : 'border-primary/20 text-slate-600 dark:border-dark-border dark:text-dark-text-secondary'
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={destino.checked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                if (destino.key === 'pedidos') {
                                  setNuevoDestino((prev) => ({ ...prev, pedidos: checked }));
                                  if (checked) {
                                    setNuevaCategoriaVariedad(VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches');
                                  } else {
                                    setNuevoPrecioPedidos('');
                                  }
                                }
                                if (destino.key === 'salon') {
                                  setNuevoDestino((prev) => ({ ...prev, salon: checked }));
                                  if (checked && !nuevoPermiteGr && !nuevoPermiteKg && !nuevoPermiteUn && !nuevoPermitePaq) {
                                    setNuevoPermiteUn(true);
                                  }
                                  if (!checked) {
                                    setNuevoPrecioSalon('');
                                  }
                                }
                                if (destino.key === 'reventa') {
                                  setNuevoDestino((prev) => ({ ...prev, reventa: checked }));
                                  if (checked && !nuevoPermiteGr && !nuevoPermiteKg && !nuevoPermiteUn && !nuevoPermitePaq) {
                                    setNuevoPermiteUn(true);
                                  }
                                  if (!checked) {
                                    setNuevoPrecioReventa('');
                                  }
                                }
                                if (destino.key === 'empleados') {
                                  setNuevoDestino((prev) => ({ ...prev, empleados: checked }));
                                  if (checked && !nuevoPermiteGr && !nuevoPermiteKg && !nuevoPermiteUn && !nuevoPermitePaq) {
                                    setNuevoPermiteUn(true);
                                  }
                                  if (!checked) {
                                    setNuevoPrecioEmpleados('');
                                  }
                                }
                                if (destino.key === 'fanzolato') {
                                  setNuevoDestino((prev) => ({ ...prev, fanzolato: checked }));
                                  if (checked && !nuevoPermiteGr && !nuevoPermiteKg && !nuevoPermiteUn && !nuevoPermitePaq) {
                                    setNuevoPermiteUn(true);
                                  }
                                  if (!checked) {
                                    setNuevoPrecioFanzolato('');
                                  }
                                }
                              }}
                            />
                            {destino.label}
                          </label>
                        ))}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                        Puedes marcar m&aacute;s de un destino.
                      </p>
                    </div>
                    <div className="space-y-3">
                      {destinoPedidos && (
                        <div className="space-y-1">
                          <label className="label-field">Categoría fiestas</label>
                          <select
                            className="input-field"
                            value={nuevaCategoriaVariedad}
                            onChange={(e) => setNuevaCategoriaVariedad(e.target.value as VariedadCategoria)}
                          >
                            {VARIEDADES_CATEGORIZADAS.map((categoria) => (
                              <option key={categoria.label} value={categoria.label}>
                                {categoria.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {destinoCatalogo && (
                        <div className="space-y-2">
                          <label className="label-field">Categoría reventa/salón/empleados/Fanzolato</label>
                          <div className="flex flex-wrap gap-3 text-sm text-slate-900 dark:text-dark-text-secondary">
                            <label className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="categoria-catalogo"
                                checked={!usarCategoriaCatalogoNueva}
                                onChange={() => {
                                  setUsarCategoriaCatalogoNueva(false);
                                  setNuevaCategoriaCatalogoNueva('');
                                }}
                              />
                              Usar existente
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="categoria-catalogo"
                                checked={usarCategoriaCatalogoNueva}
                                onChange={() => {
                                  setUsarCategoriaCatalogoNueva(true);
                                  setNuevaCategoriaCatalogo('');
                                }}
                              />
                              Crear nueva
                            </label>
                          </div>
                          {!usarCategoriaCatalogoNueva ? (
                            <select
                              className="input-field"
                              value={nuevaCategoriaCatalogo}
                              onChange={(e) => setNuevaCategoriaCatalogo(e.target.value)}
                            >
                              <option value="">Selecciona una categoría</option>
                              {categoriasCatalogo.map((categoria) => (
                                <option key={categoria} value={categoria}>
                                  {categoria}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              className="input-field"
                              value={nuevaCategoriaCatalogoNueva}
                              onChange={(e) => setNuevaCategoriaCatalogoNueva(e.target.value)}
                              placeholder="Nueva categoría"
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Producto</label>
                      {destinoCatalogo && <div className="h-6" />}
                      <input
                        type="text"
                        value={nuevoNombre}
                        onChange={(e) => setNuevoNombre(e.target.value)}
                        className="input-field"
                        placeholder={
                          destinoCatalogo && destinoPedidos
                            ? 'Producto para varios destinos'
                            : destinoReventa && !destinoPedidos
                              ? 'Producto de reventa'
                              : destinoSalon && !destinoPedidos
                                ? 'Producto de salón'
                                : destinoEmpleados && !destinoPedidos
                                  ? 'Producto de empleados'
                                  : 'Selecciona o escribe una variedad'
                        }
                        list={destinoPedidos ? 'variedades-sugeridas' : undefined}
                      />
                      {destinoPedidos && (
                        <datalist id="variedades-sugeridas">
                          {variedadesSugeridas.map((opcion) => (
                            <option key={opcion.value} value={opcion.value}>
                              {opcion.label ?? opcion.value}
                            </option>
                          ))}
                        </datalist>
                      )}
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="label-field">Precios ($)</label>
                      <div className="grid gap-3 md:grid-cols-2">
                        {destinoPedidos && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                              Fiestas
                            </p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                $
                              </span>
                              <input
                                type="text"
                                min={1}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formatNumberInput(nuevoPrecioPedidos)}
                                onChange={(e) => setNuevoPrecioPedidos(stripNonDigits(e.target.value))}
                                className="input-field pl-8"
                                placeholder="0"
                              />
                            </div>
                          </div>
                        )}
                        {destinoReventa && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                              Reventa
                            </p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                $
                              </span>
                              <input
                                type="text"
                                min={1}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formatNumberInput(nuevoPrecioReventa)}
                                onChange={(e) => setNuevoPrecioReventa(stripNonDigits(e.target.value))}
                                className="input-field pl-8"
                                placeholder="0"
                              />
                            </div>
                          </div>
                        )}
                        {destinoSalon && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                              Salón
                            </p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                $
                              </span>
                              <input
                                type="text"
                                min={1}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formatNumberInput(nuevoPrecioSalon)}
                                onChange={(e) => setNuevoPrecioSalon(stripNonDigits(e.target.value))}
                                className="input-field pl-8"
                                placeholder="0"
                              />
                            </div>
                          </div>
                        )}
                        {destinoEmpleados && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                              Empleados
                            </p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                $
                              </span>
                              <input
                                type="text"
                                min={1}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formatNumberInput(nuevoPrecioEmpleados)}
                                onChange={(e) => setNuevoPrecioEmpleados(stripNonDigits(e.target.value))}
                                className="input-field pl-8"
                                placeholder="0"
                              />
                            </div>
                          </div>
                        )}
                        {destinoFanzolato && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                              Fanzolato
                            </p>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                $
                              </span>
                              <input
                                type="text"
                                min={1}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formatNumberInput(nuevoPrecioFanzolato)}
                                onChange={(e) => setNuevoPrecioFanzolato(stripNonDigits(e.target.value))}
                                className="input-field pl-8"
                                placeholder="0"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    {destinoCatalogo && (
                      <div className="space-y-1 md:col-span-2">
                        <label className="label-field">Unidades disponibles</label>
                        <div className="flex flex-wrap gap-3 text-sm text-slate-900 dark:text-dark-text-secondary">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={nuevoPermiteGr}
                              onChange={(e) => setNuevoPermiteGr(e.target.checked)}
                            />
                            Gramos
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={nuevoPermiteKg}
                              onChange={(e) => setNuevoPermiteKg(e.target.checked)}
                            />
                            Kilos
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={nuevoPermiteUn}
                              onChange={(e) => setNuevoPermiteUn(e.target.checked)}
                            />
                            Unidades
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={nuevoPermitePaq}
                              onChange={(e) => setNuevoPermitePaq(e.target.checked)}
                            />
                            Paquetes
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-5 flex justify-end gap-3">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setAddModalOpen(false)}
                      disabled={saving}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void crearProducto()}
                      disabled={saving}
                    >
                      {saving ? 'Guardando...' : 'Agregar'}
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {confirmDelete && (
            <ModalPortal>
              <div className="fixed inset-0 z-[10000] flex items-center justify-center px-4">
                <div
                  className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                  onClick={() => setConfirmDelete(null)}
                />
                <div className="relative w-full max-w-md rounded-lg border border-primary/10 bg-white p-5 text-slate-900 shadow-2xl dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-600 dark:text-dark-text-secondary">Confirmar</p>
                      <h3 className="text-lg font-semibold">¿Eliminar {confirmDelete.label}?</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="rounded-full p-1 text-slate-600 transition hover:bg-primary/10 hover:text-primary dark:text-dark-text/70 dark:hover:bg-dark-hover dark:hover:text-dark-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-dark-text-secondary">
                    Esta acción lo ocultará de futuros pedidos/reventas/empleados. Puedes volver a crearlo más adelante si lo necesitas.
                  </p>
                  {confirmDelete.destinos.length > 1 && (
                    <div className="mt-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
                        Aplicar en
                      </p>
                      <div className="flex flex-wrap gap-3 text-sm text-slate-900 dark:text-dark-text-secondary">
                        {confirmDelete.destinos.includes('reventa') && (
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-delete"
                              checked={deleteDestinoCatalogo === 'reventa'}
                              onChange={() => setDeleteDestinoCatalogo('reventa')}
                            />
                            Reventa
                          </label>
                        )}
                        {confirmDelete.destinos.includes('salon') && (
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-delete"
                              checked={deleteDestinoCatalogo === 'salon'}
                              onChange={() => setDeleteDestinoCatalogo('salon')}
                            />
                            Salón
                          </label>
                        )}
                        {confirmDelete.destinos.includes('empleados') && (
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-delete"
                              checked={deleteDestinoCatalogo === 'empleados'}
                              onChange={() => setDeleteDestinoCatalogo('empleados')}
                            />
                            Empleados
                          </label>
                        )}
                        {confirmDelete.destinos.includes('reventa') && confirmDelete.destinos.includes('salon') && (
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-delete"
                              checked={deleteDestinoCatalogo === 'ambos'}
                              onChange={() => setDeleteDestinoCatalogo('ambos')}
                            />
                            Ambos
                          </label>
                        )}
                        {confirmDelete.destinos.length === 3 && (
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-delete"
                              checked={deleteDestinoCatalogo === 'todos'}
                              onChange={() => setDeleteDestinoCatalogo('todos')}
                            />
                            Todos
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="btn-secondary btn-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmDelete.onConfirm(deleteDestinoCatalogo)}
                      className="btn-danger btn-sm"
                      disabled={saving}
                    >
                      <Trash2 className="h-4 w-4" />
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {confirmCategoria && (
            <ModalPortal>
              <div className="fixed inset-0 z-[10000] flex items-center justify-center px-4">
                <div
                  className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                  onClick={() => setConfirmCategoria(null)}
                />
                <div className="relative w-full max-w-md rounded-lg border border-primary/10 bg-white p-5 text-slate-900 shadow-2xl dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-600 dark:text-dark-text-secondary">
                        Actualizar categoría
                      </p>
                      <h3 className="text-lg font-semibold">¿Aplicar el nuevo precio a toda la categoría?</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmCategoria(null)}
                      className="rounded-full p-1 text-slate-600 transition hover:bg-primary/10 hover:text-primary dark:text-dark-text/70 dark:hover:bg-dark-hover dark:hover:text-dark-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mb-4 space-y-2 text-sm text-slate-700 dark:text-dark-text-secondary">
                    <p>
                      Estás editando <span className="font-semibold text-slate-900 dark:text-dark-text">{confirmCategoria.categoria}</span>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-dark-text-secondary">
                      <span className="rounded-full border border-primary/20 px-2 py-1 dark:border-dark-border">
                        {confirmCategoria.destino === 'fiestas'
                          ? 'Fiestas'
                          : confirmCategoria.destino === 'salon'
                            ? 'Salón'
                            : confirmCategoria.destino === 'empleados'
                              ? 'Empleados'
                              : 'Reventa'}
                      </span>
                    </div>
                    <p>Podés aplicar el precio solo a este producto o a toda la categoria.</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => confirmCategoria.onConfirm(false)}
                      className="btn-secondary btn-sm"
                    >
                      Solo este producto
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmCategoria.onConfirm(true)}
                      className="btn-primary btn-sm"
                    >
                      Actualizar toda la categoría
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

          {editTarget && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                      {editTarget.tipo === 'variedad' ? editarVariedadCategoria : 'Reventa / Salón / Empleados'}
                    </p>
                    <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {editTarget.tipo === 'variedad' ? editarVariedadNombre || editTarget.label : editTarget.label}
                    </h4>
                  </div>
                  <button
                    type="button"
                    className="btn-icon btn-icon-ghost"
                    onClick={() => !saving && cerrarEdicion()}
                  >
                    X
                  </button>
                </div>

                <div className="space-y-4">
                  {editTarget.tipo === 'variedad' && (
                    <>
                      <div>
                        <label className="label-field">Categoría</label>
                        <select
                          className="input-field"
                          value={editarVariedadCategoria}
                          onChange={(e) => setEditarVariedadCategoria(e.target.value as VariedadCategoria)}
                        >
                          {VARIEDADES_CATEGORIZADAS.map((categoria) => (
                            <option key={categoria.label} value={categoria.label}>
                              {categoria.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label-field">Variedad</label>
                        <input
                          type="text"
                          className="input-field"
                          value={editarVariedadNombre}
                          onChange={(e) => setEditarVariedadNombre(e.target.value)}
                          list="editar-variedades-sugeridas"
                        />
                        <datalist id="editar-variedades-sugeridas">
                          {variedadesSugeridasEdicion.map((opcion) => (
                            <option key={opcion.value} value={opcion.value}>
                              {opcion.label ?? opcion.value}
                            </option>
                          ))}
                        </datalist>
                      </div>
                    </>
                  )}
                  {editTarget.tipo === 'catalogo' && (
                    <>
                      <div>
                        <label className="label-field">Categoría</label>
                        <input
                          type="text"
                          className="input-field"
                          value={editarProductoCategoria}
                          onChange={(e) => setEditarProductoCategoria(e.target.value)}
                          placeholder="Nueva categoría"
                          list="categorias-catalogo-edicion"
                        />
                        <datalist id="categorias-catalogo-edicion">
                          {categoriasCatalogo.map((categoria) => (
                            <option key={categoria} value={categoria} />
                          ))}
                        </datalist>
                        <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-dark-text-secondary">
                          <input
                            type="checkbox"
                            checked={renombrarCategoria}
                            onChange={(e) => {
                              setRenombrarCategoria(e.target.checked);
                              if (!e.target.checked) setNuevoNombreCategoria('');
                            }}
                          />
                          Renombrar categoría en todos los productos
                        </label>
                        {renombrarCategoria && (
                          <input
                            type="text"
                            className="input-field mt-2"
                            value={nuevoNombreCategoria}
                            onChange={(e) => setNuevoNombreCategoria(e.target.value)}
                            placeholder="Nuevo nombre de categoría"
                          />
                        )}
                      </div>
                      <div>
                        <label className="label-field">Aplicar cambios en</label>
                        <div className="flex flex-wrap gap-3 text-sm text-slate-900 dark:text-dark-text-secondary">
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-catalogo-edicion"
                              checked={editarDestinoCatalogo === 'reventa'}
                              onChange={() => setEditarDestinoCatalogo('reventa')}
                            />
                            Reventa
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-catalogo-edicion"
                              checked={editarDestinoCatalogo === 'salon'}
                              onChange={() => setEditarDestinoCatalogo('salon')}
                            />
                            Salón
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-catalogo-edicion"
                              checked={editarDestinoCatalogo === 'empleados'}
                              onChange={() => setEditarDestinoCatalogo('empleados')}
                            />
                            Empleados
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-catalogo-edicion"
                              checked={editarDestinoCatalogo === 'ambos'}
                              onChange={() => setEditarDestinoCatalogo('ambos')}
                            />
                            Ambos
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="destino-catalogo-edicion"
                              checked={editarDestinoCatalogo === 'todos'}
                              onChange={() => setEditarDestinoCatalogo('todos')}
                            />
                            Todos
                          </label>
                        </div>
                      </div>
                      <div>
                        <label className="label-field">Nombre del producto</label>
                        <input
                          type="text"
                          className="input-field"
                          value={nuevoNombreEditar}
                          onChange={(e) => setNuevoNombreEditar(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="label-field">Unidades disponibles</label>
                        <div className="flex flex-wrap gap-3 text-sm text-slate-900 dark:text-dark-text-secondary">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={editarPermiteGr}
                              onChange={(e) => setEditarPermiteGr(e.target.checked)}
                            />
                            Gramos
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={editarPermiteKg}
                              onChange={(e) => setEditarPermiteKg(e.target.checked)}
                            />
                            Kilos
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={editarPermiteUn}
                              onChange={(e) => setEditarPermiteUn(e.target.checked)}
                            />
                            Unidades
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={editarPermitePaq}
                              onChange={(e) => setEditarPermitePaq(e.target.checked)}
                            />
                            Paquetes
                          </label>
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="label-field">
                      Nuevo precio ($)
                      {editTarget.tipo === 'catalogo'
                        ? editarDestinoCatalogo === 'ambos'
                          ? ' - Reventa y Salón'
                          : editarDestinoCatalogo === 'todos'
                            ? ' - Reventa, Salón y Empleados'
                            : editarDestinoCatalogo === 'salon'
                              ? ' - Salón'
                              : editarDestinoCatalogo === 'empleados'
                                ? ' - Empleados'
                                : ' - Reventa'
                        : ''}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                        $
                      </span>
                      <input
                        type="text"
                        min={1}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="input-field pl-8"
                        value={formatNumberInput(nuevoPrecio)}
                        onChange={(e) => setNuevoPrecio(stripNonDigits(e.target.value))}
                        autoFocus
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-dark-text-secondary">
                    <input
                      type="checkbox"
                      checked={aplicarPrecioCategoria}
                      onChange={(e) => setAplicarPrecioCategoria(e.target.checked)}
                    />
                    Actualizar precio para toda la categoria
                  </label>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => cerrarEdicion()}
                      disabled={saving}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void guardarPrecio()}
                      disabled={saving}
                    >
                      {saving ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {listaActiva === 'historial' && (
            <TabHistorial historial={historialUnificado} busqueda={search} />
          )}

        </div>
      </div>

      <ImportExportModal
        isOpen={showImportExport}
        onClose={() => setShowImportExport(false)}
        productosCatalogo={productosUnificados}
        productosFiestas={preciosVariedad}
        onImportarCatalogo={handleImportarCatalogo}
        onImportarFiestas={handleImportarFiestas}
        onShowToast={showToast}
      />

      <ToastContainer />
    </div>
  );
}
