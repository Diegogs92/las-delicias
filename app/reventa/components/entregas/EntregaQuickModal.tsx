'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpDown, X } from 'lucide-react';
import { formatCurrency, formatNumberInput, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import { buildReventaEntregaPdfHtml } from '@/lib/reventa/entregaPdf';

interface EntregaQuickModalProps {
  isOpen: boolean;
  onClose: () => void;
  clienteNombre: string;
  esClienteEspecial?: boolean;
  totalPedido: number;
  saldoPrevio: number;
  entregaModo: 'local' | 'cadete';
  cadeteId?: string;
  pedidoId?: string | null;
  pedidoReventa?: number | null;
  fecha: string;
  onFechaChange: (value: string) => void;
  items: Array<{ producto_id: string; cantidad: number | string | ''; precio: number }>;
  productos: Array<{ id: string; nombre: string; precio: number }>;
  loadingPedido: boolean;
  pedidoEncontrado: boolean;
  pedidoEntregado: boolean;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onUpdateItem: (index: number, field: 'producto_id' | 'cantidad', value: string) => void;
  onRevertirEntrega?: () => void;
  onConfirmar: (params: {
    montoPagado: number;
    cadeteId: string;
    nota?: string;
    entregaModo: 'local' | 'cadete';
    fecha: string;
    items: Array<{ producto_id: string; cantidad: number; precioUnitario: number }>;
  }) => Promise<void>;
}

const KILO_PATTERN = /\b(kg|kilo|kilos)\b/i;

export function EntregaQuickModal({
  isOpen,
  onClose,
  clienteNombre,
  esClienteEspecial = false,
  totalPedido,
  saldoPrevio: _saldoPrevio,
  entregaModo,
  cadeteId = '',
  pedidoId,
  pedidoReventa,
  fecha,
  onFechaChange,
  items,
  productos,
  loadingPedido,
  pedidoEncontrado,
  pedidoEntregado,
  onAddItem,
  onRemoveItem,
  onUpdateItem,
  onRevertirEntrega,
  onConfirmar,
}: EntregaQuickModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [confirmRevertOpen, setConfirmRevertOpen] = useState(false);
  const mostrarPrecios = !esClienteEspecial;
  const esEntregaCadete = entregaModo === 'cadete';
  const confirmLabel = esEntregaCadete ? 'Enviar pedido' : 'Crear pedido del día';
  const submittingLabel = esEntregaCadete ? 'Enviando...' : 'Registrando...';

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const handleConfirmar = async () => {
    const monto = 0;

    if (!pedidoEncontrado || pedidoEntregado) {
      return;
    }
    if (esEntregaCadete && !cadeteId) {
      return;
    }

    const cleanItems = items
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
        precioUnitario: Number(item.precio ?? 0),
      }));

    if (!cleanItems.length) {
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmar({
        montoPagado: monto,
        cadeteId,
        nota: '',
        entregaModo,
        fecha,
        items: cleanItems,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleImprimirPedido = () => {
    if (!pedidoEncontrado || pedidoEntregado) {
      return;
    }

    const detalleItems = items
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => {
        const producto = productos.find((prod) => prod.id === item.producto_id);
        return {
          nombre: producto?.nombre ?? 'Producto',
          cantidad: Number(item.cantidad),
          precioUnitario: Number(producto?.precio ?? 0),
        };
      });

    if (!detalleItems.length) {
      return;
    }

    const html = buildReventaEntregaPdfHtml({
      pedidoId,
      pedidoReventa,
      fecha,
      clienteNombre,
      items: detalleItems,
    });
    const ventanaImpresion = window.open('', '_blank');
    if (ventanaImpresion) {
      ventanaImpresion.document.write(html);
      ventanaImpresion.document.close();
    }
  };

  if (!isOpen || !portalReady) return null;

  return createPortal(
    <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-6xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-primary-dark dark:text-dark-text">
            Entrega - {clienteNombre}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
                Fecha del pedido
              </label>
              <input
                type="date"
                className="input-field w-full"
                value={fecha}
                onChange={(e) => onFechaChange(e.target.value)}
              />
            </div>

            {loadingPedido ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando pedido...</p>
            ) : !pedidoEncontrado ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                No hay pedido para esa fecha.
              </p>
            ) : pedidoEntregado ? (
              <div className="space-y-2 text-sm text-amber-700 dark:text-amber-300">
                <p>El pedido ya fue entregado. Reverti la entrega para volver a cargarlo.</p>
                {onRevertirEntrega && !confirmRevertOpen && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700"
                    onClick={() => setConfirmRevertOpen(true)}
                  >
                    <ArrowUpDown className="h-4 w-4" />
                    Revertir entrega
                  </button>
                )}
                {onRevertirEntrega && confirmRevertOpen && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                    <p className="text-sm font-semibold">Confirmar revertir entrega</p>
                    <p className="mt-1 text-xs">Esto desmarca el pedido como entregado.</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="btn-secondary text-xs" onClick={() => setConfirmRevertOpen(false)}>
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700"
                        onClick={() => {
                          setConfirmRevertOpen(false);
                          onRevertirEntrega();
                        }}
                      >
                        <ArrowUpDown className="h-4 w-4" />
                        Revertir entrega
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Productos
                  </p>
                  <button
                    type="button"
                    className="btn-secondary text-xs border-primary/30 hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                    onClick={onAddItem}
                    disabled={pedidoEntregado}
                  >
                    Agregar producto
                  </button>
                </div>
                <div className="max-h-[360px] overflow-y-auto rounded-lg border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-3 py-2 font-semibold">Producto</th>
                        <th className="px-3 py-2 font-semibold">Cantidad</th>
                        {mostrarPrecios && (
                          <>
                            <th className="px-3 py-2 font-semibold">Precio</th>
                            <th className="px-3 py-2 font-semibold">Subtotal</th>
                          </>
                        )}
                        <th className="px-3 py-2 font-semibold text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td className="px-3 py-2 text-primary-dark/70 dark:text-dark-text-secondary" colSpan={mostrarPrecios ? 5 : 3}>
                            Sin productos cargados.
                          </td>
                        </tr>
                      ) : (
                        items.map((item, index) => {
                          const producto = productos.find((p) => p.id === item.producto_id);
                          const permiteDecimal = Boolean(producto?.nombre && KILO_PATTERN.test(producto.nombre));
                          const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
                          const subtotal = (producto ? Number(producto.precio ?? 0) : 0) * cantidad;
                          return (
                            <tr key={`${item.producto_id}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                              <td className="px-3 py-2">
                                <select
                                  className="input-field"
                                  value={item.producto_id}
                                  onChange={(e) => onUpdateItem(index, 'producto_id', e.target.value)}
                                  disabled={pedidoEntregado}
                                >
                                  <option value="">Selecciona producto</option>
                                  {productos.map((prod) => (
                                    <option key={prod.id} value={prod.id}>
                                      {prod.nombre}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  inputMode={permiteDecimal ? 'decimal' : 'numeric'}
                                  pattern={permiteDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
                                  className="input-field"
                                  value={
                                    item.cantidad === ''
                                      ? ''
                                      : permiteDecimal
                                        ? String(item.cantidad)
                                        : formatNumberInput(item.cantidad)
                                  }
                                  onChange={(e) =>
                                    onUpdateItem(
                                      index,
                                      'cantidad',
                                      permiteDecimal
                                        ? stripNonDigitsAllowDecimal(e.target.value)
                                        : stripNonDigits(e.target.value)
                                    )
                                  }
                                  disabled={pedidoEntregado}
                                />
                              </td>
                              {mostrarPrecios && (
                                <>
                                  <td className="px-3 py-2 text-primary-dark dark:text-white">
                                    {formatCurrency(producto?.precio ?? 0)}
                                  </td>
                                  <td className="px-3 py-2 text-primary-dark dark:text-white">
                                    {formatCurrency(subtotal)}
                                  </td>
                                </>
                              )}
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  className="btn-secondary text-xs border-amber-200 hover:bg-amber-50 hover:text-amber-700 dark:border-amber-900/40 dark:hover:bg-amber-900/30 dark:hover:text-amber-100"
                                  onClick={() => onRemoveItem(index)}
                                  disabled={pedidoEntregado}
                                >
                                  Quitar
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {pedidoEncontrado && !loadingPedido && (
              <div className="rounded-md border border-primary/15 bg-primary/5 p-3 text-sm dark:border-dark-border dark:bg-dark-bg">
                <div className="flex items-center justify-between">
                  <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido del día:</span>
                  <span className="font-semibold text-primary-dark dark:text-dark-text">
                    {formatCurrency(totalPedido)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                className="btn-secondary hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                onClick={handleImprimirPedido}
                disabled={loadingPedido || !pedidoEncontrado || pedidoEntregado}
              >
                Imprimir pedido
              </button>
              <button
                type="button"
                className="btn-secondary hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary hover:shadow-md hover:shadow-primary/30 hover:-translate-y-px active:translate-y-0"
                onClick={() => void handleConfirmar()}
                disabled={
                  submitting ||
                  !pedidoEncontrado ||
                  loadingPedido ||
                  pedidoEntregado
                }
              >
                {submitting ? submittingLabel : confirmLabel}
              </button>
            </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
