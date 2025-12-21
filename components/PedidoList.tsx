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
    <div className="space-y-6">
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
              ? `Retiro: ${formatDate(pedido.fecha_retiro)}${
                  pedido.hora_retiro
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
                      ? "bg-green-300 text-white cursor-wait"
                      : "bg-green-600 text-white hover:bg-green-700",
                  };
                }

                if (estadoEntregado) {
                  return {
                    label: "Entregado",
                    icon: CheckCircle,
                    action: undefined,
                    disabled: true,
                    className: "bg-green-500 text-white cursor-default",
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
                      ? "bg-blue-300 text-white cursor-not-allowed"
                      : "bg-blue-600 text-white hover:bg-blue-700",
                  };
                }

                return {
                  label: "Listo para entregar",
                  icon: ClipboardCheck,
                  action: undefined,
                  disabled: true,
                  className: "bg-blue-300 text-white cursor-not-allowed",
                };
              })()
            : null;

        const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];

        return (
          <div key={pedido.id} className="card hover:shadow-xl transition-shadow">
            <div className="flex justify-between items-start mb-6 gap-3">
              <div className="flex items-start gap-3">
                {puedeSeleccionar && (
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 text-primary border-primary-darker rounded focus:ring-primary disabled:opacity-40 disabled:cursor-not-allowed"
                    checked={isSelected}
                    disabled={seleccionDeshabilitada}
                    onChange={(event) => onToggleSelect?.(pedido.id, event.target.checked)}
                    title={
                      seleccionDeshabilitada && pedido.estado_pedido
                        ? `No disponible: pedido ${pedido.estado_pedido.toLowerCase()}`
                        : "Seleccionar pedido"
                    }
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-bold text-primary-dark dark:text-primary-dark-light">
                      {pedido.cliente?.apellido_nombre || "Cliente desconocido"}
                    </h3>
                    {pedido.codigo && (
                      <span className="text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary bg-primary-light/40 px-2 py-1 rounded-full">
                        {pedido.codigo}
                      </span>
                    )}
                    <span
                      className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-full transition-all ${
                        estadoEntregado
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                          : estadoCancelado
                          ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                          : estadoPendiente || estadoSenado
                          ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300"
                          : estadoEnPreparacion
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 animate-pulse"
                          : estadoListo
                          ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 shadow-lg shadow-purple-200/50 dark:shadow-purple-900/30"
                          : "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-300"
                      }`}
                    >
                      <EstadoIcon className="w-3.5 h-3.5" />
                      {pedido.estado_pedido}
                    </span>
                    <span
                      className={`text-xs font-semibold uppercase tracking-wide px-2 py-1 rounded-full ${
                        pedido.estado_pago === 'Pagado totalmente'
                          ? "bg-green-100 text-green-700"
                          : "bg-orange-100 text-orange-700"
                      }`}
                    >
                      {pedido.estado_pago}
                    </span>
                  </div>
                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    Registrado el {new Date(pedido.created_at).toLocaleString("es-AR")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {pedido.cliente?.telefono && (
                  <a
                    href={`tel:${pedido.cliente.telefono}`}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-primary-light text-primary-dark rounded-lg hover:bg-primary hover:text-white hover:shadow-md hover:scale-105 active:scale-95 transition-all duration-200"
                  >
                    <Phone className="w-4 h-4" />
                    Llamar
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
                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 hover:shadow-lg hover:scale-105 active:scale-95 transition-all duration-200"
                  >
                    <Send className="w-4 h-4" />
                    WhatsApp
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div>
                <h4 className="font-semibold text-primary-dark dark:text-dark-text mb-2">Detalles del retiro</h4>
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">
                  <span className="font-medium">Fecha:</span> {formatDate(pedido.fecha_retiro)}
                </p>
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">
                <span className="font-medium">Hora:</span>{" "}
                {formatHoraRetiroDisplay(pedido.hora_retiro) || "Sin horario"}
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-primary-dark dark:text-dark-text mb-2">Pago de seña</h4>
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">
                  <span className="font-medium">Fecha:</span> {formatDate(pedido.fecha_pago_sena)}
                </p>
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">
                  <span className="font-medium">Medio:</span> {pedido.medio_pago_sena}
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-primary-dark dark:text-dark-text mb-2">Resumen</h4>
                <div className="text-sm text-primary-dark dark:text-dark-text-secondary space-y-1">
                  <p>Total: {formatCurrency(total)}</p>
                  <p>Seña: {formatCurrency(sena)}</p>
                  <p>Saldo: {formatCurrency(saldo)}</p>
                </div>
              </div>
            </div>

            {sandwiches.length > 0 && (
              <div className="mt-6">
                <h4 className="font-semibold text-primary-dark dark:text-dark-text mb-2">Sandwiches</h4>
                <ul className="space-y-3">
                  {sandwiches.map((sandwich, index) => {
                    const precioUnitario = Number(sandwich.precio_unitario ?? 0);
                    const cantidad = Number(sandwich.cantidad ?? 0);
                    const subtotal = precioUnitario * cantidad;

                    return (
                      <li
                        key={`${pedido.id}-sandwich-${index}`}
                        className="rounded-lg border border-primary/30 bg-primary-light/20 p-3 dark:border-dark-border dark:bg-dark-hover"
                      >
                        <div className="text-sm text-primary-dark dark:text-dark-text">
                          <span className="font-medium">Variedad:</span> {sandwich.variedad}
                        </div>
                        {sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' && (
                          <div className="text-sm text-primary-dark dark:text-dark-text">
                            <span className="font-medium">Pan:</span> {sandwich.tipo_pan}
                          </div>
                        )}
                        <div className="text-sm text-primary-dark dark:text-dark-text">
                          <span className="font-medium">Cantidad:</span> {cantidad}
                        </div>
                        <div className="text-sm font-semibold text-primary dark:text-dark-accent">
                          {formatCurrency(precioUnitario)} c/u = {formatCurrency(subtotal)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3 justify-end pt-6 border-t border-primary-darker dark:border-dark-border">
              {dynamicAction && (
                <button
                  type="button"
                  onClick={dynamicAction.action}
                  disabled={dynamicAction.disabled}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none ${dynamicAction.className}`}
                >
                  <dynamicAction.icon className="w-4 h-4" />
                  {dynamicAction.label}
                </button>
              )}
              <button
                onClick={() => onEdit(pedido)}
                className="flex items-center justify-center p-2 h-9 w-9 bg-primary text-white rounded-full hover:bg-primary-dark hover:shadow-primary-lg hover:scale-110 active:scale-95 transition-all duration-200"
                aria-label="Editar pedido"
                title="Editar pedido"
              >
                <Edit className="w-4 h-4" />
              </button>
              {canDelete && (
                <button
                  onClick={() => onDelete(pedido.id)}
                  className="flex items-center justify-center p-2 h-9 w-9 bg-red-500 text-white rounded-full hover:bg-red-600 hover:shadow-lg hover:scale-110 active:scale-95 transition-all duration-200"
                  aria-label="Eliminar pedido"
                  title="Eliminar pedido"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
