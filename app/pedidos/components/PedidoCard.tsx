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
  Tag,
  Timer,
  Trash2,
} from 'lucide-react';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { formatCurrency } from '@/lib/format';
import { WhatsappButton } from '@/components/WhatsappButton';
import {
  formatDate,
  formatEstadoLabel,
  formatTime,
  generarMensajeWhatsApp,
  getCodigoDisplay,
  getEstadoBadgeClass,
  getEstadoIcon,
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
  const dynamicAction = (() => {
    if (estaListo) {
      const enProgreso = entregadoEnProgreso;
      return {
        label: enProgreso ? 'Entregando...' : 'Entregar pedido',
        icon: CheckCircle,
        action: () => handleMarcarEntregado(pedido),
        disabled: enProgreso,
        className: enProgreso
          ? 'bg-green-300 text-white cursor-wait'
          : 'bg-green-600 text-white hover:bg-green-700',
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
    <div
      className={`card-raise rounded-md border bg-white p-4 sm:p-5 dark:bg-zinc-900 ${isSelected ? 'border-brand/50 ring-1 ring-brand/30' : 'border-zinc-200 dark:border-zinc-800'
        }`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-1 items-start gap-3">
            {estaSeleccionable ? (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={(e) => togglePedidoSeleccion(pedido.id, e.target.checked)}
                className="mt-1 h-5 w-5 rounded-full border-2 border-brand/40 text-brand accent-brand focus:ring-brand"
              />
            ) : !readOnlyPedidos ? (
              <span className="mt-1 h-5 w-5" aria-hidden="true" />
            ) : null}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                  {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                </h3>
                <span className="rounded-md bg-zinc-100 px-2.5 py-1 font-mono text-sm font-medium tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {getCodigoDisplay(pedido, 'Sin código')}
                </span>
                {pedido.cliente?.telefono && (
                  <span className="text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
                    {pedido.cliente.telefono}
                  </span>
                )}
                {pedido.observaciones && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1 text-sm font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    <FileText className="h-3.5 w-3.5" />
                    {pedido.observaciones}
                  </span>
                )}
                {pedido.en_espera && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    En espera
                  </span>
                )}
                {pedido.en_salon && !estaEntregado && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                    En salón
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Tag className="h-4 w-4 text-brand" />
                  Tomó: {pedido.empleado_toma_pedido?.nombre ?? 'Sin registrar'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-brand" />
                  Entrega {formatDate(pedido.fecha_retiro)} | {formatTime(pedido.hora_retiro)}
                </span >
                {
                  pedido.empleado_entrega_pedido && (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle className="h-4 w-4 text-emerald-500" />
                      Entregó: {pedido.empleado_entrega_pedido.nombre}
                    </span>
                  )
                }
              </div >
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${getEstadoBadgeClass(
                    pedido.estado_pedido
                  )}`}
                >
                  {getEstadoIcon(pedido.estado_pedido)}
                  {formatEstadoLabel(estadoNormalizado, pedido.estado_pedido)}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${pedido.estado_pago === 'Pagado totalmente'
                    ? 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  {pedido.estado_pago}
                </span>
              </div>
            </div >
          </div >
          <div className="flex flex-col items-end gap-3">
            <div className="flex items-center gap-2">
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
            {!readOnlyPedidos && tieneTelefono ? (
              <WhatsappButton
                telefono={pedido.cliente?.telefono}
                mensaje={generarMensajeWhatsApp(pedido)}
              />
            ) : (
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-red-500">
                <Phone className="h-4 w-4" />
                Sin teléfono
              </span>
            )}
          </div>
        </div >

        <div className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/30">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>Detalle</span>
              <span className="tabular-nums">{totalSandwiches} {totalSandwiches === 1 ? 'unidad' : 'unidades'}</span>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {pedido.sandwiches?.length ? (
                pedido.sandwiches.map((sandwich) => (
                  <div
                    key={sandwich.id}
                    className="flex items-center justify-between py-1.5 text-sm"
                  >
                    <span className="font-medium text-zinc-700 dark:text-zinc-200">
                      <span className="tabular-nums">{sandwich.cantidad}x</span> {sandwich.variedad ?? 'Sandwich'}
                    </span>
                    {sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' && (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Pan {sandwich.tipo_pan}
                      </span>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin ítems cargados.</p>
              )}
            </div>
          </div>
          <div className="flex flex-col">
            <div className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
              <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Pagos
              </h4>
              <div className="mt-3 space-y-2 text-sm text-zinc-700 dark:text-zinc-200">
                <div className="flex items-center justify-between">
                  <span>Total</span>
                  <span className="font-semibold">
                    {formatCurrency(Number(pedido.precio_total ?? 0))}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    Seña {pedido.medio_pago_sena ? `(${pedido.medio_pago_sena})` : ''}
                  </span>
                  <span className="font-semibold text-brand">
                    {formatCurrency(Number(pedido.sena ?? 0))}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Saldo</span>
                  <span
                    className={`font-semibold ${saldoPagado ? 'text-emerald-600' : 'text-red-600'
                      }`}
                  >
                    {formatCurrency(saldoPendiente)}
                  </span>
                </div>
                {pedido.medio_pago_saldo && (
                  <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                    Medio saldo: {pedido.medio_pago_saldo}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 border-t border-brand/10 pt-3">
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
              className="btn-warning btn-sm inline-flex items-center gap-2 border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-900/40"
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
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${dynamicAction.disabled ? 'cursor-not-allowed opacity-60' : ''
                } ${dynamicAction.className}`}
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
              className={`btn-warning btn-sm inline-flex items-center gap-2 ${reversionEnProgreso ? 'cursor-not-allowed opacity-60' : ''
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
        </div>
      </div >
    </div >
  );
}

export default memo(PedidoCard);
