import { memo } from 'react';
import type { Pedido } from '@/types/database';
import {
  ArrowUpDown,
  Calendar,
  CheckCircle,
  ClipboardCheck,
  DollarSign,
  Edit,
  FileText,
  Phone,
  Timer,
  Trash2,
} from 'lucide-react';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { estadoEntrega } from '@/lib/pedidos/entrega';
import { formatCurrency } from '@/lib/format';
import { WhatsappButton } from '@/components/WhatsappButton';
import {
  formatDate,
  formatEstadoLabel,
  formatTime,
  generarMensajeWhatsApp,
  getCodigoDisplay,
  BADGE_PASTEL,
  getEstadoBadgeClass,
  getEstadoIcon,
  getEstadoPagoBadgeClass,
} from './pedidoPresentacion';

interface PedidoCardProps {
  pedido: Pedido;
  /** El id está en la selección (solo cuenta si el pedido es seleccionable). */
  seleccionado: boolean;
  entregadoEnProgreso: boolean;
  reversionEnProgreso: boolean;
  readOnlyPedidos: boolean;
  isAdmin: boolean;
  isDeveloper: boolean;
  // Todos los callbacks tienen que ser estables (useCallback) para que el memo sirva.
  togglePedidoSeleccion: (pedidoId: string, checked: boolean) => void;
  handleEditarPedido: (pedido: Pedido) => void;
  handleDelete: (id: string) => void;
  handleSolicitarPagoSaldo: (pedido: Pedido) => void;
  handleToggleEspera: (pedido: Pedido) => void;
  handleMarcarEntregado: (pedido: Pedido) => void;
  handleRevertirEntrega: (pedido: Pedido) => void;
  handleVerPdf: (pedido: Pedido) => void;
}

/** Tarjeta de un pedido en la lista de Sanguchitos. Memoizada: solo se repinta si cambian sus props. */
function PedidoCard({
  pedido,
  seleccionado,
  entregadoEnProgreso,
  reversionEnProgreso,
  readOnlyPedidos,
  isAdmin,
  isDeveloper,
  togglePedidoSeleccion,
  handleEditarPedido,
  handleDelete,
  handleSolicitarPagoSaldo,
  handleToggleEspera,
  handleMarcarEntregado,
  handleRevertirEntrega,
  handleVerPdf,
}: PedidoCardProps) {
  const telefonoLimpio = pedido.cliente?.telefono
    ? pedido.cliente.telefono.replace(/\D/g, '')
    : '';
  // La URL de wa.me la arma `WhatsappButton`; acá sólo
  // interesa saber si hay teléfono para mostrarlo o no.
  const tieneTelefono = Boolean(telefonoLimpio);
  const estadoNormalizado = normalizeEstado(pedido.estado_pedido);
  const estaPendienteCocina = estadoNormalizado === 'pendiente de cocina';
  const estaEnPreparacion = estadoNormalizado === 'en preparacion';
  const estaListo = estadoNormalizado === 'listo para entregar';
  const estaEntregado = estadoNormalizado === 'entregado';
  const estaCancelado = estadoNormalizado === 'cancelado';
  const estaPagadoTotalmente = pedido.estado_pago === 'Pagado totalmente';
  const estaSeleccionable = estaPendienteCocina || estaEnPreparacion || estaListo;
  // Solo puede estar en espera si está pagado totalmente y NO está entregado ni cancelado
  const puedeEstarEnEspera = estaPagadoTotalmente && !estaEntregado && !estaCancelado;
  const puedeRevertirEntrega = (isAdmin || isDeveloper) && estaEntregado;
  // Se entrega directo desde cualquier estado abierto (lib/pedidos/entrega):
  // listo, o pagado aunque siga en cocina.
  const puedeEntregarDirecto = estaListo || estadoEntrega(pedido).ok;
  const dynamicAction = (() => {
    if (puedeEntregarDirecto) {
      const enProgreso = entregadoEnProgreso;
      return {
        label: enProgreso ? 'Entregando...' : 'Entregar pedido',
        icon: CheckCircle,
        action: () => handleMarcarEntregado(pedido),
        disabled: enProgreso,
        className: enProgreso
          ? 'btn-success cursor-wait opacity-70'
          : 'btn-success',
      };
    }

    if (estaEntregado) {
      return {
        label: 'Ver comanda',
        icon: FileText,
        action: () => handleVerPdf(pedido),
        disabled: false,
        className: 'bg-zinc-500 text-white hover:bg-zinc-600',
      };
    }

    // Si no está pendiente de cocina, significa que ya fue impreso → mostrar Ver PDF
    if (!estaPendienteCocina) {
      return {
        label: 'Ver comanda',
        icon: FileText,
        action: () => handleVerPdf(pedido),
        disabled: false,
        className: 'bg-zinc-500 text-white hover:bg-zinc-600',
      };
    }

    // Si está pendiente de cocina, no mostrar ningún botón de acción
    return {
      label: '',
      icon: ClipboardCheck,
      action: undefined,
      disabled: true,
      className: 'hidden',
    };
  })();

  const isSelected = estaSeleccionable && seleccionado;
  const tieneSaldoPendiente =
    !pedido.saldo_restante_pagado &&
    (Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)) > 0;
  const saldoPendiente = Math.max(
    0,
    Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)
  );
  const saldoPagado = Boolean(pedido.saldo_restante_pagado) || saldoPendiente <= 0;
  const totalSandwiches =
    pedido.sandwiches?.reduce(
      (acc, sandwich) => acc + Number(sandwich.cantidad ?? 0),
      0
    ) ?? 0;
  return (
    <article
      className={`card-raise rounded-xl border bg-card p-5 shadow-card sm:p-6 ${isSelected ? 'border-brand/50 ring-1 ring-brand/30' : 'border-card-border'
        }`}
    >
      <div className="flex flex-col gap-4">
        {/* Encabezado: lo que se busca de un vistazo. Cliente, cuándo se
            entrega y cuánto falta cobrar; el resto va en gris suave. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            {estaSeleccionable ? (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={(e) => togglePedidoSeleccion(pedido.id, e.target.checked)}
                aria-label={`Seleccionar pedido de ${pedido.cliente?.apellido_nombre || 'cliente'}`}
                className="mt-1.5 h-5 w-5 shrink-0 rounded border-zinc-300 accent-brand focus:ring-brand"
              />
            ) : !readOnlyPedidos ? (
              <span className="mt-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
            ) : null}
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">
                  {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                </h3>
                <span className="font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                  {getCodigoDisplay(pedido, 'Sin código')}
                </span>
                {pedido.cliente?.telefono && (
                  <span className="text-sm tabular-nums text-zinc-400 dark:text-zinc-500">
                    {pedido.cliente.telefono}
                  </span>
                )}
              </div>
              <p className="inline-flex items-center gap-1.5 text-base font-medium text-zinc-800 dark:text-zinc-100">
                <Calendar className="h-4 w-4 text-brand" aria-hidden="true" />
                Entrega {formatDate(pedido.fecha_retiro)} · {formatTime(pedido.hora_retiro)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${getEstadoBadgeClass(
                    pedido.estado_pedido
                  )}`}
                >
                  {getEstadoIcon(pedido.estado_pedido)}
                  {formatEstadoLabel(estadoNormalizado, pedido.estado_pedido)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${getEstadoPagoBadgeClass(
                    pedido.estado_pago
                  )}`}
                >
                  <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                  {pedido.estado_pago}
                </span>
                {pedido.en_espera && (
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${BADGE_PASTEL.amber}`}>
                    En espera
                  </span>
                )}
                {pedido.en_salon && !estaEntregado && (
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${BADGE_PASTEL.sky}`}>
                    En salón
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-row-reverse items-start justify-between gap-3 sm:flex-col sm:items-end">
            <div className="flex items-center gap-1">
              {!readOnlyPedidos && (
                <button
                  type="button"
                  onClick={() => handleEditarPedido(pedido)}
                  disabled={estaEntregado}
                  className={`btn-icon btn-icon-sm btn-icon-ghost ${estaEntregado
                    ? 'cursor-not-allowed opacity-40'
                    : ''
                    }`}
                  title="Editar pedido"
                  aria-label="Editar pedido"
                >
                  <Edit className="h-4 w-4" />
                </button>
              )}
              {!readOnlyPedidos && isAdmin && (
                <button
                  type="button"
                  onClick={() => handleDelete(pedido.id)}
                  className="btn-icon btn-icon-sm btn-icon-danger"
                  title="Eliminar pedido"
                  aria-label="Eliminar pedido"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="text-left sm:text-right">
              {saldoPagado ? (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Total pagado</p>
                  <p className="text-lg font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatCurrency(Number(pedido.precio_total ?? 0))}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Falta cobrar</p>
                  <p className="text-xl font-semibold tabular-nums text-red-700 dark:text-red-300">
                    {formatCurrency(saldoPendiente)}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Detalle y pagos: en gris suave, sin cajas dentro de la card. */}
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-lg bg-zinc-50 px-4 py-3 dark:bg-zinc-800/40">
            <div className="mb-1 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Detalle</span>
              <span className="tabular-nums">{totalSandwiches} {totalSandwiches === 1 ? 'unidad' : 'unidades'}</span>
            </div>
            <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-700/60">
              {pedido.sandwiches?.length ? (
                pedido.sandwiches.map((sandwich) => (
                  <li
                    key={sandwich.id}
                    className="flex items-center justify-between gap-3 py-1.5 text-sm"
                  >
                    <span className="text-zinc-700 dark:text-zinc-200">
                      <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{sandwich.cantidad}×</span> {sandwich.variedad ?? 'Sandwich'}
                    </span>
                    {sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' && (
                      <span className="shrink-0 text-xs text-zinc-400 dark:text-zinc-500">
                        {sandwich.tipo_pan}
                      </span>
                    )}
                  </li>
                ))
              ) : (
                <li className="py-1.5 text-sm text-zinc-500 dark:text-zinc-400">Sin ítems cargados.</li>
              )}
            </ul>
          </div>
          <dl className="space-y-2 self-start text-sm text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center justify-between gap-3">
              <dt>Total</dt>
              <dd className="tabular-nums text-zinc-700 dark:text-zinc-200">
                {formatCurrency(Number(pedido.precio_total ?? 0))}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Seña {pedido.medio_pago_sena ? `(${pedido.medio_pago_sena})` : ''}</dt>
              <dd className="tabular-nums text-zinc-700 dark:text-zinc-200">
                {formatCurrency(Number(pedido.sena ?? 0))}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Saldo</dt>
              <dd
                className={`tabular-nums font-medium ${saldoPagado ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-300'
                  }`}
              >
                {saldoPagado ? 'Pagado' : formatCurrency(saldoPendiente)}
              </dd>
            </div>
            {pedido.medio_pago_saldo && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <dt>Medio saldo</dt>
                <dd>{pedido.medio_pago_saldo}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-1 text-xs">
              <dt>Tomó</dt>
              <dd>{pedido.empleado_toma_pedido?.nombre ?? 'Sin registrar'}</dd>
            </div>
            {pedido.empleado_entrega_pedido && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <dt>Entregó</dt>
                <dd>{pedido.empleado_entrega_pedido.nombre}</dd>
              </div>
            )}
          </dl>
        </div>

        {pedido.observaciones && (
          <p className="flex items-start gap-2 text-sm text-zinc-600 dark:text-zinc-300">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
            {pedido.observaciones}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          {!readOnlyPedidos && pedido.estado_pago !== 'Pagado totalmente' && (
            <button
              type="button"
              onClick={() => handleSolicitarPagoSaldo(pedido)}
              className="btn-warning btn-sm inline-flex items-center gap-2"
              title="Completar pago del saldo pendiente"
            >
              <DollarSign className="h-4 w-4" />
              Completar pago
            </button>
          )}
          {!readOnlyPedidos && puedeEstarEnEspera && !pedido.en_espera && (
            <button
              type="button"
              onClick={() => handleToggleEspera(pedido)}
              className="btn-secondary btn-sm inline-flex items-center gap-2"
              title="Cliente llegó antes - Marcar en espera"
            >
              <Timer className="h-4 w-4" />
              Poner en espera
            </button>
          )}
          {!readOnlyPedidos && dynamicAction.action && dynamicAction.label && dynamicAction.label !== 'Ver comanda' && (
            <button
              type="button"
              onClick={() => dynamicAction.action?.()}
              disabled={dynamicAction.disabled}
              className={`btn-sm inline-flex items-center gap-2 ${dynamicAction.className}`}
            >
              <dynamicAction.icon className="h-4 w-4" />
              {dynamicAction.label}
            </button>
          )}
          {!readOnlyPedidos && puedeRevertirEntrega && (
            <button
              type="button"
              onClick={() => handleRevertirEntrega(pedido)}
              disabled={reversionEnProgreso}
              className={`btn-ghost btn-sm inline-flex items-center gap-2 ${reversionEnProgreso ? 'cursor-not-allowed opacity-60' : ''
                }`}
            >
              <ArrowUpDown className="h-4 w-4" />
              {reversionEnProgreso ? 'Revirtiendo...' : 'Revertir entrega'}
            </button>
          )}
          {!estaPendienteCocina && (
            <button
              type="button"
              onClick={() => handleVerPdf(pedido)}
              className="btn-secondary btn-sm inline-flex items-center gap-2"
            >
              <FileText className="h-4 w-4" />
              Ver comanda
            </button>
          )}
          {!readOnlyPedidos && tieneTelefono ? (
            <span className="ml-auto">
              <WhatsappButton
                telefono={pedido.cliente?.telefono}
                mensaje={generarMensajeWhatsApp(pedido)}
              />
            </span>
          ) : (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
              <Phone className="h-4 w-4" aria-hidden="true" />
              Sin teléfono
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/** Esqueleto con la forma de la tarjeta de pedido, mientras carga la lista. */
export function PedidoCardSkeleton() {
  return (
    <div
      className="rounded-xl border border-card-border bg-card p-5 shadow-card sm:p-6"
      aria-hidden="true"
    >
      <div className="flex animate-pulse flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-1 items-start gap-3">
            <div className="mt-1.5 h-5 w-5 rounded bg-zinc-100 dark:bg-zinc-800" />
            <div className="flex-1 space-y-2.5">
              <div className="h-6 w-56 max-w-full rounded-md bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-4 w-40 rounded-md bg-zinc-100 dark:bg-zinc-800" />
              <div className="flex gap-1.5">
                <div className="h-5 w-28 rounded-md bg-zinc-100 dark:bg-zinc-800" />
                <div className="h-5 w-20 rounded-md bg-zinc-100 dark:bg-zinc-800" />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="ml-auto h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-6 w-28 rounded-md bg-zinc-100 dark:bg-zinc-800" />
          </div>
        </div>
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="h-28 rounded-lg bg-zinc-50 dark:bg-zinc-800/40" />
          <div className="space-y-2.5">
            <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-4 w-2/3 rounded bg-zinc-100 dark:bg-zinc-800" />
          </div>
        </div>
        <div className="flex gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <div className="h-9 w-32 rounded-full bg-zinc-100 dark:bg-zinc-800" />
          <div className="ml-auto h-9 w-28 rounded-full bg-zinc-100 dark:bg-zinc-800" />
        </div>
      </div>
    </div>
  );
}

export default memo(PedidoCard);
