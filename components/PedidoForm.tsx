'use client';

import { ComponentType, FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, Plus, Trash2, X } from 'lucide-react';
import DatePicker, { DatePickerProps, registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import {
  formatCurrency,
  formatNumberInput,
  parseNumberInput,
  stripNonDigits,
  toTitleCase,
} from '@/lib/format';
import { PRECIO_VARIEDAD, VariedadNombre, getCategoriaBase } from '@/lib/variedades';
import type { Cliente, MedioPago, Pedido, TipoPan, Database, Sandwich, EstadoPago, EstadoPedido } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { usePrecioVariedades } from '@/hooks/usePrecioVariedades';
import { useCodigoUnico } from '@/hooks/useCodigoUnico';
import { useVariedadesCatalogo } from '@/hooks/useVariedadesCatalogo';
import {
  RETIRO_TURNOS,
  formatHoraRetiroDisplay,
  normalizeHoraRetiro,
} from '@/lib/pedidos/turnos';
import { formatFechaCortaEs, getCapacidadPorFecha } from '@/lib/capacidad';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { buildPedidosPdfHtml } from '@/lib/pedidos/pdf';
import { isCodigoDuplicateError } from '@/lib/pedidos/form-utils';

registerLocale('es', es);

type ComboTipo = 'Surtidos' | 'Surtidos sin verduras';

type SingleDatePickerProps = Omit<
  DatePickerProps,
  'selectsRange' | 'selectsMultiple' | 'onChange'
> & {
  onChange?: (
    date: Date | null,
    event?: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>
  ) => void;
};

const SingleDatePicker = DatePicker as ComponentType<SingleDatePickerProps>;

interface PedidoFormProps {
  pedido?: Pedido | null;
  onSuccess: (esNuevo?: boolean) => void;
  onCancel: () => void;
  paymentOnly?: boolean; // Modo solo para registrar pago
}

interface SandwichInput {
  id: string;
  variedad: VariedadNombre | '';
  tipo_pan: TipoPan | '';
  cantidad: number;
  precio_unitario: number;
  esCombo?: boolean;
}

const TIPOS_PAN: TipoPan[] = ['Miga blanco', 'Miga negro'];
const TIPOS_BOCADITOS: TipoPan[] = ['Arolladito', 'Tarteleta', 'Surtido'];
const TIPO_PAN_SIN_PAN: TipoPan = 'Sin pan';
const VARIEDADES_CANTIDAD_LIBRE_NOMBRE = new Set<VariedadNombre>(['Surtidos', 'Surtidos sin verduras']);
const MAX_VARIEDADES = 12;
const MEDIOS_PAGO: MedioPago[] = ['Tarjeta de débito', 'Tarjeta de crédito', 'Transferencia', 'QR', 'Efectivo'];
const MIN_CANTIDAD = 8;
const MAX_CANTIDAD = 96;
const STEP_CANTIDAD = 8;
const OPCIONES_CANTIDAD = Array.from(
  { length: Math.floor((MAX_CANTIDAD - MIN_CANTIDAD) / STEP_CANTIDAD) + 1 },
  (_, index) => MIN_CANTIDAD + index * STEP_CANTIDAD
);

const FECHAS_RETIRO_ESPECIALES_2025 = ['2025-12-23', '2025-12-24', '2025-12-30', '2025-12-31'] as const;
const FECHA_RETIRO_LIBRE_DESDE = '2026-01-01';
const FECHA_RETIRO_MINIMA_ABSOLUTA = FECHAS_RETIRO_ESPECIALES_2025[0];
const FECHAS_RETIRO_ESPECIALES_SET = new Set<string>(FECHAS_RETIRO_ESPECIALES_2025);
const MENSAJE_FECHA_NO_DISPONIBLE = 'La fecha seleccionada no está disponible para retiros.';


const COMBO_OPTIONS: { value: ComboTipo; label: string }[] = [
  { value: 'Surtidos', label: 'Sándwiches surtidos' },
  { value: 'Surtidos sin verduras', label: 'Sándwiches sin verduras' },
];

const esFechaRetiroPermitida = (fecha?: string | null) => {
  if (!fecha) return false;
  return fecha >= FECHA_RETIRO_LIBRE_DESDE || FECHAS_RETIRO_ESPECIALES_SET.has(fecha);
};

const obtenerProximaFechaPermitida = (fechaReferencia?: string | null) => {
  if (!fechaReferencia) {
    return FECHA_RETIRO_MINIMA_ABSOLUTA;
  }
  if (fechaReferencia >= FECHA_RETIRO_LIBRE_DESDE) {
    return fechaReferencia;
  }
  for (const fecha of FECHAS_RETIRO_ESPECIALES_2025) {
    if (fecha >= fechaReferencia) {
      return fecha;
    }
  }
  return FECHA_RETIRO_LIBRE_DESDE;
};

const toDateFromInputValue = (value?: string | null) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if ([year, month, day].some((num) => Number.isNaN(num))) return null;
  return new Date(year, month - 1, day);
};

const formatDateToISO = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getLocalISODate = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const crearSandwichVacio = (resolverPrecio?: (variedad?: VariedadNombre | '') => number): SandwichInput => ({
  id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
  variedad: '',
  tipo_pan: '',
  cantidad: 0,
  precio_unitario: resolverPrecio ? resolverPrecio('') : PRECIO_VARIEDAD,
});

interface PedidoSuccessInfo {
  message: string;
  codigo?: string | null;
  cliente?: string | null;
  fecha?: string | null;
  turno?: string | null;
  total?: string;
}

const normalizarTelefono = (value: string) => value.replace(/\D/g, '');

const generarHorariosPermitidos = () => RETIRO_TURNOS;

const sumarDias = (fecha: string, dias: number) => {
  if (!fecha) return '';
  const partes = fecha.split('-').map(Number);
  if (partes.length !== 3 || partes.some((parte) => Number.isNaN(parte))) return '';
  const [anio, mes, dia] = partes;
  const base = new Date(Date.UTC(anio, mes - 1, dia));
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
};

const ConfirmationPortal = ({ children }: { children: ReactNode }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(children, document.body);
};

export default function PedidoForm({ pedido, onSuccess, onCancel, paymentOnly = false }: PedidoFormProps) {
  const { showToast, ToastContainer } = useToast();
  const { employeeId } = useAuth();
  const { getPrecio: getPrecioVariedadActual } = usePrecioVariedades();
  const { categoriasVariedad, categoriaPorVariedad } = useVariedadesCatalogo();
  const { ejecutarConCodigoUnico } = useCodigoUnico();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [selectedClienteId, setSelectedClienteId] = useState('');
  const [showNewClienteForm, setShowNewClienteForm] = useState(false);
  const [nuevoClienteNombre, setNuevoClienteNombre] = useState('');
  const [nuevoClienteTelefono, setNuevoClienteTelefono] = useState('');
  const [sandwiches, setSandwiches] = useState<SandwichInput[]>([crearSandwichVacio(getPrecioVariedadActual)]);
  const [lastAddedSandwichId, setLastAddedSandwichId] = useState<string | null>(null);
  const [fechaPagoSena, setFechaPagoSena] = useState(() => getLocalISODate());
  const [medioPagoSena, setMedioPagoSena] = useState<MedioPago>('Transferencia');
  const [montoSena, setMontoSena] = useState(0);
  const [senaManual, setSenaManual] = useState(false);
  const [fechaRetiro, setFechaRetiro] = useState('');
  const [horaRetiro, setHoraRetiro] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [saldoRestantePagado, setSaldoRestantePagado] = useState(false);
  const [medioPagoSaldo, setMedioPagoSaldo] = useState<MedioPago>('Transferencia');
  const [fechaPagoSaldo, setFechaPagoSaldo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [totalSandwichesExistentes, setTotalSandwichesExistentes] = useState(0);
  const [verificandoLimite, setVerificandoLimite] = useState(true);
  const [comboSeleccionado, setComboSeleccionado] = useState<ComboTipo | ''>('');
  const heartbeatTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [successInfo, setSuccessInfo] = useState<PedidoSuccessInfo | null>(null);
  const [pendingSuccessFlag, setPendingSuccessFlag] = useState<boolean | null>(null);
  const codigoPedidoDisplay = pedido
    ? formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`)
    : null;
  const successCodigoDisplay = successInfo?.codigo ? formatCodigoDisplay(successInfo.codigo) : null;
  const obtenerCategoriaVariedad = useCallback(
    (variedad?: VariedadNombre | '') => {
      if (!variedad) return 'Sandwiches';
      return categoriaPorVariedad[variedad] ?? getCategoriaBase(variedad);
    },
    [categoriaPorVariedad]
  );
  const requiereTipoPan = useCallback(
    (variedad?: VariedadNombre | '') => {
      const categoria = obtenerCategoriaVariedad(variedad);
      return categoria !== 'Picadas';
    },
    [obtenerCategoriaVariedad]
  );
  const esCantidadLibre = useCallback(
    (variedad?: VariedadNombre | '') => {
      const categoria = obtenerCategoriaVariedad(variedad);
      if (categoria === 'Picadas' || categoria === 'Bocaditos') return true;
      return variedad ? VARIEDADES_CANTIDAD_LIBRE_NOMBRE.has(variedad) : false;
    },
    [obtenerCategoriaVariedad]
  );
  const cuentaParaLimite = useCallback(
    (variedad?: VariedadNombre | '') => {
      const categoria = obtenerCategoriaVariedad(variedad);
      if (categoria === 'Picadas' || categoria === 'Bocaditos') return false;
      return true;
    },
    [obtenerCategoriaVariedad]
  );
  const obtenerOpcionesTipo = useCallback(
    (variedad?: VariedadNombre | '') => {
      const categoria = obtenerCategoriaVariedad(variedad);
      if (categoria === 'Bocaditos') return TIPOS_BOCADITOS;
      return TIPOS_PAN;
    },
    [obtenerCategoriaVariedad]
  );
  const obtenerLabelTipo = useCallback(
    (variedad?: VariedadNombre | '') => (obtenerCategoriaVariedad(variedad) === 'Bocaditos' ? 'Tipo' : 'Tipo de pan'),
    [obtenerCategoriaVariedad]
  );

  const cerrarModalExito = () => {
    setSuccessInfo(null);
    if (pendingSuccessFlag !== null) {
      onSuccess(pendingSuccessFlag);
      setPendingSuccessFlag(null);
    }
  };

  useLockBodyScroll(mostrarConfirmacion || !!successInfo);

  const limiteActual = useMemo(() => getCapacidadPorFecha(fechaRetiro), [fechaRetiro]);

  const limiteActivo = Boolean(limiteActual);

  const totalSandwichesNuevos = useMemo(() => {
    return sandwiches.reduce(
      (sum, s) => sum + (cuentaParaLimite(s.variedad) ? Number(s.cantidad ?? 0) : 0),
      0
    );
  }, [sandwiches, cuentaParaLimite]);

  const totalesPorCategoria = useMemo(() => {
    return sandwiches.reduce(
      (acc, item) => {
        const cantidad = Number(item.cantidad ?? 0);
        if (!item.variedad) return acc;

        if (item.variedad === 'Picada') {
          acc.picadas += cantidad;
          return acc;
        }

        if (item.variedad === 'Bocaditos') {
          acc.bocaditos += cantidad;
          return acc;
        }

        acc.sandwiches += cantidad;
        return acc;
      },
      { sandwiches: 0, picadas: 0, bocaditos: 0 }
    );
  }, [sandwiches]);

  const totalSandwichesSinCombos = useMemo(() => {
    return sandwiches
      .filter((sandwich) => !sandwich.esCombo && cuentaParaLimite(sandwich.variedad))
      .reduce((sum, s) => sum + Number(s.cantidad ?? 0), 0);
  }, [sandwiches]);

  const comboSugerido = useMemo(() => {
    if (totalSandwichesSinCombos === 48) {
      return { count: 2, target: 50 };
    }
    if (totalSandwichesSinCombos === 96) {
      return { count: 4, target: 100 };
    }
    return null;
  }, [totalSandwichesSinCombos]);

  useEffect(() => {
    if (!comboSugerido) {
      setComboSeleccionado('');
      setSandwiches((prev) => prev.filter((sandwich) => !sandwich.esCombo));
    }
  }, [comboSugerido]);

  useEffect(() => {
    if (comboSeleccionado && !sandwiches.some((sandwich) => sandwich.esCombo)) {
      setComboSeleccionado('');
    }
  }, [comboSeleccionado, sandwiches]);

  useEffect(() => {
    setSandwiches((prev) =>
      prev.map((sandwich) => ({
        ...sandwich,
        precio_unitario: getPrecioVariedadActual(sandwich.variedad),
      }))
    );
  }, [getPrecioVariedadActual]);

  const handleComboSelection = (variedad: ComboTipo) => {
    if (!comboSugerido) return;
    setComboSeleccionado(variedad);
    setSandwiches((prev) => {
      const base = prev.filter((sandwich) => !sandwich.esCombo);
      const comboEntry: SandwichInput = {
        id: `combo-${variedad}-${Date.now()}`,
        variedad,
        tipo_pan: TIPOS_PAN[0],
        cantidad: comboSugerido.count,
        precio_unitario: getPrecioVariedadActual(variedad),
        esCombo: true,
      };
      return [comboEntry, ...base];
    });
  };

  const limiteSuperado = useMemo(() => {
    if (!limiteActivo || !limiteActual) return false;
    return totalSandwichesExistentes + totalSandwichesNuevos > limiteActual;
  }, [limiteActivo, limiteActual, totalSandwichesExistentes, totalSandwichesNuevos]);

  const cupoInfo = useMemo(() => {
    if (!limiteActivo || !limiteActual) {
      return { total: 0, restante: 0, porcentaje: 0 };
    }
    const total = totalSandwichesExistentes + totalSandwichesNuevos;
    const restante = Math.max(0, limiteActual - total);
    const porcentaje = limiteActual === 0 ? 0 : (total / limiteActual) * 100;
    return { total, restante, porcentaje };
  }, [limiteActivo, limiteActual, totalSandwichesExistentes, totalSandwichesNuevos]);


  const horariosDisponibles = useMemo(() => generarHorariosPermitidos(), []);
  const fechaRetiroMinima = useMemo(() => {
    const fechaMinimaPorSena = sumarDias(fechaPagoSena, 0);
    const base =
      fechaMinimaPorSena && fechaMinimaPorSena > FECHA_RETIRO_MINIMA_ABSOLUTA
        ? fechaMinimaPorSena
        : FECHA_RETIRO_MINIMA_ABSOLUTA;
    return obtenerProximaFechaPermitida(base);
  }, [fechaPagoSena]);
  const fechaRetiroMinimaDate = useMemo(
    () => toDateFromInputValue(fechaRetiroMinima),
    [fechaRetiroMinima]
  );

  const precioTotal = useMemo(
    () =>
      // En modo paymentOnly, usar el total del pedido existente
      paymentOnly && pedido
        ? Number(pedido.precio_total ?? 0)
        : sandwiches.reduce(
          (total, item) => total + Number(item.precio_unitario ?? 0) * Number(item.cantidad ?? 0),
          0
        ),
    [sandwiches, paymentOnly, pedido]
  );

  const totalRedondeado = useMemo(() => Math.max(Math.round(precioTotal), 0), [precioTotal]);
  const puedeRegistrarSaldo = paymentOnly || montoSena > 0;
  const saldoCalculado = useMemo(
    () => Math.max(totalRedondeado - montoSena, 0),
    [totalRedondeado, montoSena]
  );
  const saldoCubiertoPorSena = saldoCalculado === 0;
  const clienteSeleccionado = useMemo(
    () => clientes.find((cliente) => cliente.id === selectedClienteId) ?? null,
    [clientes, selectedClienteId]
  );
  const clienteResumenNombre = showNewClienteForm
    ? toTitleCase(nuevoClienteNombre.trim() || 'Nuevo cliente')
    : clienteSeleccionado?.apellido_nombre ?? 'Sin cliente seleccionado';
  const clienteResumenTelefono = showNewClienteForm
    ? nuevoClienteTelefono.trim() || 'Sin teléfono'
    : clienteSeleccionado?.telefono?.trim() || 'Sin teléfono';
  const fechaRetiroFormateada = useMemo(() => {
    const date = toDateFromInputValue(fechaRetiro);
    if (!date) return 'Sin fecha';
    return date.toLocaleDateString('es-AR');
  }, [fechaRetiro]);
  const horaRetiroFormateada = useMemo(
    () => formatHoraRetiroDisplay(horaRetiro),
    [horaRetiro]
  );
  const fechaRetiroDate = useMemo(() => toDateFromInputValue(fechaRetiro), [fechaRetiro]);
  const esFechaDisponible = useCallback(
    (date: Date) => esFechaRetiroPermitida(formatDateToISO(date)),
    []
  );

  const handleFechaRetiroChange = useCallback(
    (date: Date | null) => {
      if (!date) {
        setFechaRetiro('');
        setHoraRetiro('');
        return;
      }

      const normalized = formatDateToISO(date);
      if (!esFechaRetiroPermitida(normalized)) {
        setFechaRetiro('');
        setHoraRetiro('');
        showToast(MENSAJE_FECHA_NO_DISPONIBLE, 'info');
        return;
      }

      setFechaRetiro(normalized);
      setHoraRetiro('');
    },
    [showToast]
  );
  const resumenSandwiches = useMemo(
    () =>
      sandwiches.map((sandwich, index) => {
        const descripcion = sandwich.variedad
          ? `${sandwich.variedad}${sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' ? ` · ${sandwich.tipo_pan}` : ''}`
          : 'Variedad sin definir';
        const subtotal =
          Number(sandwich.precio_unitario ?? 0) * Number(sandwich.cantidad ?? 0);
        return {
          id: index,
          descripcion,
          cantidad: sandwich.cantidad,
          subtotal: formatCurrency(subtotal),
        };
      }),
    [sandwiches]
  );
  const fechaPagoSaldoFormateada = useMemo(() => {
    if (!fechaPagoSaldo) return '';
    const date = new Date(`${fechaPagoSaldo}T00:00:00`);
    return Number.isNaN(date.getTime()) ? fechaPagoSaldo : date.toLocaleDateString('es-AR');
  }, [fechaPagoSaldo]);

  const fetchClientes = useCallback(async () => {
    const { data, error } = await supabase
      .from('clientes')
      .select('*')
      .order('apellido_nombre', { ascending: true });

    if (error) {
      console.error('Error fetching clientes:', error);
      showToast('No se pudieron cargar los clientes.', 'error');
      return;
    }

    setClientes(data ?? []);
  }, [showToast]);

  const cargarPedido = useCallback(async () => {
    if (!pedido) {
      setSandwiches([crearSandwichVacio(getPrecioVariedadActual)]);
      setSelectedClienteId('');
      setShowNewClienteForm(false);
      setMontoSena(0);
      setSenaManual(false);
      setObservaciones('');
      return;
    }

    setSelectedClienteId(pedido.cliente_id ?? '');
    setFechaPagoSena(pedido.fecha_pago_sena ?? getLocalISODate());
    setMedioPagoSena(pedido.medio_pago_sena ?? 'Transferencia');
    const senaExistente = Number.isFinite(Number(pedido.sena))
      ? Math.max(Math.round(Number(pedido.sena)), 0)
      : 0;
    setMontoSena(senaExistente);
    setSenaManual(true);
    setFechaRetiro(pedido.fecha_retiro ?? '');
    setHoraRetiro(normalizeHoraRetiro(pedido.hora_retiro) || '');
    setObservaciones(pedido.observaciones ?? '');
    setSaldoRestantePagado(Boolean(pedido.saldo_restante_pagado));
    setMedioPagoSaldo(pedido.medio_pago_saldo ?? 'Transferencia');
    setFechaPagoSaldo(pedido.fecha_pago_saldo ?? '');

    const registrosRelacionados = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : null;
    let registros: Sandwich[] | null = registrosRelacionados;

    if (!registros) {
      const { data: sandwichesDb } = await supabase
        .from('sandwiches')
        .select('*')
        .eq('pedido_id', pedido.id);
      registros = sandwichesDb as Sandwich[] | null;
    }

    if (registros && registros.length > 0) {
      const mapeados: SandwichInput[] = registros.map((sandwich) => {
        const variedad = sandwich.variedad && obtenerCategoriaVariedad(sandwich.variedad as VariedadNombre)
          ? (sandwich.variedad as VariedadNombre)
          : '';
        const cantidadDb = Number(sandwich.cantidad ?? 0);
        const cantidadNormalizada = Number.isFinite(cantidadDb) ? Math.round(cantidadDb) : 0;
        const opcionesTipo = obtenerOpcionesTipo(variedad);
        const tipoPanDb = (sandwich.tipo_pan as TipoPan | null) ?? '';
        const tipoPanNormalizado = requiereTipoPan(variedad)
          ? opcionesTipo.includes(tipoPanDb as TipoPan)
            ? tipoPanDb
            : opcionesTipo[0] ?? ''
          : '';

        const cantidad = esCantidadLibre(variedad)
          ? Math.max(1, cantidadNormalizada)
          : OPCIONES_CANTIDAD.includes(cantidadNormalizada)
            ? cantidadNormalizada
            : MIN_CANTIDAD;

        return {
          id:
            (typeof sandwich.id === 'string' && sandwich.id) ||
            (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
          variedad,
          tipo_pan: tipoPanNormalizado,
          cantidad,
          precio_unitario: getPrecioVariedadActual(variedad),
        };
      });
      setSandwiches(mapeados.length ? mapeados : [crearSandwichVacio(getPrecioVariedadActual)]);
    } else {
      setSandwiches([crearSandwichVacio(getPrecioVariedadActual)]);
    }
    setLastAddedSandwichId(null);
  }, [getPrecioVariedadActual, pedido]);

  useEffect(() => {
    void fetchClientes();
  }, [fetchClientes]);

  useEffect(() => {
    return () => {
      if (heartbeatTimeoutRef.current) {
        clearTimeout(heartbeatTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const abortController = new AbortController();
    let didTimeout = false;
    const timeoutId = setTimeout(() => {
      didTimeout = true;
      abortController.abort();
    }, 10000);
    const fetchTotalSandwiches = async () => {
      if (!limiteActivo || !fechaRetiro) {
        if (!isMounted) return;
        setTotalSandwichesExistentes(0);
        setVerificandoLimite(false);
        clearTimeout(timeoutId);
        return;
      }

      setVerificandoLimite(true);

      try {
        const { data: pedidos, error } = await supabase
          .from('pedidos')
          .select('id, fecha_retiro, sandwiches(cantidad, variedad)')
          .eq('fecha_retiro', fechaRetiro)
          .neq('estado_pedido', 'Cancelado')
          .abortSignal(abortController.signal);

        if (error) throw error;

        let total =
          (pedidos as any[])?.reduce((sum, pedidoRow) => {
            const subtotal =
              pedidoRow.sandwiches?.reduce((subSum: number, sandwich: any) => {
                if (!cuentaParaLimite(sandwich.variedad as VariedadNombre)) {
                  return subSum;
                }
                return subSum + Number(sandwich.cantidad ?? 0);
              }, 0) ?? 0;
            return sum + subtotal;
          }, 0) ?? 0;

        if (pedido && pedido.fecha_retiro === fechaRetiro) {
          const totalPedidoRegistrado =
            pedido.sandwiches?.reduce((sum, sandwich) => {
              if (!cuentaParaLimite((sandwich as any).variedad as VariedadNombre)) {
                return sum;
              }
              return sum + Number((sandwich as any).cantidad ?? 0);
            }, 0) ?? 0;
          total = Math.max(0, total - totalPedidoRegistrado);
        }

        if (!isMounted) return;
        setTotalSandwichesExistentes(total);
      } catch (err) {
        if (!isMounted) return;
        console.error('Error fetching total sandwiches:', err);
        const isAbortError = err instanceof DOMException && err.name === 'AbortError';
        if (didTimeout || isAbortError) return;
        // Silenciar fallas puntuales: dejar capacidad en 0 y continuar
        setTotalSandwichesExistentes(0);
      } finally {
        if (!isMounted) return;
        clearTimeout(timeoutId);
        setVerificandoLimite(false);
      }
    };

    void fetchTotalSandwiches();

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [limiteActivo, fechaRetiro, pedido, cuentaParaLimite]);

  useEffect(() => {
    void cargarPedido();
  }, [cargarPedido]);

  useEffect(() => {
    if (fechaRetiro && fechaPagoSena && fechaRetiro < fechaPagoSena) {
      setFechaRetiro('');
      setHoraRetiro('');
    }
  }, [fechaPagoSena, fechaRetiro]);

  // En modo paymentOnly, marcar automáticamente como pagado y fecha actual
  useEffect(() => {
    if (paymentOnly) {
      setSaldoRestantePagado(true);
      setFechaPagoSaldo(getLocalISODate());
    }
  }, [paymentOnly]);

  useEffect(() => {
    if (paymentOnly) return;
    if (montoSena <= 0) {
      setSaldoRestantePagado(false);
      setFechaPagoSaldo('');
      return;
    }
    if (saldoCubiertoPorSena && totalRedondeado > 0) {
      setSaldoRestantePagado(true);
      setFechaPagoSaldo(fechaPagoSena || getLocalISODate());
      setMedioPagoSaldo(medioPagoSena);
      return;
    }
    if (!pedido) {
      setSaldoRestantePagado(false);
      setFechaPagoSaldo('');
    }
  }, [saldoCubiertoPorSena, paymentOnly, fechaPagoSena, medioPagoSena, totalRedondeado, pedido]);

  useEffect(() => {
    setMontoSena((prev) => {
      const totalDisponible = Math.max(Math.round(precioTotal), 0);
      const valorPrevio = Number.isFinite(prev) ? Math.max(Math.round(prev), 0) : 0;

      if (!pedido && !senaManual) {
        const sugerida = Math.min(Math.round(totalDisponible * 0.5), totalDisponible);
        return sugerida === prev ? prev : sugerida;
      }

      const ajustada = Math.min(valorPrevio, totalDisponible);
      if (ajustada !== prev) return ajustada;
      if (valorPrevio !== prev) return valorPrevio;
      return prev;
    });
  }, [pedido, precioTotal, senaManual]);

  const agregarSandwich = () => {
    if (sandwiches.length >= MAX_VARIEDADES) {
      showToast(`Puedes cargar hasta ${MAX_VARIEDADES} variedades por pedido.`, 'info');
      return;
    }
    const nuevo = crearSandwichVacio(getPrecioVariedadActual);
    setSandwiches((prev) => [nuevo, ...prev]);
    setLastAddedSandwichId(nuevo.id);
    if (heartbeatTimeoutRef.current) {
      clearTimeout(heartbeatTimeoutRef.current);
    }
    heartbeatTimeoutRef.current = setTimeout(() => {
      setLastAddedSandwichId(null);
      heartbeatTimeoutRef.current = null;
    }, 900);
  };

  const eliminarSandwich = (index: number) => {
    setSandwiches((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const actualizarSandwich = <K extends keyof SandwichInput>(
    index: number,
    campo: K,
    valor: SandwichInput[K]
  ) => {
    setSandwiches((prev) =>
      prev.map((sandwich, i) => {
        if (i !== index) return sandwich;

        const variedadActualizada =
          campo === 'variedad' ? (valor as SandwichInput['variedad']) : sandwich.variedad;

        let cantidadActualizada =
          campo === 'cantidad' ? Number(valor) : Number(sandwich.cantidad ?? 0);

        let tipoPanActualizado: SandwichInput['tipo_pan'] =
          campo === 'tipo_pan' ? (valor as SandwichInput['tipo_pan']) : sandwich.tipo_pan;

        if (campo === 'variedad') {
          if (esCantidadLibre(variedadActualizada)) {
            cantidadActualizada = 1;
          } else if (
            esCantidadLibre(sandwich.variedad) &&
            !esCantidadLibre(variedadActualizada)
          ) {
            cantidadActualizada = MIN_CANTIDAD;
          }

          const opcionesTipo = obtenerOpcionesTipo(variedadActualizada);
          if (!requiereTipoPan(variedadActualizada)) {
            tipoPanActualizado = '';
          } else if (!opcionesTipo.includes(tipoPanActualizado as TipoPan)) {
            tipoPanActualizado = opcionesTipo[0] ?? '';
          }
        }

        if (esCantidadLibre(variedadActualizada)) {
          if (!Number.isFinite(cantidadActualizada) || cantidadActualizada < 0) {
            cantidadActualizada = 0;
          } else {
            cantidadActualizada = Math.round(cantidadActualizada);
          }
        } else if (!OPCIONES_CANTIDAD.includes(cantidadActualizada)) {
          cantidadActualizada = MIN_CANTIDAD;
        }

        const precio_unitario = getPrecioVariedadActual(variedadActualizada);

        return {
          ...sandwich,
          [campo]: campo === 'cantidad' ? cantidadActualizada : valor,
          variedad: variedadActualizada,
          tipo_pan: tipoPanActualizado,
          cantidad: cantidadActualizada,
          precio_unitario,
        };
      })
    );
  };

  const manejarCambioMontoSena = (valor: string) => {
    const numero = parseNumberInput(valor);
    const totalDisponible = Math.max(Math.round(precioTotal), 0);

    if (!Number.isFinite(numero)) {
      setMontoSena(0);
      setSenaManual(true);
      return;
    }

    const sanitizado = Math.max(Math.round(numero), 0);
    const ajustado = Math.min(sanitizado, totalDisponible);
    setMontoSena(ajustado);
    setSenaManual(true);
  };

  const validarSandwiches = () => {
    if (!sandwiches.length) {
      showToast('Agrega al menos una variedad.', 'error');
      return false;
    }

    if (sandwiches.length > MAX_VARIEDADES) {
      showToast(`M?ximo ${MAX_VARIEDADES} variedades por pedido.`, 'error');
      return false;
    }

    const incompletos = sandwiches.some((sandwich) => {
      if (!sandwich.variedad || !sandwich.cantidad) return true;
      if (requiereTipoPan(sandwich.variedad) && !sandwich.tipo_pan) return true;
      return false;
    });

    if (incompletos) {
      showToast('Completa variedad, tipo y cantidad en cada item.', 'error');
      return false;
    }

    const cantidadesInvalidas = sandwiches.some((sandwich) => {
      if (esCantidadLibre(sandwich.variedad)) {
        return Number(sandwich.cantidad ?? 0) <= 0;
      }
      return (
        sandwich.cantidad < MIN_CANTIDAD ||
        sandwich.cantidad > MAX_CANTIDAD ||
        sandwich.cantidad % STEP_CANTIDAD !== 0
      );
    });

    if (cantidadesInvalidas) {
      showToast(
        'Las cantidades deben ser mayores a 0 para surtidos/bocaditos/picadas y m?ltiplos de 8 (entre 8 y 96) para el resto.',
        'error'
      );
      return false;
    }

    const preciosInvalidos = sandwiches.some((sandwich) => sandwich.precio_unitario <= 0);
    if (preciosInvalidos) {
      showToast('Revisa los precios unitarios de cada variedad.', 'error');
      return false;
    }

    return true;
  };

  const normalizarSandwichParaPayload = (sandwich: SandwichInput) => {
    const requiereTipo = requiereTipoPan(sandwich.variedad);
    const cantidadLibre = esCantidadLibre(sandwich.variedad);
    const cantidadRaw = Number(sandwich.cantidad ?? 0);
    const cantidadNormalizada = Number.isFinite(cantidadRaw) ? Math.round(cantidadRaw) : 0;
    const cantidadBase = cantidadLibre
      ? Math.max(1, cantidadNormalizada || 0)
      : OPCIONES_CANTIDAD.includes(cantidadNormalizada)
        ? cantidadNormalizada
        : MIN_CANTIDAD;
    const cantidad = Math.max(1, cantidadBase);
    const precioUnitario = Math.max(1, Math.round(getPrecioVariedadActual(sandwich.variedad)));

    const tipo_pan = requiereTipo
      ? sandwich.tipo_pan
      : TIPO_PAN_SIN_PAN;

    return {
      pedido_id: '', // se completa al guardar
      variedad: sandwich.variedad,
      cantidad,
      precio_unitario: precioUnitario,
      tipo_pan,
    };
  };

  const imprimirComandaDesdeFormulario = (params: {
    pedidoId: string;
    codigo: string;
    clienteNombre: string;
    fechaRetiro: string;
    horaRetiro: string;
    observaciones: string | null;
    sandwiches: SandwichInput[];
  }) => {
    if (typeof window === 'undefined') return;

    const sandwichesNormalizados = params.sandwiches
      .map((sandwich) => normalizarSandwichParaPayload(sandwich))
      .filter((sandwich) => Boolean(sandwich.variedad));

    if (!sandwichesNormalizados.length) return;

    const pedidoParaImprimir = {
      id: params.pedidoId,
      codigo: params.codigo,
      cliente: { apellido_nombre: params.clienteNombre },
      fecha_retiro: params.fechaRetiro,
      hora_retiro: params.horaRetiro,
      observaciones: params.observaciones,
      sandwiches: sandwichesNormalizados.map((sandwich) => ({
        variedad: sandwich.variedad,
        cantidad: sandwich.cantidad,
        tipo_pan: sandwich.tipo_pan,
      })),
    } as Pedido;

    const htmlComanda = buildPedidosPdfHtml([pedidoParaImprimir]);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const iframeWindow = iframe.contentWindow;
    if (!iframeWindow) {
      document.body.removeChild(iframe);
      showToast('No se pudo abrir la impresión de la comanda.', 'error');
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(htmlComanda);
    iframeDoc.close();
    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };
    const doPrint = () => {
      if (printed) return;
      printed = true;
      iframeWindow.focus();
      iframeWindow.print();
      window.setTimeout(cleanup, 1000);
    };
    iframe.addEventListener('load', doPrint);
    window.setTimeout(doPrint, 0);
  };


  const validarFormulario = () => {
    const horaNormalizada = normalizeHoraRetiro(horaRetiro);
    if (!fechaRetiro || !horaNormalizada) {
      showToast('Completa la fecha y el turno de retiro.', 'error');
      return false;
    }

    if (fechaRetiro && fechaPagoSena && fechaRetiro < fechaPagoSena) {
      showToast('La fecha de retiro debe ser igual o posterior a la fecha de pago de la seña.', 'error');
      return false;
    }

    if (!validarSandwiches()) {
      return false;
    }

    const totalDisponible = Math.max(Math.round(precioTotal), 0);
    if (!Number.isFinite(montoSena) || montoSena < 0) {
      showToast('Ingresá un monto de seña válido.', 'error');
      return false;
    }

    if (!paymentOnly && montoSena <= 0) {
      showToast('No podés guardar un pedido sin seña.', 'error');
      return false;
    }

    if (montoSena > totalDisponible) {
      showToast('La seña no puede superar el total del pedido.', 'error');
      return false;
    }

    if (!selectedClienteId && !showNewClienteForm) {
      showToast('Seleccioná un cliente existente o creá uno nuevo.', 'error');
      return false;
    }

    if (showNewClienteForm) {
      if (!nuevoClienteNombre.trim() || !nuevoClienteTelefono.trim()) {
        showToast('Completa nombre y teléfono del cliente nuevo.', 'error');
        return false;
      }
    }

    return true;
  };

  const guardarPedido = async () => {
    if (guardando) return;

    // Validar límite de sandwiches en fechas con cupo
    if (limiteActivo && limiteSuperado && fechaRetiro && limiteActual) {
      showToast(
        `No hay capacidad para el ${formatFechaCortaEs(fechaRetiro)}. Límite diario: ${limiteActual.toLocaleString('es-AR')} sándwiches.`,
        'error'
      );
      setMostrarConfirmacion(false);
      return;
    }

    if (!validarFormulario()) {
      setMostrarConfirmacion(false);
      return;
    }

    // Validar que tenemos un employeeId para pedidos nuevos
    if (!pedido && !employeeId) {
      showToast('No se pudo identificar al empleado. Por favor, volvé a iniciar sesión.', 'error');
      setMostrarConfirmacion(false);
      return;
    }

    if (sandwiches.length === 0) {
      showToast('Agregá al menos una variedad antes de confirmar.', 'error');
      setMostrarConfirmacion(false);
      return;
    }

    // Validación adicional de unidades antes de guardar
    const sandwichesInvalidos = sandwiches.filter((s) => {
      if (!s.variedad) return true;
      if (requiereTipoPan(s.variedad) && !s.tipo_pan) return true;
      if (!s.cantidad || s.cantidad < 1) return true;
      return false;
    });

    if (sandwichesInvalidos.length > 0) {
      console.error('Unidades invalidas detectadas:', sandwichesInvalidos);
      showToast('Error: Hay unidades con datos incompletos. Verifica que todas tengan variedad, tipo (si corresponde) y cantidad v?lida.', 'error');
      setMostrarConfirmacion(false);
      return;
    }

    setGuardando(true);
    setMostrarConfirmacion(false);

    const horaRetiroNormalizada = normalizeHoraRetiro(horaRetiro);
    const debeImprimir = !paymentOnly && !pedido;

    try {
      let clienteId = selectedClienteId;

      if (showNewClienteForm) {
        const telefonoNormalizado = normalizarTelefono(nuevoClienteTelefono);

        // Verificar si ya existe un cliente con el mismo teléfono
        const { data: clienteExistente, error: checkError } = await (supabase as any)
          .from('clientes')
          .select('id, apellido_nombre, telefono')
          .eq('telefono', telefonoNormalizado)
          .maybeSingle();

        if (checkError) {
          console.error('Error verificando teléfono duplicado:', checkError);
          throw checkError;
        }

        if (clienteExistente) {
          showToast(
            `Ya existe un cliente con el teléfono ${nuevoClienteTelefono}: ${clienteExistente.apellido_nombre}`,
            'error'
          );
          return;
        }

        const nuevoClientePayload: Database['public']['Tables']['clientes']['Insert'] = {
          apellido_nombre: toTitleCase(nuevoClienteNombre.trim()),
          telefono: telefonoNormalizado,
        };
        const { data: nuevoCliente, error: clienteError } = await (supabase as any)
          .from('clientes')
          .insert([nuevoClientePayload])
          .select()
          .single();

        if (clienteError || !nuevoCliente) {
          throw clienteError ?? new Error('No se pudo crear el cliente.');
        }

        clienteId = nuevoCliente.id;
        setSelectedClienteId(clienteId);
      }

      if (!clienteId) {
        showToast('Seleccioná un cliente válido.', 'error');
        return;
      }

      const total = Math.round(precioTotal);
      if (total <= 0) {
        showToast('El total del pedido debe ser mayor a cero.', 'error');
        return;
      }

      const montoSenaNormalizado = Number.isFinite(montoSena) ? Math.round(montoSena) : 0;
      const sena = Math.min(Math.max(montoSenaNormalizado, 0), total);
      if (!paymentOnly && sena <= 0) {
        showToast('No podés guardar un pedido sin seña.', 'error');
        return;
      }

      // En modo solo pago forzar marcado de saldo y completar valores faltantes
      const saldoRestantePagadoFinal = paymentOnly || saldoCubiertoPorSena ? true : saldoRestantePagado;
      const fechaPagoSaldoFinal = paymentOnly
        ? fechaPagoSaldo || getLocalISODate()
        : saldoCubiertoPorSena
          ? fechaPagoSena || getLocalISODate()
          : fechaPagoSaldo;
      const medioPagoSaldoFinal = paymentOnly
        ? medioPagoSaldo || medioPagoSena || 'Transferencia'
        : saldoCubiertoPorSena
          ? medioPagoSena
          : medioPagoSaldo;

      // Determinar estado_pago y estado_pedido
      let estadoPago: EstadoPago = saldoRestantePagadoFinal ? 'Pagado totalmente' : 'Señado';
      let estadoPedido: EstadoPedido = pedido?.estado_pedido ?? 'Pendiente de cocina';


      // Si es nuevo pedido, siempre empieza en 'Pendiente de cocina'
      if (!pedido) {
        estadoPedido = 'Pendiente de cocina';
      }

      let pedidoId = pedido?.id ?? '';
      let codigoActual = pedido?.codigo ?? '';
      let previousSandwiches: Sandwich[] = [];

      if (pedido) {
        const { data: existingSandwiches } = await (supabase as any)
          .from('sandwiches')
          .select('*')
          .eq('pedido_id', pedido.id);

        if (Array.isArray(existingSandwiches)) {
          previousSandwiches = existingSandwiches as Sandwich[];
        }
      }

      const revertPedidoSinDetalle = async () => {
        if (!pedidoId) return;

        if (!pedido) {
          await (supabase as any).from('pedidos').delete().eq('id', pedidoId);
        } else if (previousSandwiches.length > 0) {
          await (supabase as any)
            .from('sandwiches')
            .insert(
              previousSandwiches.map((item) => ({
                pedido_id: pedidoId,
                variedad: item.variedad,
                cantidad: item.cantidad,
                precio_unitario: item.precio_unitario,
                tipo_pan: item.tipo_pan,
              }))
            );
        }
      };

      if (pedido) {
        // Para pedidos existentes, mantener el codigo actual y solo generar uno nuevo si falta
        const updatePedidoConCodigo = async (codigoParaUsar: string) => {
          const { error: updateError } = await (supabase as any)
            .from('pedidos')
            .update({
              cliente_id: clienteId,
              codigo: codigoParaUsar,
              precio_total: total,
              sena,
              fecha_pago_sena: fechaPagoSena,
              medio_pago_sena: medioPagoSena,
              fecha_retiro: fechaRetiro,
              hora_retiro: horaRetiroNormalizada,
              saldo_restante_pagado: saldoRestantePagadoFinal,
              medio_pago_saldo: saldoRestantePagadoFinal ? medioPagoSaldoFinal : null,
              fecha_pago_saldo: saldoRestantePagadoFinal ? fechaPagoSaldoFinal || null : null,
              estado_pago: estadoPago,
              estado_pedido: estadoPedido,
              observaciones: observaciones.trim() || null,
            })
            .eq('id', pedido.id);

          if (updateError) throw updateError;
          return codigoParaUsar;
        };

        const codigoExistente = pedido.codigo?.trim();
        const codigoAsignado =
          codigoExistente && codigoExistente.length > 0
            ? await updatePedidoConCodigo(codigoExistente)
            : await ejecutarConCodigoUnico(fechaRetiro, updatePedidoConCodigo);

        codigoActual = codigoAsignado;
        const { error: deleteError } = await (supabase as any)
          .from('sandwiches')
          .delete()
          .eq('pedido_id', pedido.id);

        if (deleteError) throw deleteError;
        pedidoId = pedido.id;
      } else {
        const nuevoPedido = await ejecutarConCodigoUnico(
          fechaRetiro,
          async (codigoGenerado) => {
            const { data: inserted, error: insertError } = await (supabase as any)
              .from('pedidos')
              .insert({
                cliente_id: clienteId,
                codigo: codigoGenerado,
                precio_total: total,
                sena,
                fecha_pago_sena: fechaPagoSena,
                medio_pago_sena: medioPagoSena,
                fecha_retiro: fechaRetiro,
                hora_retiro: horaRetiroNormalizada,
                saldo_restante_pagado: saldoRestantePagadoFinal,
                medio_pago_saldo: saldoRestantePagadoFinal ? medioPagoSaldoFinal : null,
                fecha_pago_saldo: saldoRestantePagadoFinal ? fechaPagoSaldoFinal || null : null,
                estado_pago: estadoPago,
                estado_pedido: estadoPedido,
                empleado_toma_pedido_id: employeeId,
                observaciones: observaciones.trim() || null,
              })
              .select()
              .single();

            if (insertError || !inserted) {
              throw insertError ?? new Error('No se pudo crear el pedido.');
            }

            return inserted as Pedido;
          }
        );

        if (!nuevoPedido) {
          throw new Error('No se pudo crear el pedido.');
        }

        pedidoId = nuevoPedido.id;
        codigoActual = nuevoPedido.codigo;
      }

      const payloadSandwiches = sandwiches.map((sandwich) => {
        const normalizado = normalizarSandwichParaPayload(sandwich);

        const cantidadFinal = Math.max(1, Number(normalizado.cantidad || 0));
        const tipoPanFinal = requiereTipoPan(sandwich.variedad)
          ? normalizado.tipo_pan
          : TIPO_PAN_SIN_PAN;

        if (!normalizado.variedad || !tipoPanFinal || cantidadFinal < 1 || normalizado.precio_unitario < 1) {
          console.error('Unidad inv?lida:', { sandwich, normalizado, cantidadFinal, tipoPanFinal });
          throw new Error('Hay unidades con datos incompletos. Verific? variedad, tipo y cantidad.');
        }

        return {
          ...normalizado,
          cantidad: cantidadFinal,
          tipo_pan: tipoPanFinal,
          pedido_id: pedidoId,
        };
      });

      console.log('Insertando sandwiches:', payloadSandwiches);

      if (payloadSandwiches.length === 0) {
        await revertPedidoSinDetalle();
        showToast('Agregá al menos una variedad válida antes de guardar.', 'error');
        return;
      }

      const { error: insertSandwichesError } = await (supabase as any)
        .from('sandwiches')
        .insert(payloadSandwiches);

      if (insertSandwichesError) {
        console.error('Error insertando sandwiches:', insertSandwichesError);
        await revertPedidoSinDetalle();
        throw insertSandwichesError;
      }

      const mensajeExito = pedido
        ? '✅ Pedido actualizado correctamente'
        : paymentOnly
          ? '💰 Pago registrado correctamente'
          : '🎉 ¡Pedido tomado con éxito!';

      setPendingSuccessFlag(!pedido);
      setSuccessInfo({
        message: mensajeExito,
        codigo: codigoActual || pedido?.codigo || null,
        cliente: clienteResumenNombre,
        fecha: fechaRetiroFormateada !== 'Sin fecha' ? fechaRetiroFormateada : null,
        turno: horaRetiroFormateada || null,
        total: formatCurrency(totalRedondeado),
      });

      if (debeImprimir && pedidoId && codigoActual) {
        imprimirComandaDesdeFormulario({
          pedidoId,
          codigo: codigoActual,
          clienteNombre: clienteResumenNombre,
          fechaRetiro,
          horaRetiro: horaRetiroNormalizada,
          observaciones: observaciones.trim() || null,
          sandwiches,
        });
      }

      if (!pedido) {
        setSandwiches([crearSandwichVacio(getPrecioVariedadActual)]);
        setSelectedClienteId('');
        setShowNewClienteForm(false);
        setNuevoClienteNombre('');
        setNuevoClienteTelefono('');
        setSaldoRestantePagado(false);
        setFechaPagoSaldo('');
      }
    } catch (error: any) {
      console.error('Error guardando pedido:', error);
      const errorMessage = error?.message || 'Error desconocido';
      const errorDetails = error?.details || '';
      const errorHint = error?.hint || '';

      // Mensajes de error más específicos
      let mensaje = 'No se pudo guardar el pedido. Intenta nuevamente.';

      if (isCodigoDuplicateError(error)) {
        mensaje = 'No se pudo asignar un numero de pedido unico. Intenta guardarlo nuevamente.';
      } else if (errorMessage.includes('empleado_toma_pedido_id')) {
        mensaje = 'Error: No se pudo identificar al empleado. Volvé a iniciar sesión.';
      } else if (errorMessage.includes('fecha_retiro')) {
        mensaje = 'Error: La fecha de retiro debe ser igual o posterior a la fecha de pago de la seña.';
      } else if (errorMessage.includes('sandwiches_cantidad_check')) {
        mensaje = 'Error: La cantidad de unidades debe ser al menos 1. Verifica las cantidades ingresadas.';
      } else if (errorMessage.includes('foreign key')) {
        mensaje = 'Error: Hay un problema con los datos relacionados. Contactá a soporte.';
      } else if (errorDetails || errorHint) {
        mensaje = `Error: ${errorMessage}${errorDetails ? ` - ${errorDetails}` : ''}${errorHint ? ` (${errorHint})` : ''}`;
      } else if (errorMessage && errorMessage !== 'Error desconocido') {
        mensaje = `Error: ${errorMessage}`;
      }

      showToast(mensaje, 'error');
      setPendingSuccessFlag(null);
    } finally {
      setGuardando(false);
    }
  };

  const manejarSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (guardando) return;

    if (!validarFormulario()) {
      return;
    }

    setMostrarConfirmacion(true);
  };

  const cancelarConfirmacion = () => {
    if (guardando) return;
    setMostrarConfirmacion(false);
  };

  const confirmarPedido = async () => {
    await guardarPedido();
  };

  return (
    <form onSubmit={manejarSubmit} className="space-y-8">
      {!paymentOnly && (
        <div className="card space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Cliente</h2>
            <button
              type="button"
              onClick={() => {
                setShowNewClienteForm((prev) => !prev);
                setSelectedClienteId('');
              }}
              className="btn-secondary"
            >
              {showNewClienteForm ? 'Seleccionar existente' : 'Nuevo cliente'}
            </button>
          </div>

          {showNewClienteForm ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="label-field">Nombre y Apellido</label>
                <input
                  type="text"
                  value={nuevoClienteNombre}
                  onChange={(event) => setNuevoClienteNombre(event.target.value)}
                  className="input-field"
                  placeholder="Ej. María Pérez"
                  required
                />
              </div>
              <div>
                <label className="label-field">Teléfono</label>
                <input
                  type="tel"
                  value={nuevoClienteTelefono}
                  onChange={(event) => setNuevoClienteTelefono(event.target.value)}
                  className="input-field"
                  placeholder="Ej. 3815123456"
                  required
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="label-field">Seleccionar cliente existente</label>
              <select
                value={selectedClienteId}
                onChange={(event) => setSelectedClienteId(event.target.value)}
                className="input-field"
                required
              >
                <option value="">Elegí un cliente</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.apellido_nombre} {cliente.telefono ? `- ${cliente.telefono}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {!paymentOnly && (
        <div className="card space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Armado de pedido</h2>
            <button
              type="button"
              onClick={agregarSandwich}
              className="btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              disabled={sandwiches.length >= MAX_VARIEDADES}
            >
              <Plus className="w-4 h-4" />
              Agregar variedad
            </button>
          </div>
          <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
            Hasta {MAX_VARIEDADES} variedades por pedido.
          </p>

          <div className="space-y-4">
            {sandwiches.map((sandwich, index) => {
              const subtotal =
                Number(sandwich.precio_unitario ?? 0) * Number(sandwich.cantidad ?? 0);
              const isRecentlyAdded = lastAddedSandwichId === sandwich.id;
              const cantidadLibre = esCantidadLibre(sandwich.variedad);
              const mostrarTipoPan = requiereTipoPan(sandwich.variedad);
              const opcionesTipo = obtenerOpcionesTipo(sandwich.variedad);
              const tipoLabel = obtenerLabelTipo(sandwich.variedad);
              const precioUnitarioMostrar = getPrecioVariedadActual(sandwich.variedad);

              return (
                <div
                  key={sandwich.id ?? `sandwich-${index}`}
                  className={`rounded-xl border border-primary/30 bg-primary-light/20 p-4 dark:border-dark-border dark:bg-dark-hover transition-transform duration-300 ${isRecentlyAdded ? 'animate-pedido-heartbeat' : ''
                    }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <label className="label-field">Variedad</label>
                      <select
                        value={sandwich.variedad}
                        onChange={(event) =>
                          actualizarSandwich(
                            index,
                            'variedad',
                            event.target.value as SandwichInput['variedad']
                          )
                        }
                        className="input-field"
                        required
                      >
                        <option value="">Selecciona variedad</option>
                        {categoriasVariedad.map((categoria) => (
                          <optgroup key={categoria.label} label={categoria.label}>
                            {categoria.opciones.map((opcion) => (
                              <option
                                key={opcion.value}
                                value={opcion.value}
                                style={
                                  opcion.veggie
                                    ? {
                                      backgroundImage: 'url(/veggie.svg)',
                                      backgroundRepeat: 'no-repeat',
                                      backgroundPosition: 'right 6px center',
                                      backgroundSize: '14px',
                                      paddingRight: '26px',
                                    }
                                    : undefined
                                }
                              >
                                {opcion.label ?? opcion.value}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    {mostrarTipoPan && (
                      <div>
                        <label className="label-field">{tipoLabel}</label>
                        <select
                          value={sandwich.tipo_pan}
                          onChange={(event) =>
                            actualizarSandwich(
                              index,
                              'tipo_pan',
                              event.target.value as SandwichInput['tipo_pan']
                            )
                          }
                          className="input-field"
                          required={mostrarTipoPan}
                        >
                          <option value="">{`Selecciona ${tipoLabel.toLowerCase()}`}</option>
                          {opcionesTipo.map((tipo) => (
                            <option key={tipo} value={tipo}>
                              {tipo}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="label-field">Cantidad</label>
                      {cantidadLibre ? (
                        <>
                          <input
                            type="text"
                            min="1"
                            max="200"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={sandwich.cantidad ? formatNumberInput(sandwich.cantidad) : ''}
                            onChange={(event) =>
                              actualizarSandwich(index, 'cantidad', parseNumberInput(event.target.value))
                            }
                            onFocus={(e) => {
                              if (parseNumberInput(e.target.value) === 0) {
                                actualizarSandwich(index, 'cantidad', 1);
                              }
                            }}
                            className="input-field"
                            required
                          />
                          <p className="text-xs text-slate-500 dark:text-dark-text-secondary mt-1">
                            Cantidad libre (minimo 1).
                          </p>
                        </>
                      ) : (
                        <>
                          <select
                            value={sandwich.cantidad || ''}
                            onChange={(event) =>
                              actualizarSandwich(index, 'cantidad', Number(event.target.value))
                            }
                            className="input-field"
                            required
                          >
                            <option value="">Seleccione cantidad</option>
                            {OPCIONES_CANTIDAD.map((cantidad) => (
                              <option key={cantidad} value={cantidad}>
                                {cantidad}
                              </option>
                            ))}
                          </select>
                          <p className="text-xs text-slate-500 dark:text-dark-text-secondary mt-1">
                            Múltiplos de 8 (entre 8 y 96).
                          </p>
                        </>
                      )}
                    </div>

                    {sandwich.variedad && (
                      <div>
                        <label className="label-field">Precio unitario</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={formatNumberInput(precioUnitarioMostrar)}
                          readOnly
                          disabled
                          className="input-field cursor-not-allowed bg-gray-100 text-gray-600 dark:bg-dark-card/60 dark:text-dark-text-secondary"
                          aria-readonly
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
                    <span className="text-sm font-semibold text-slate-900 dark:text-dark-text">
                      Subtotal: {formatCurrency(subtotal)}
                    </span>
                    {sandwiches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => eliminarSandwich(index)}
                        className="flex items-center gap-2 text-sm text-red-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {paymentOnly ? (
        /* Modo solo pago: Vista simplificada */
        <div className="card space-y-6">
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
            Completar pago del pedido
          </h2>

          {/* Resumen de pagos */}
          <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-slate-600 dark:text-dark-text-secondary">Total del pedido:</span>
                <span className="font-bold text-lg text-slate-900 dark:text-white">
                  {formatCurrency(totalRedondeado)}
                </span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-blue-200 dark:border-blue-800">
                <span className="text-slate-600 dark:text-dark-text-secondary">Seña pagada:</span>
                <span className="font-semibold text-green-600 dark:text-green-400">
                  - {formatCurrency(montoSena)}
                  {pedido?.medio_pago_sena && (
                    <span className="text-xs ml-1">({pedido.medio_pago_sena})</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between items-center pt-3 border-t-2 border-blue-300 dark:border-blue-700">
                <span className="font-semibold text-slate-900 dark:text-white">Saldo a pagar:</span>
                <span className="font-bold text-2xl text-red-600 dark:text-red-400">
                  {formatCurrency(saldoCalculado)}
                </span>
              </div>
            </div>
          </div>

          {/* Solo medio de pago */}
          <div>
            <label className="label-field">Medio de pago del saldo</label>
            <select
              value={medioPagoSaldo}
              onChange={(event) => setMedioPagoSaldo(event.target.value as MedioPago)}
              className="input-field"
              required
            >
              <option value="">Seleccionar medio de pago</option>
              {MEDIOS_PAGO.map((medio) => (
                <option key={medio} value={medio}>
                  {medio}
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
            La fecha de pago se registrará automáticamente al guardar.
          </p>
        </div>
      ) : (
        <>
          {!paymentOnly && comboSugerido && !comboSeleccionado && (
            <div className="card space-y-3">
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                Completa tu pedido para llegar a {comboSugerido.target}
              </h3>
              <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
                Con {totalSandwichesSinCombos} sándwiches mantenés la opción de elegir {comboSugerido.count}{' '}
                sándwiches surtidos (con o sin verduras).
              </p>
              <div className="flex flex-wrap gap-3">
                {COMBO_OPTIONS.map((opcion) => (
                  <button
                    type="button"
                    key={opcion.value}
                    onClick={() => handleComboSelection(opcion.value)}
                    className={`px-4 py-2 rounded-full border font-semibold transition-colors ${comboSeleccionado === opcion.value
                        ? 'bg-primary text-white border-primary'
                        : 'bg-transparent text-slate-700 border-slate-300 dark:border-dark-border'
                      }`}
                  >
                    {comboSugerido.count} x {opcion.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                Elegí si preferís los surtidos con verduras o sin verduras.
              </p>
            </div>
          )}

          {!paymentOnly &&
            sandwiches.some(
              (s) =>
                s.variedad &&
                (!requiereTipoPan(s.variedad) || s.tipo_pan) &&
                s.cantidad > 0
            ) && (
              <div className="card space-y-3">
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Resumen</h2>
                {totalesPorCategoria.sandwiches > 0 && (
                  <p className="text-slate-900 dark:text-dark-text">
                    Sandwiches: <span className="font-semibold">{totalesPorCategoria.sandwiches}</span>
                  </p>
                )}
                {totalesPorCategoria.picadas > 0 && (
                  <p className="text-slate-900 dark:text-dark-text">
                    Picadas: <span className="font-semibold">{totalesPorCategoria.picadas}</span>
                  </p>
                )}
                {totalesPorCategoria.bocaditos > 0 && (
                  <p className="text-slate-900 dark:text-dark-text">
                    Bocaditos: <span className="font-semibold">{totalesPorCategoria.bocaditos}</span>
                  </p>
                )}
                {comboSugerido && comboSeleccionado && (
                  <p className="text-slate-900 dark:text-dark-text">
                    Combo seleccionado:{' '}
                    <span className="font-semibold">
                      {comboSugerido.count}{' '}
                      {COMBO_OPTIONS.find((option) => option.value === comboSeleccionado)?.label ?? comboSeleccionado}
                    </span>
                  </p>
                )}
                <p className="text-slate-900 dark:text-dark-text">
                  Total: <span className="font-semibold">{formatCurrency(precioTotal)}</span>
                </p>
                <p className="text-slate-900 dark:text-dark-text">
                  Seña: <span className="font-semibold">{formatCurrency(montoSena)}</span>
                </p>
                <p className="text-slate-900 dark:text-dark-text">
                  Saldo: <span className="font-semibold">{formatCurrency(saldoCalculado)}</span>
                </p>
              </div>
            )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card space-y-4">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Pago de seña</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label-field">Monto de seña</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={formatNumberInput(montoSena)}
                    onChange={(event) => {
                      const valor = stripNonDigits(event.target.value);
                      manejarCambioMontoSena(valor || '0');
                    }}
                    onFocus={(event) => {
                      if (montoSena === 0) {
                        event.target.value = '';
                      } else {
                        event.target.select();
                      }
                    }}
                    onBlur={(event) => {
                      if (event.target.value === '') {
                        manejarCambioMontoSena('0');
                      }
                    }}
                    className="input-field"
                    placeholder="0"
                    required
                  />
                </div>
                <div>
                  <label className="label-field">Medio de pago</label>
                  <select
                    value={medioPagoSena}
                    onChange={(event) => setMedioPagoSena(event.target.value as MedioPago)}
                    className="input-field"
                    required
                  >
                    {MEDIOS_PAGO.map((medio) => (
                      <option key={medio} value={medio}>
                        {medio}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {!paymentOnly && (
              <div className="card space-y-4">
                <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Retiro</h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label-field">Fecha</label>
                    <SingleDatePicker
                      selected={fechaRetiroDate}
                      onChange={(date) => {
                        const normalized = Array.isArray(date) ? date[0] ?? null : date;
                        handleFechaRetiroChange(normalized);
                      }}
                      minDate={fechaRetiroMinimaDate ?? undefined}
                      filterDate={(date) => esFechaDisponible(date)}
                      locale="es"
                      dateFormat="dd/MM/yyyy"
                      placeholderText="dd/mm/aaaa"
                      calendarStartDay={1}
                      className="input-field cursor-pointer"
                      onChangeRaw={(event) => event.preventDefault()}
                      shouldCloseOnSelect
                      required
                    />
                  </div>
                  <div>
                    <label className="label-field">Turno</label>
                    <select
                      value={horaRetiro}
                      onChange={(event) => setHoraRetiro(event.target.value)}
                      className="input-field"
                      required
                      disabled={!fechaRetiro}
                    >
                      <option value="">
                        {!fechaRetiro ? 'Selecciona fecha primero' : 'Selecciona turno'}
                      </option>
                      {horariosDisponibles.map((turno) => (
                        <option key={turno.value} value={turno.value}>
                          {turno.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label-field">Observaciones</label>
                  <textarea
                    value={observaciones}
                    onChange={(event) => setObservaciones(event.target.value)}
                    className="input-field min-h-[100px]"
                    placeholder="Indicá detalles adicionales del retiro o el pedido"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
                Pago de saldo restante
              </h2>
              {puedeRegistrarSaldo && !saldoCubiertoPorSena && (
                <label className="flex items-center gap-2 text-primary-dark dark:text-dark-text font-semibold">
                  <input
                    type="checkbox"
                    checked={saldoRestantePagado}
                    onChange={(event) => setSaldoRestantePagado(event.target.checked)}
                    className="h-5 w-5 text-primary border-primary-darker rounded focus:ring-primary"
                  />
                  Saldo pagado
                </label>
              )}
            </div>

            {!puedeRegistrarSaldo ? (
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                Registrá una seña mayor a 0 para habilitar el pago del saldo restante.
              </p>
            ) : saldoCubiertoPorSena ? (
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                El pedido ya esta pagado totalmente con la seña.
              </p>
            ) : (
              saldoRestantePagado && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label-field">Fecha de pago</label>
                    <input
                      type="date"
                      value={fechaPagoSaldo}
                      onChange={(event) => setFechaPagoSaldo(event.target.value)}
                      className="input-field"
                      required
                    />
                  </div>
                  <div>
                    <label className="label-field">Medio de pago</label>
                    <select
                      value={medioPagoSaldo}
                      onChange={(event) => setMedioPagoSaldo(event.target.value as MedioPago)}
                      className="input-field"
                      required
                    >
                      {MEDIOS_PAGO.map((medio) => (
                        <option key={medio} value={medio}>
                          {medio}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            )}
          </div>
        </>
      )}

      {/* Advertencia de límite */}
      {limiteActivo && verificandoLimite && (
        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            Verificando disponibilidad para el {fechaRetiro ? formatFechaCortaEs(fechaRetiro) : 'día seleccionado'}...
          </p>
        </div>
      )}

      {limiteActivo && !verificandoLimite && (
        <div className={`p-4 border rounded-lg ${limiteSuperado
            ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
            : cupoInfo.porcentaje >= 90
              ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800'
              : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
          }`}>
          {limiteSuperado ? (
            <p className="text-sm font-semibold text-red-800 dark:text-red-200">
              ⚠️ No se puede confirmar este pedido. El límite para el {fechaRetiro ? formatFechaCortaEs(fechaRetiro) : 'día seleccionado'} es de {limiteActual?.toLocaleString('es-AR')} sándwiches.
              <br />
              <span className="text-xs">
                Actualmente: {totalSandwichesExistentes.toLocaleString('es-AR')} + Este pedido: {totalSandwichesNuevos.toLocaleString('es-AR')} = {cupoInfo.total.toLocaleString('es-AR')}
              </span>
            </p>
          ) : cupoInfo.porcentaje >= 90 ? (
            <p className="text-sm font-semibold text-orange-800 dark:text-orange-200">
              ⚠️ Cerca del límite para el {fechaRetiro ? formatFechaCortaEs(fechaRetiro) : 'día seleccionado'}: {cupoInfo.porcentaje.toFixed(1)}% ocupado.
              <br />
              <span className="text-xs">
                Quedan {cupoInfo.restante.toLocaleString('es-AR')} sándwiches disponibles
              </span>
            </p>
          ) : (
            <p className="text-sm text-green-800 dark:text-green-200">
              ✅ Capacidad disponible: {cupoInfo.restante.toLocaleString('es-AR')} sándwiches para el {fechaRetiro ? formatFechaCortaEs(fechaRetiro) : 'día seleccionado'}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-4">
        <button type="button" onClick={onCancel} className="btn-secondary flex items-center gap-2">
          <X className="w-4 h-4" />
          Cancelar
        </button>
        <button
          type="submit"
          className="btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={guardando || (limiteActivo && limiteSuperado)}
        >
          {pedido ? 'Actualizar pedido' : 'Crear pedido'}
        </button>
      </div>

      <ToastContainer />

      {mostrarConfirmacion && (
        <ConfirmationPortal>
          <div className="fixed inset-0 z-[1000] flex min-h-screen items-center justify-center bg-black/50 px-4 py-10">
            <div className="w-full max-w-2xl">
              <div
                className="card relative w-full space-y-6 animate-slide-in max-h-[80vh] overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirmacion-pedido-titulo"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 id="confirmacion-pedido-titulo" className="text-2xl font-semibold text-primary-dark dark:text-white">
                      {pedido ? 'Confirmar actualización' : 'Confirmar nuevo pedido'}
                    </h3>
                    {codigoPedidoDisplay && (
                      <p className="text-lg font-semibold text-primary dark:text-dark-accent mt-1">
                        Pedido {codigoPedidoDisplay}
                      </p>
                    )}
                    <p className="text-primary-dark dark:text-dark-text-secondary">
                      Revisá los datos antes de {pedido ? 'actualizar' : 'crear'} el pedido.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelarConfirmacion}
                    className="text-primary-dark dark:text-dark-text-secondary hover:text-primary"
                    aria-label="Cerrar confirmación"
                    disabled={guardando}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-primary-dark dark:text-dark-text">
                      Cliente
                    </h4>
                    <p className="text-primary-dark dark:text-dark-text-secondary">
                      {clienteResumenNombre}
                    </p>
                    <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                      {clienteResumenTelefono}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-primary-dark dark:text-dark-text">
                      Retiro
                    </h4>
                    <p className="text-primary-dark dark:text-dark-text-secondary">
                      {fechaRetiroFormateada} {horaRetiroFormateada ? `· ${horaRetiroFormateada}` : ''}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-primary-dark dark:text-dark-text">
                      Seña
                    </h4>
                    <p className="text-primary-dark dark:text-dark-text-secondary">
                      {formatCurrency(montoSena)} ({medioPagoSena})
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-primary-dark dark:text-dark-text">
                      Saldo
                    </h4>
                    <p className="text-primary-dark dark:text-dark-text-secondary">
                      {formatCurrency(saldoCalculado)}
                    </p>
                    {saldoRestantePagado && (
                      <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                        Pagado el {fechaPagoSaldoFormateada || 'Sin fecha'} ({medioPagoSaldo})
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-primary-dark dark:text-dark-text mb-2">
                    Variedades
                  </h4>
                  <ul className="space-y-2 max-h-48 overflow-auto pr-2">
                    {resumenSandwiches.map((item) => (
                      <li
                        key={`resumen-sandwich-${item.id}`}
                        className="flex items-center justify-between rounded-lg border border-primary/30 px-3 py-2 text-sm text-primary-dark dark:border-dark-border dark:text-dark-text"
                      >
                        <span className="mr-3">
                          {item.cantidad} × {item.descripcion}
                        </span>
                        <span className="font-semibold">{item.subtotal}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={cancelarConfirmacion}
                    className="btn-secondary"
                    disabled={guardando}
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    onClick={confirmarPedido}
                    className="btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    disabled={guardando}
                  >
                    {guardando ? 'Guardando...' : pedido ? 'Actualizar ahora' : 'Confirmar pedido'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ConfirmationPortal>
      )}
      {successInfo && (
        <ConfirmationPortal>
          <div className="fixed inset-0 z-[1000] flex min-h-screen items-center justify-center bg-black/50 px-4 py-10">
            <div className="w-full max-w-md">
              <div className="relative rounded-[32px] border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white px-8 py-10 text-center shadow-[0_25px_60px_rgba(16,185,129,0.25)]">
                <button
                  type="button"
                  onClick={cerrarModalExito}
                  aria-label="Cerrar confirmación"
                  className="absolute right-5 top-5 text-emerald-800/60 transition hover:text-emerald-800"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
                  <CheckCircle className="w-9 h-9" />
                </div>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.4em] text-emerald-700">
                  Operación exitosa
                </p>
                <div className="mt-3 space-y-1 text-emerald-900">
                  <p className="text-xl font-semibold">
                    {successCodigoDisplay ? `Pedido ${successCodigoDisplay}` : successInfo.message}
                  </p>
                  {successCodigoDisplay && (
                    <p className="text-base font-medium text-emerald-700">
                      {successInfo.message.replace(/^[^A-Za-zÁÉÍÓÚáéíóúÜü0-9]+/, '').trim()}
                    </p>
                  )}
                </div>
                <div className="mt-4 space-y-1 text-sm text-emerald-800/80">
                  {successInfo.cliente && <p>Cliente: {successInfo.cliente}</p>}
                  {successInfo.fecha && (
                    <p>
                      Retiro: {successInfo.fecha}
                      {successInfo.turno ? ` · ${successInfo.turno}` : ''}
                    </p>
                  )}
                  {successInfo.total && <p>Total: {successInfo.total}</p>}
                </div>
                <button
                  type="button"
                  onClick={cerrarModalExito}
                  className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-emerald-500 px-4 py-3 text-base font-semibold text-white shadow-lg transition hover:bg-emerald-600"
                >
                  Entendido
                </button>
                <div className="pointer-events-none absolute inset-x-1/3 -bottom-3 h-2 rounded-full bg-emerald-200/70 blur-md" />
              </div>
            </div>
          </div>
        </ConfirmationPortal>
      )}
      <style jsx global>{`
        @keyframes pedido-heartbeat {
          0% {
            transform: scale(1);
          }
          25% {
            transform: scale(1.04);
          }
          50% {
            transform: scale(1);
          }
          75% {
            transform: scale(1.03);
          }
          100% {
            transform: scale(1);
          }
        }
        .animate-pedido-heartbeat {
          animation: pedido-heartbeat 0.8s ease-in-out;
        }
      `}</style>
    </form>
  );
}
