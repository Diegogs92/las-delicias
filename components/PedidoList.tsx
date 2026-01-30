"use client";

import type { Pedido } from "@/types/database";
import { Edit, Trash2, Phone, CheckCircle, ClipboardCheck, Send, Clock, ChefHat, Bell, XCircle, Package } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { buildPedidoWhatsAppMessage, normalizeEstado } from "@/lib/pedidos/utils";
import { formatHoraRetiroDisplay } from "@/lib/pedidos/turnos";

interface PedidoListProps {
  pedidos: Pedido[];
  onEdit: (pedido: Pedido) => void;
  onDelete: (id: string) => void;
  canDelete?: boolean;
  selectable?: boolean;
  selectedIds?: string[];
  onToggleSelect?: (pedidoId: string, checked: boolean) => void;
  onMarkReady?: (pedido: Pedido) => void;
  onMarkEntregado?: (pedido: Pedido) => void;
  markingReadyId?: string | null;
  markingEntregadoId?: string | null;
}

const formatPhoneForWa = (telefono?: string) => {
  if (!telefono) return "";
  let digits = telefono.replace(/\D/g, "");
  if (!digits) return "";
  digits = digits.replace(/^0+/, "");
  if (!digits.startsWith("54")) {
    digits = `54${digits}`;
  }
  return digits;
};

const formatDate = (dateString?: string | null) => {
  if (!dateString) return "Sin fecha";
  return new Date(`${dateString}T00:00:00`).toLocaleDateString("es-AR");
};

export default function PedidoList({
  pedidos,
  onEdit,
  onDelete,
  canDelete = true,
  selectable = false,
  selectedIds = [],
  onToggleSelect,
  onMarkReady,
  onMarkEntregado,
  markingReadyId = null,
  markingEntregadoId = null,
}: PedidoListProps) {
  // Estado vacío
  if (pedidos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div className="rounded-full bg-primary/5 dark:bg-primary/10 p-8 mb-6 animate-fade-in">
          <Package className="w-24 h-24 text-primary/30 dark:text-primary/40" />
        </div>
        <h3 className="text-2xl font-semibold text-primary-dark/70 dark:text-dark-text mb-3">
          No hay pedidos aquí
        </h3>
        <p className="text-primary-dark/50 dark:text-dark-text-secondary max-w-md mb-8">
          Cuando se registren pedidos, aparecerán en esta sección para que puedas gestionarlos fácilmente.
        </p>
      </div>
    );
  }

  return (

    <div className="space-y-4">
      {pedidos.map((pedido) => {
        const telefonoWa = formatPhoneForWa(pedido.cliente?.telefono);
        const total = Number(pedido.precio_total ?? 0);
        const sena = Number(pedido.sena ?? 0);
        const saldo = Math.max(total - sena, 0);
        const mensajeWhatsApp =
          buildPedidoWhatsAppMessage(pedido) ??
          [
            `Hola ${pedido.cliente?.apellido_nombre?.trim() || "cliente"}, te recordamos tu pedido en Las Delicias.`,
            pedido.codigo ? `Código: ${pedido.codigo}.` : "",
            pedido.fecha_retiro
              ? `Retiro: ${formatDate(pedido.fecha_retiro)}${pedido.hora_retiro
                ? ` a las ${formatHoraRetiroDisplay(pedido.hora_retiro) || "horario a confirmar"}`
                : ""
              }.`
              : "",
            `Total: ${formatCurrency(total)}.`,
            sena > 0 ? `Seña registrada por ${formatCurrency(sena)}.` : "",
            saldo > 0 ? `Saldo pendiente: ${formatCurrency(saldo)}.` : "",
          ]
            .filter(Boolean)
            .join(" ");
        const puedeSeleccionar = selectable && typeof onToggleSelect === "function";
        const estadoActualNormalizado = normalizeEstado(pedido.estado_pedido);
        const estadosNoSeleccionables = new Set(["entregado"]);
        const seleccionDeshabilitada = !puedeSeleccionar || estadosNoSeleccionables.has(estadoActualNormalizado);
        const isSelected = puedeSeleccionar ? selectedIds.includes(pedido.id) : false;
        const estadoEnPreparacion = estadoActualNormalizado === "en preparacion";
        const estadoListo = estadoActualNormalizado === "listo para entregar";
        const estadoEntregado = estadoActualNormalizado === "entregado";
        const estadoPendiente = estadoActualNormalizado === "pendiente de cocina";
        const estadoCancelado = estadoActualNormalizado === "cancelado";
        const estadoSenado = estadoActualNormalizado === "señado";

        // Función para obtener el icono según el estado
        const getEstadoIcon = () => {
          if (estadoSenado) return Clock;
          if (estadoEnPreparacion) return ChefHat;
          if (estadoListo) return Bell;
          if (estadoEntregado) return CheckCircle;
          if (estadoCancelado) return XCircle;
          return Clock;
        };

        const EstadoIcon = getEstadoIcon();

        const dynamicAction =
          typeof onMarkReady === "function" || typeof onMarkEntregado === "function"
            ? (() => {
              if (estadoListo) {
                const isProcessing = markingEntregadoId === pedido.id;
                return {
                  label: isProcessing ? "Entregando..." : "Entregar",
                  icon: CheckCircle,
                  action: () => onMarkEntregado?.(pedido),
                  disabled: isProcessing,
                  className: isProcessing
                    ? "bg-green-100 text-green-700 cursor-wait border border-green-200"
                    : "bg-white text-green-700 border border-green-200 hover:bg-green-50 hover:border-green-300",
                };
              }

              if (estadoEntregado) {
                return {
                  label: "Entregado",
                  icon: CheckCircle,
                  action: undefined,
                  disabled: true,
                  className: "bg-green-50 text-green-600 border border-green-100 cursor-default",
                };
              }

              if (estadoEnPreparacion) {
                const isProcessing = markingReadyId === pedido.id;
                return {
                  label: isProcessing ? "Marcando..." : "Listo para entregar",
                  icon: ClipboardCheck,
                  action: () => onMarkReady?.(pedido),
                  disabled: isProcessing,
                  className: isProcessing
                    ? "bg-blue-100 text-blue-700 cursor-not-allowed border border-blue-200"
                    : "bg-white text-blue-700 border border-blue-200 hover:bg-blue-50 hover:border-blue-300",
                };
              }

              return {
                label: "Listo para entregar",
                icon: ClipboardCheck,
                action: undefined,
                disabled: true,
                className: "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed",
              };
            })()
            : null;

        const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];

        return (
          <div key={pedido.id} className="card group transition-all duration-200 hover:shadow-md hover:border-primary/20">
            <div className="flex justify-between items-start mb-6 gap-3">
              <div className="flex items-start gap-4">
                {puedeSeleccionar && (
                  <div className="pt-1">
                    <input
                      type="checkbox"
                      className="h-5 w-5 text-primary border-slate-300 rounded focus:ring-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      checked={isSelected}
                      disabled={seleccionDeshabilitada}
                      onChange={(event) => onToggleSelect?.(pedido.id, event.target.checked)}
                      title={
                        seleccionDeshabilitada && pedido.estado_pedido
                          ? `No disponible: pedido ${pedido.estado_pedido.toLowerCase()}`
                          : "Seleccionar pedido"
                      }
                    />
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      {pedido.cliente?.apellido_nombre || "Cliente desconocido"}
                    </h3>
                    {pedido.codigo && (
                      <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-nowrap dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                        {pedido.codigo}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide px-2.5 py-1 rounded-md border ${estadoEntregado
                        ? "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-900/30"
                        : estadoCancelado
                          ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-900/30"
                          : estadoPendiente || estadoSenado
                            ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-900/30"
                            : estadoEnPreparacion
                              ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-900/30"
                              : estadoListo
                                ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/20 dark:text-purple-300 dark:border-purple-900/30"
                                : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                        }`}
                    >
                      <EstadoIcon className="w-3.5 h-3.5" />
                      {pedido.estado_pedido}
                    </span>
                    <span
                      className={`text-xs font-semibold uppercase tracking-wide px-2.5 py-1 rounded-md border ${pedido.estado_pago === 'Pagado totalmente'
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-900/30"
                        : "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-300 dark:border-orange-900/30"
                        }`}
                    >
                      {pedido.estado_pago}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(pedido.created_at).toLocaleString("es-AR")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {pedido.cliente?.telefono && (
                  <a
                    href={`tel:${pedido.cliente.telefono}`}
                    className="flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 transition-all shadow-sm"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Llamar</span>
                  </a>
                )}
                {telefonoWa && (
                  <button
                    onClick={() => {
                      const baseUrl = `https://wa.me/${telefonoWa}`;
                      const url = mensajeWhatsApp
                        ? `${baseUrl}?text=${encodeURIComponent(mensajeWhatsApp)}`
                        : baseUrl;
                      window.open(url, "_blank");
                    }}
                    className="flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-green-200 text-green-700 rounded-lg hover:bg-green-50 hover:text-green-800 hover:border-green-300 transition-all shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6 p-4 bg-slate-50 rounded-lg dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Retiro</h4>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {formatDate(pedido.fecha_retiro)}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {formatHoraRetiroDisplay(pedido.hora_retiro) || "Sin horario"}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Seña</h4>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {pedido.fecha_pago_sena ? formatDate(pedido.fecha_pago_sena) : "-"}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {pedido.medio_pago_sena || "-"}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Resumen</h4>
                <div className="text-sm font-medium text-slate-900 dark:text-white space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-normal">Total:</span>
                    <span>{formatCurrency(total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-normal">Seña:</span>
                    <span>{formatCurrency(sena)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1 mt-1">
                    <span className="text-slate-500 font-normal">Saldo:</span>
                    <span className={saldo > 0 ? "text-orange-600" : "text-green-600"}>{formatCurrency(saldo)}</span>
                  </div>
                </div>
              </div>
            </div>

            {sandwiches.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                  <Package className="w-4 h-4 text-slate-400" />
                  Detalle del pedido
                </h4>
                <ul className="space-y-2">
                  {sandwiches.map((sandwich, index) => {
                    const precioUnitario = Number(sandwich.precio_unitario ?? 0);
                    const cantidad = Number(sandwich.cantidad ?? 0);
                    const subtotal = precioUnitario * cantidad;

                    return (
                      <li
                        key={`${pedido.id}-sandwich-${index}`}
                        className="flex items-center justify-between text-sm py-2 border-b border-slate-100 last:border-0 dark:border-slate-800"
                      >
                        <div className="flex gap-3">
                          <span className="font-bold text-slate-900 dark:text-white min-w-[20px]">{cantidad}x</span>
                          <div>
                            <span className="font-medium text-slate-700 dark:text-slate-300 block">{sandwich.variedad}</span>
                            {sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' && (
                              <span className="text-xs text-slate-500 block">{sandwich.tipo_pan}</span>
                            )}
                          </div>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-medium">
                          {formatCurrency(subtotal)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3 justify-end pt-5 mt-2 border-t border-slate-100 dark:border-slate-800">
              {dynamicAction && (
                <button
                  type="button"
                  onClick={dynamicAction.action}
                  disabled={dynamicAction.disabled}
                  className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${dynamicAction.className}`}
                >
                  <dynamicAction.icon className="w-4 h-4" />
                  {dynamicAction.label}
                </button>
              )}

              <div className="flex gap-2 pl-2 border-l border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => onEdit(pedido)}
                  className="flex items-center justify-center h-9 w-9 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                  aria-label="Editar pedido"
                  title="Editar pedido"
                >
                  <Edit className="w-4 h-4" />
                </button>
                {canDelete && (
                  <button
                    onClick={() => onDelete(pedido.id)}
                    className="flex items-center justify-center h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    aria-label="Eliminar pedido"
                    title="Eliminar pedido"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

