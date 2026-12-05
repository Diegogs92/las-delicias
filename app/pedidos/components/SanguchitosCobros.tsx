'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, RefreshCw, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { WhatsappIcon } from '@/components/icons/whatsapp';
import { etiquetaDiaCorta, formatearFechaAR, hoyIsoLocal } from '@/lib/fechas';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCurrency } from '@/lib/format';
import { etiquetaModoPago } from '@/lib/tiendaVirtual/sanguchitos';
import {
  armarRecordatorioPago,
  fechasDeRetiro,
  filtrarCobros,
  formatearTelefonoAR,
  partirEnLotes,
  telefonoWhatsAppAR,
  urlWhatsApp,
  type EstadoCobro,
  type FilaCobro,
  type OrdenCobro,
  type PagoPedidoReal,
} from '@/lib/tiendaVirtual/cobrosSanguchitos';

/** UUIDs por consulta `.in()`: ~3,7 KB de URL, lejos del limite de PostgREST. */
const LOTE_PEDIDOS = 100;
const REFRESCO_MS = 60_000;

/**
 * Trae de `pedidos` el estado de pago de los pedidos reales de las ordenes
 * aprobadas: ahi el personal registra el saldo cuando el cliente paga.
 *
 * Vive en la pagina (no en la pestaña) porque el contador de la pestaña
 * tambien lo necesita.
 */
export function usePagosPedidosReales(ordenes: OrdenCobro[], activo: boolean) {
  const [pagos, setPagos] = useState<Map<string, PagoPedidoReal>>(() => new Map());
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);

  const idsClave = useMemo(() => {
    const ids = ordenes
      .filter((o) => o.tipo === 'sanguchitos' && o.estado === 'confirmada' && o.pedidoRealId)
      .map((o) => String(o.pedidoRealId));
    return [...new Set(ids)].sort().join(',');
  }, [ordenes]);

  const cargar = useCallback(async () => {
    const ids = idsClave ? idsClave.split(',') : [];
    if (ids.length === 0) {
      setPagos(new Map());
      setError(false);
      return;
    }
    setCargando(true);
    try {
      const resultados = await Promise.all(
        partirEnLotes(ids, LOTE_PEDIDOS).map(async (lote) => {
          const { data, error: err } = await (supabase as any)
            .from('pedidos')
            .select('id, precio_total, sena, estado_pago, saldo_restante_pagado')
            .in('id', lote);
          if (err) throw new Error(err.message);
          return (data || []) as any[];
        })
      );
      const siguiente = new Map<string, PagoPedidoReal>();
      for (const fila of resultados.flat()) {
        siguiente.set(String(fila.id), {
          id: String(fila.id),
          precioTotal: fila.precio_total == null ? null : Number(fila.precio_total),
          sena: fila.sena == null ? null : Number(fila.sena),
          estadoPago: fila.estado_pago ?? null,
          saldoRestantePagado: fila.saldo_restante_pagado ?? null,
        });
      }
      setPagos(siguiente);
      setError(false);
    } catch (err) {
      // Se conserva lo ultimo que se pudo leer; la pestaña avisa.
      console.error('Error cargando pagos de pedidos de Sanguchitos:', err);
      setError(true);
    } finally {
      setCargando(false);
    }
  }, [idsClave]);

  // Carga al cambiar los ids o al abrir la pestaña; con la pestaña abierta,
  // ademas, cada minuto (el saldo se registra en otra pantalla).
  useEffect(() => {
    void cargar();
    if (!activo) return;
    const timer = window.setInterval(() => void cargar(), REFRESCO_MS);
    return () => window.clearInterval(timer);
  }, [activo, cargar]);

  return { pagos, cargando, error, recargar: cargar };
}

const ESTADO_CONFIG: Record<EstadoCobro, { label: string; cls: string }> = {
  pendiente_aprobacion: {
    label: 'Pendiente de aprobación',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  aprobado: { label: 'Aprobado', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' },
  saldo_pagado: {
    label: 'Saldo pagado',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  rechazado: { label: 'Rechazado', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

type Props = {
  ordenes: OrdenCobro[];
  pagos: Map<string, PagoPedidoReal>;
  cargandoPagos: boolean;
  errorPagos: boolean;
  onRecargar: () => void;
  aliasTransferencia: string | null;
  onCopiado: (mensaje: string, tipo: 'success' | 'error') => void;
};

export default function SanguchitosCobros({
  ordenes,
  pagos,
  cargandoPagos,
  errorPagos,
  onRecargar,
  aliasTransferencia,
  onCopiado,
}: Props) {
  const [filtro, setFiltro] = useState<'pendientes' | 'todos'>('pendientes');
  const [fecha, setFecha] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  const fechas = useMemo(() => fechasDeRetiro(ordenes, pagos), [ordenes, pagos]);
  const filas = useMemo(
    () => filtrarCobros(ordenes, pagos, { filtro, fecha, busqueda }),
    [ordenes, pagos, filtro, fecha, busqueda]
  );
  const hoy = hoyIsoLocal();
  // Fechas pasadas solo si todavia tienen algo pendiente: el resto es historia.
  const fechasVisibles = fechas.filter((f) => f.fecha >= hoy || f.pendientes > 0 || f.fecha === fecha);

  const copiarTelefono = async (fila: FilaCobro) => {
    const wa = telefonoWhatsAppAR(fila.orden.clienteTelefono);
    const texto = wa ? `+${wa}` : String(fila.orden.clienteTelefono ?? '');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(fila.orden.id);
      window.setTimeout(() => setCopiadoId((actual) => (actual === fila.orden.id ? null : actual)), 1500);
      onCopiado('Teléfono copiado.', 'success');
    } catch {
      onCopiado('No se pudo copiar el teléfono.', 'error');
    }
  };

  const chip = (activa: boolean) =>
    `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
      activa
        ? 'border-brand bg-brand text-white'
        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
    }`;

  return (
    <div className="space-y-3">
      {/* Búsqueda + filtro principal */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-10 pr-3 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setFiltro('pendientes')} className={chip(filtro === 'pendientes')}>
            Deben plata
          </button>
          <button type="button" onClick={() => setFiltro('todos')} className={chip(filtro === 'todos')}>
            Todos
          </button>
          <button
            type="button"
            onClick={onRecargar}
            disabled={cargandoPagos}
            title="Actualizar pagos"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-4 w-4 ${cargandoPagos ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Fechas de retiro */}
      {fechasVisibles.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <button type="button" onClick={() => setFecha(null)} className={chip(fecha === null)}>
            Todas las fechas
          </button>
          {fechasVisibles.map((f) => (
            <button
              key={f.fecha}
              type="button"
              onClick={() => setFecha(fecha === f.fecha ? null : f.fecha)}
              className={chip(fecha === f.fecha)}
            >
              {etiquetaDiaCorta(f.fecha)}
              {f.pendientes > 0 && (
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    fecha === f.fecha ? 'bg-white text-brand' : 'bg-amber-500 text-white'
                  }`}
                  title={`${f.pendientes} con pago pendiente`}
                >
                  {f.pendientes}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {errorPagos && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          No se pudo leer el saldo desde Pedidos. Los montos de los aprobados se calculan con la seña de la tienda.
        </p>
      )}

      {filas.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">
          {filtro === 'pendientes' && !busqueda && !fecha
            ? 'Nadie debe plata de Sanguchitos.'
            : 'No hay pedidos de Sanguchitos con ese filtro.'}
        </p>
      ) : (
        <div className="space-y-2">
          {filas.map((fila) => {
            const { orden, situacion } = fila;
            const wa = telefonoWhatsAppAR(orden.clienteTelefono);
            const telefonoLegible = formatearTelefonoAR(orden.clienteTelefono);
            const estado = ESTADO_CONFIG[situacion.estado];
            const esEnvio = orden.modalidadEntrega === 'delivery';
            const vencido = Boolean(orden.fechaRetiro && orden.fechaRetiro < hoy);
            return (
              <div
                key={orden.id}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/60 md:flex-row md:items-center"
              >
                {/* Cliente */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                      {orden.clienteNombre || 'Sin nombre'}
                    </p>
                    <span className="text-[11px] font-semibold text-zinc-400">#{orden.id.toUpperCase()}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] ${estado.cls}`}>
                      {estado.label}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    {orden.clienteTelefono ? (
                      <button
                        type="button"
                        onClick={() => void copiarTelefono(fila)}
                        title="Copiar teléfono"
                        className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 font-mono font-semibold text-zinc-700 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        {telefonoLegible}
                        {copiadoId === orden.id ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3 text-zinc-400" />
                        )}
                      </button>
                    ) : (
                      <span className="font-semibold text-zinc-400">Sin teléfono</span>
                    )}
                    <span className="text-zinc-400">·</span>
                    <span className={`font-semibold ${vencido ? 'text-rose-500' : 'text-zinc-600 dark:text-zinc-300'}`}>
                      {esEnvio ? 'Envío' : 'Retiro'}{' '}
                      {orden.fechaRetiro ? formatearFechaAR(orden.fechaRetiro, { weekday: 'short', day: '2-digit', month: '2-digit' }) : 'sin fecha'}
                      {orden.horaRetiro ? ` · ${formatHoraRetiroDisplay(orden.horaRetiro)}` : ''}
                    </span>
                    {orden.modoPago && (
                      <>
                        <span className="text-zinc-400">·</span>
                        <span className="text-zinc-500 dark:text-zinc-400">{etiquetaModoPago(orden.modoPago)}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Montos */}
                <div className="grid grid-cols-3 gap-3 text-center md:w-80 md:shrink-0">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Total</p>
                    <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{formatCurrency(situacion.total)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Pagado</p>
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {situacion.pagado > 0 ? formatCurrency(situacion.pagado) : 'Nada'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">Saldo</p>
                    <p className={`text-sm font-bold ${situacion.saldo > 0 ? 'text-brand' : 'text-zinc-400'}`}>
                      {formatCurrency(situacion.saldo)}
                    </p>
                  </div>
                </div>

                {/* Motivo + acción */}
                {/* Sin ancho fijo: el botón toma lo que necesita y empuja a los montos,
                    en vez de quedar encima de ellos. */}
                <div className="flex flex-wrap items-center justify-between gap-2 md:shrink-0 md:flex-col md:items-end">
                  {situacion.motivo ? (
                    <span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                      {situacion.motivo === 'falta_sena'
                        ? `${situacion.esPagoTotal ? 'Falta el pago' : 'Falta la seña'} · ${formatCurrency(situacion.montoARecordar)}`
                        : `Falta el saldo · ${formatCurrency(situacion.montoARecordar)}`}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-zinc-400">
                      {situacion.estado === 'rechazado' ? 'Sin cobro' : 'Sin deuda'}
                    </span>
                  )}
                  {situacion.motivo && wa && (
                    <Button variant="whatsapp" size="sm" asChild>
                      <a
                        href={urlWhatsApp(wa, armarRecordatorioPago(orden, situacion, { alias: aliasTransferencia }))}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir WhatsApp con el recordatorio de pago"
                        className="whitespace-nowrap"
                      >
                        <WhatsappIcon />
                        Recordar por WhatsApp
                      </a>
                    </Button>
                  )}
                  {situacion.motivo && !wa && orden.clienteTelefono && (
                    <span className="text-[11px] text-zinc-400">Teléfono incompleto: escribile a mano</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
