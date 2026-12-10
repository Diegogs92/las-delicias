'use client';

import { ComponentType, FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle } from 'lucide-react';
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
import {
  consultarDisponibilidad,
  controlarCupoInterno,
  descontarPedidoPropio,
  formatFechaCortaEs,
  franjaDeHora,
  franjasDelTurno,
  getCapacidadPorFecha,
  mensajeCupoNoVerificado,
  type DisponibilidadCupo,
  type FranjaCupo,
} from '@/lib/capacidad';
import { useDisponibilidadCupo } from '@/hooks/useDisponibilidadCupo';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { buildPedidosPdfHtml } from '@/lib/pedidos/pdf';
import { isCodigoDuplicateError } from '@/lib/pedidos/form-utils';
import {
  MEDIOS_PAGO,
  MIN_CANTIDAD,
  MAX_CANTIDAD,
  STEP_CANTIDAD,
  OPCIONES_CANTIDAD,
  SandwichInput,
  FECHA_RETIRO_MINIMA_ABSOLUTA,
} from '@/lib/pedidos/form-constants';
import {
  esFechaRetiroPermitida,
  obtenerProximaFechaPermitida,
  toDateFromInputValue,
  formatDateToISO,
  normalizarTelefono,
  sumarDias,
  crearSandwichVacio,
} from '@/lib/pedidos/form-utils';
import FormularioCliente from './pedidos/FormularioCliente';
import FormularioPago from './pedidos/FormularioPago';
import FormularioRetiro from './pedidos/FormularioRetiro';
import SelectorSandwiches from './pedidos/SelectorSandwiches';



interface PedidoFormProps {
  pedido?: Pedido | null;
  onSuccess: (esNuevo?: boolean) => void;
  onCancel: () => void;
  paymentOnly?: boolean; // Modo solo para registrar pago
}



const TIPOS_PAN: TipoPan[] = ['Miga blanco', 'Miga negro'];
const TIPOS_BOCADITOS: TipoPan[] = ['Arolladito', 'Tarteleta', 'Surtido'];
const TIPO_PAN_SIN_PAN: TipoPan = 'Sin pan';
const VARIEDADES_CANTIDAD_LIBRE_NOMBRE = new Set<VariedadNombre>(['Surtidos', 'Surtidos sin verduras']);
const MAX_VARIEDADES = 12;

interface PedidoSuccessInfo {
  message: string;
  codigo?: string | null;
  cliente?: string | null;
  fecha?: string | null;
  turno?: string | null;
  total?: string;
}


const getLocalISODate = () => formatDateToISO(new Date());

const generarHorariosPermitidos = () => RETIRO_TURNOS;

const ETIQUETA_FRANJA: Record<FranjaCupo, string> = {
  manana: 'Mañana (9 y 12 hs)',
  tarde: 'Tarde (18 hs)',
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
  const [sandwiches, setSandwiches] = useState<SandwichInput[]>([crearSandwichVacio()]);
  const [fechaPagoSena, setFechaPagoSena] = useState(() => getLocalISODate());
  const [medioPagoSena, setMedioPagoSena] = useState<MedioPago>('Transferencia');
  const [montoSena, setMontoSena] = useState(0);
  const [senaManual, setSenaManual] = useState(false);
  const [sinSena, setSinSena] = useState(false);
  const [fechaRetiro, setFechaRetiro] = useState('');
  const [horaRetiro, setHoraRetiro] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [saldoRestantePagado, setSaldoRestantePagado] = useState(false);
  const [medioPagoSaldo, setMedioPagoSaldo] = useState<MedioPago>('Transferencia');
  const [fechaPagoSaldo, setFechaPagoSaldo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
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

  // El total usado lo calcula el servidor: pedidos del local más Sanguchitos
  // online en espera, para que los dos canales compartan el mismo cupo.
  const { cupo, recargar: recargarCupo } = useDisponibilidadCupo(fechaRetiro);
  const verificandoLimite = cupo.estado === 'verificando';
  const limiteNoVerificado = cupo.estado === 'error';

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



  /** Unidades que este pedido ya ocupa en la fecha elegida (solo al editar). */
  const unidadesPropias = useMemo(() => {
    if (!pedido || pedido.fecha_retiro !== fechaRetiro) return 0;
    return (pedido.sandwiches ?? []).reduce(
      (sum, s) => sum + (cuentaParaLimite(s.variedad as VariedadNombre) ? Number(s.cantidad ?? 0) : 0),
      0
    );
  }, [pedido, fechaRetiro, cuentaParaLimite]);

  // El cupo del día se parte en mañana (9 y 12 hs) y tarde (18 hs): se controla
  // el día y la franja del turno elegido. Al editar, este pedido se saca de la
  // franja en la que estaba guardado para no contarlo dos veces.
  const franjaPropia = useMemo(() => (pedido ? franjaDeHora(pedido.hora_retiro) : null), [pedido]);
  const franjasControladas = useMemo(() => franjasDelTurno(horaRetiro), [horaRetiro]);
  const sinPedidoPropio = useCallback(
    (disponibilidad: DisponibilidadCupo) =>
      descontarPedidoPropio(disponibilidad, { franja: franjaPropia, unidades: unidadesPropias }),
    [franjaPropia, unidadesPropias]
  );

  const controlCupo = useMemo(
    () =>
      cupo.estado === 'listo'
        ? controlarCupoInterno(sinPedidoPropio(cupo.disponibilidad), franjasControladas, totalSandwichesNuevos)
        : null,
    [cupo, sinPedidoPropio, franjasControladas, totalSandwichesNuevos]
  );

  const totalSandwichesExistentes = controlCupo ? controlCupo.dia.total - totalSandwichesNuevos : 0;

  const limiteSuperado = limiteActivo && Boolean(controlCupo?.mensaje);

  // Registrar un pago no cambia las unidades: el cupo no lo frena.
  const bloqueadoPorCupo = !paymentOnly && limiteActivo && (cupo.estado !== 'listo' || limiteSuperado);

  const cupoInfo = useMemo(() => {
    if (!limiteActivo || !controlCupo) {
      return { total: 0, restante: 0, porcentaje: 0 };
    }
    const { total, restante, capacidad } = controlCupo.dia;
    // El aviso de "cerca del límite" mira lo más ocupado: el día o la franja.
    const porcentaje = Math.max(
      capacidad === 0 ? 0 : (total / capacidad) * 100,
      ...controlCupo.franjas.map((f) => (f.capacidad === 0 ? 0 : (f.total / f.capacidad) * 100))
    );
    return { total, restante, porcentaje };
  }, [limiteActivo, controlCupo]);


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
  const clienteResumenNombre = clienteSeleccionado?.apellido_nombre ?? 'Sin cliente seleccionado';
  const clienteResumenTelefono = clienteSeleccionado?.telefono?.trim() || 'Sin teléfono';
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
        showToast('La fecha seleccionada no está disponible para retiros.', 'info');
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
      setSandwiches([crearSandwichVacio()]);
      setSelectedClienteId('');
      setMontoSena(0);
      setSenaManual(false);
      setSinSena(false);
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
    setSinSena(senaExistente === 0);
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
      setSandwiches(mapeados.length ? mapeados : [crearSandwichVacio()]);
    } else {
      setSandwiches([crearSandwichVacio()]);
    }
  }, [getPrecioVariedadActual, pedido]);

  useEffect(() => {
    void fetchClientes();
  }, [fetchClientes]);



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

      if (sinSena) {
        return prev === 0 ? prev : 0;
      }

      if (!pedido && !senaManual) {
        const sugerida = Math.min(Math.round(totalDisponible * 0.5), totalDisponible);
        return sugerida === prev ? prev : sugerida;
      }

      const ajustada = Math.min(valorPrevio, totalDisponible);
      if (ajustada !== prev) return ajustada;
      if (valorPrevio !== prev) return valorPrevio;
      return prev;
    });
  }, [pedido, precioTotal, senaManual, sinSena]);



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

    if (montoSena > totalDisponible) {
      showToast('La seña no puede superar el total del pedido.', 'error');
      return false;
    }

    if (!selectedClienteId) {
      showToast('Seleccioná un cliente para continuar.', 'error');
      return false;
    }



    return true;
  };

  const guardarPedido = async () => {
    if (guardando) return;

    // Validar límite de sandwiches en fechas con cupo
    if (!paymentOnly && limiteActivo && cupo.estado !== 'listo') {
      showToast(mensajeCupoNoVerificado(fechaRetiro), 'error');
      setMostrarConfirmacion(false);
      return;
    }

    if (!paymentOnly && limiteActivo && limiteSuperado && controlCupo?.mensaje) {
      showToast(controlCupo.mensaje, 'error');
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
      // Se vuelve a consultar justo antes de guardar: pudieron entrar pedidos
      // online mientras el formulario estaba abierto.
      if (!paymentOnly && limiteActivo && limiteActual) {
        const actual = await consultarDisponibilidad(fechaRetiro);
        const control = controlarCupoInterno(
          sinPedidoPropio(actual),
          franjasDelTurno(horaRetiroNormalizada),
          totalSandwichesNuevos
        );
        if (control.mensaje) {
          recargarCupo();
          showToast(control.mensaje, 'error');
          return;
        }
      }

      let clienteId = selectedClienteId;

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
        setSandwiches([crearSandwichVacio()]);
        setSelectedClienteId('');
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

  const handleCreateCliente = async (nombre: string, telefono: string) => {
    try {
      const telefonoNormalizado = normalizarTelefono(telefono);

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
          `Ya existe un cliente con el teléfono ${telefono}: ${clienteExistente.apellido_nombre}`,
          'error'
        );
        return;
      }

      const nuevoClientePayload: Database['public']['Tables']['clientes']['Insert'] = {
        apellido_nombre: toTitleCase(nombre),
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

      await fetchClientes();
      setSelectedClienteId(nuevoCliente.id);
      showToast('Cliente creado correctamente.', 'success');
    } catch (error) {
      console.error('Error creando cliente:', error);
      showToast('No se pudo crear el cliente.', 'error');
    }
  };

  const confirmarPedido = async () => {
    await guardarPedido();
  };

  return (
    <form onSubmit={manejarSubmit} className="space-y-6" noValidate>
      {!paymentOnly && (
        <div className="rounded-xl bg-zinc-50 p-5 dark:bg-zinc-800/40 space-y-4">
          <FormularioCliente
            clientes={clientes}
            selectedClienteId={selectedClienteId}
            onSelectCliente={setSelectedClienteId}
            onCreateCliente={handleCreateCliente}
            disabled={guardando}
          />
        </div>
      )}

      {!paymentOnly && (
        <div className="rounded-xl bg-zinc-50 p-5 dark:bg-zinc-800/40 space-y-6">
          <SelectorSandwiches
            sandwiches={sandwiches}
            onSandwichesChange={setSandwiches}
            disabled={guardando}
          />
        </div>
      )}

      {paymentOnly ? (
        <FormularioPago
          montoSena={montoSena}
          onMontoSenaChange={setMontoSena}
          medioPagoSena={medioPagoSena}
          onMedioPagoSenaChange={setMedioPagoSena}
          fechaPagoSena={fechaPagoSena}
          onFechaPagoSenaChange={setFechaPagoSena}
          saldoRestantePagado={saldoRestantePagado}
          onSaldoRestantePagadoChange={setSaldoRestantePagado}
          medioPagoSaldo={medioPagoSaldo}
          onMedioPagoSaldoChange={setMedioPagoSaldo}
          fechaPagoSaldo={fechaPagoSaldo}
          onFechaPagoSaldoChange={setFechaPagoSaldo}
          sandwiches={sandwiches}
          paymentOnly={true}
          pedido={pedido}
          disabled={guardando}
        />
      ) : (
        <>
          {!paymentOnly &&
            sandwiches.some(
              (s) =>
                s.variedad &&
                (!requiereTipoPan(s.variedad) || s.tipo_pan) &&
                s.cantidad > 0
            ) && (
              <div className="rounded-xl bg-zinc-50 p-5 dark:bg-zinc-800/40 space-y-2">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Resumen</h2>
                {totalesPorCategoria.sandwiches > 0 && (
                  <p className="text-sm text-zinc-700 dark:text-zinc-200">
                    Sandwiches: <span className="font-semibold">{totalesPorCategoria.sandwiches}</span>
                  </p>
                )}
                {totalesPorCategoria.picadas > 0 && (
                  <p className="text-sm text-zinc-700 dark:text-zinc-200">
                    Picadas: <span className="font-semibold">{totalesPorCategoria.picadas}</span>
                  </p>
                )}
                {totalesPorCategoria.bocaditos > 0 && (
                  <p className="text-sm text-zinc-700 dark:text-zinc-200">
                    Bocaditos: <span className="font-semibold">{totalesPorCategoria.bocaditos}</span>
                  </p>
                )}

                <p className="text-sm text-zinc-700 dark:text-zinc-200">
                  Total: <span className="font-semibold">{formatCurrency(precioTotal)}</span>
                </p>
                <p className="text-sm text-zinc-700 dark:text-zinc-200">
                  Seña: <span className="font-semibold">{formatCurrency(montoSena)}</span>
                </p>
                <p className="text-sm text-zinc-700 dark:text-zinc-200">
                  Saldo: <span className="font-semibold">{formatCurrency(saldoCalculado)}</span>
                </p>
              </div>
            )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <FormularioRetiro
              fechaRetiro={fechaRetiro}
              onFechaRetiroChange={setFechaRetiro}
              horaRetiro={horaRetiro}
              onHoraRetiroChange={setHoraRetiro}
              observaciones={observaciones}
              onObservacionesChange={setObservaciones}
              fechaRetiroMinima={fechaRetiroMinima}
              disabled={guardando}
            />

            <FormularioPago
              montoSena={montoSena}
              onMontoSenaChange={setMontoSena}
              medioPagoSena={medioPagoSena}
              onMedioPagoSenaChange={setMedioPagoSena}
              fechaPagoSena={fechaPagoSena}
              onFechaPagoSenaChange={setFechaPagoSena}
              saldoRestantePagado={saldoRestantePagado}
              onSaldoRestantePagadoChange={setSaldoRestantePagado}
              medioPagoSaldo={medioPagoSaldo}
              onMedioPagoSaldoChange={setMedioPagoSaldo}
              fechaPagoSaldo={fechaPagoSaldo}
              onFechaPagoSaldoChange={setFechaPagoSaldo}
              sandwiches={sandwiches}
              paymentOnly={false}
              pedido={pedido}
              disabled={guardando}
              sinSena={sinSena}
              onSinSenaChange={(valor) => {
                setSinSena(valor);
                if (valor) {
                  setMontoSena(0);
                  setSenaManual(true);
                } else {
                  setSenaManual(false);
                }
              }}
            />
          </div>
        </>
      )}

      {/* Advertencia de límite */}
      {!paymentOnly && limiteActivo && verificandoLimite && (
        <div className="rounded-xl bg-zinc-50 p-5 dark:bg-zinc-800/40">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Verificando disponibilidad para el {fechaRetiro ? formatFechaCortaEs(fechaRetiro) : 'día seleccionado'}...
          </p>
        </div>
      )}

      {!paymentOnly && limiteActivo && limiteNoVerificado && (
        <div className="rounded-xl bg-(--badge-red-bg) p-5">
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">{mensajeCupoNoVerificado(fechaRetiro)}</p>
          <button type="button" onClick={recargarCupo} className="btn-secondary mt-2">
            Reintentar
          </button>
        </div>
      )}

      {!paymentOnly && limiteActivo && !verificandoLimite && !limiteNoVerificado && (
        <div className={`rounded-xl p-5 ${limiteSuperado
          ? 'bg-(--badge-red-bg)'
          : cupoInfo.porcentaje >= 90
            ? 'bg-(--badge-orange-bg)'
            : 'bg-(--badge-green-bg)'
          }`}>
          {limiteSuperado ? (
            <p className="text-sm font-semibold text-red-800 dark:text-red-200">
              ⚠️ No se puede confirmar este pedido. {controlCupo?.mensaje}
              <br />
              <span className="text-xs">
                Día: {totalSandwichesExistentes.toLocaleString('es-AR')} + Este pedido: {totalSandwichesNuevos.toLocaleString('es-AR')} = {cupoInfo.total.toLocaleString('es-AR')} de {limiteActual?.toLocaleString('es-AR')}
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
          {controlCupo && controlCupo.franjas.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-zinc-700 dark:text-zinc-300">
              {controlCupo.franjas.map((f) => (
                <li key={f.franja}>
                  {ETIQUETA_FRANJA[f.franja]}: {f.total.toLocaleString('es-AR')} de {f.capacidad.toLocaleString('es-AR')} con este pedido · quedan {f.restante.toLocaleString('es-AR')}
                </li>
              ))}
            </ul>
          )}
          {controlCupo && controlCupo.franjas.length === 0 && (
            <p className="mt-2 text-xs text-zinc-700 dark:text-zinc-300">
              Elegí el turno: el cupo se controla por mañana (9 y 12 hs) y tarde (18 hs).
            </p>
          )}
        </div>
      )}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-3 border-t border-zinc-100 bg-popover px-4 py-4 dark:border-zinc-800 sm:-mx-6 sm:px-6">
        {/* El total queda siempre a la vista mientras se arma el pedido. */}
        {!paymentOnly && (
          <p className="mr-auto self-center text-sm text-zinc-500 dark:text-zinc-400">
            Total{' '}
            <span className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatCurrency(precioTotal)}
            </span>
          </p>
        )}
        <button type="button" onClick={onCancel} className="btn-ghost flex items-center gap-2">
          <X className="w-4 h-4" />
          Cancelar
        </button>
        <button
          type="submit"
          className="btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={guardando || bloqueadoPorCupo}
        >
          {pedido ? 'Actualizar pedido' : 'Crear pedido'}
        </button>
      </div>

      <ToastContainer />

      {mostrarConfirmacion && (
        <ConfirmationPortal>
          <div className="fixed inset-0 z-[100001] flex min-h-screen items-center justify-center bg-black/50 px-4 py-10">
            <div className="w-full max-w-2xl">
              <div
                className="card relative w-full space-y-6 animate-slide-in max-h-[80vh] overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirmacion-pedido-titulo"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 id="confirmacion-pedido-titulo" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                      {pedido ? 'Confirmar actualización' : 'Confirmar nuevo pedido'}
                    </h3>
                    {codigoPedidoDisplay && (
                      <p className="text-base font-semibold text-brand dark:text-brand-tint mt-1">
                        Pedido {codigoPedidoDisplay}
                      </p>
                    )}
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Revisá los datos antes de {pedido ? 'actualizar' : 'crear'} el pedido.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelarConfirmacion}
                    className="btn-icon btn-icon-sm btn-icon-ghost"
                    aria-label="Cerrar confirmación"
                    disabled={guardando}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
Cliente
                    </h4>
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      {clienteResumenNombre}
                    </p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {clienteResumenTelefono}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
Retiro
                    </h4>
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      {fechaRetiroFormateada} {horaRetiroFormateada ? `· ${horaRetiroFormateada}` : ''}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
Seña
                    </h4>
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      {formatCurrency(montoSena)} ({medioPagoSena})
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
Saldo
                    </h4>
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      {formatCurrency(saldoCalculado)}
                    </p>
                    {saldoRestantePagado && (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Pagado el {fechaPagoSaldoFormateada || 'Sin fecha'} ({medioPagoSaldo})
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                    Variedades
                  </h4>
                  <ul className="space-y-1.5 max-h-48 overflow-auto pr-2">
                    {resumenSandwiches.map((item) => (
                      <li
                        key={`resumen-sandwich-${item.id}`}
                        className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-800/40 dark:text-zinc-200"
                      >
                        <span className="mr-3">
                          {item.cantidad} × {item.descripcion}
                        </span>
                        <span className="font-semibold tabular-nums">{item.subtotal}</span>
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
          <div className="fixed inset-0 z-[100001] flex min-h-screen items-center justify-center bg-black/50 px-4 py-10">
            <div className="w-full max-w-md">
              <div className="relative rounded-lg border border-zinc-200 bg-white px-8 py-10 text-center shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={cerrarModalExito}
                  aria-label="Cerrar confirmación"
                  className="btn-icon btn-icon-sm btn-icon-ghost absolute right-4 top-4"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-50 text-green-600 dark:bg-green-950/40 dark:text-green-400">
                  <CheckCircle className="w-6 h-6" />
                </div>
                <div className="mt-4 space-y-1">
                  <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                    {successCodigoDisplay ? `Pedido ${successCodigoDisplay}` : successInfo.message}
                  </p>
                  {successCodigoDisplay && (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {successInfo.message.replace(/^[^A-Za-zÁÉÍÓÚáéíóúÜü0-9]+/, '').trim()}
                    </p>
                  )}
                </div>
                <div className="mt-4 space-y-1 text-sm text-zinc-500 dark:text-zinc-400">
                  {successInfo.cliente && <p>Cliente: {successInfo.cliente}</p>}
                  {successInfo.fecha && (
                    <p>
                      Retiro: {successInfo.fecha}
                      {successInfo.turno ? ` · ${successInfo.turno}` : ''}
                    </p>
                  )}
                  {successInfo.total && <p className="tabular-nums">Total: {successInfo.total}</p>}
                </div>
                <button
                  type="button"
                  onClick={cerrarModalExito}
                  className="btn-primary mt-6 w-full justify-center"
                >
                  Entendido
                </button>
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
