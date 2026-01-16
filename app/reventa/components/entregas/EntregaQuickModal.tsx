'use client';

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpDown, X } from 'lucide-react';
import { formatCurrency, formatNumberInput, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import { buildReventaEntregaPdfHtml } from '@/lib/reventa/entregaPdf';
import { calcularDiferenciaPago } from '../../lib/calculations';

interface EntregaQuickModalProps {
  isOpen: boolean;
  onClose: () => void;
  vista: 'pedido' | 'entrega';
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
  vista,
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
  const saldoPrevio = _saldoPrevio ?? 0;
  const [submitting, setSubmitting] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [confirmRevertOpen, setConfirmRevertOpen] = useState(false);
  const [montoPagado, setMontoPagado] = useState('');
  const [noPagaNada, setNoPagaNada] = useState(false);
  const mostrarPrecios = !esClienteEspecial;
  const esEntregaCadete = entregaModo === 'cadete';
  const esVistaEntrega = vista === 'entrega';
  const mostrarPago = esVistaEntrega && !esClienteEspecial && !esEntregaCadete;
  const confirmLabel = esVistaEntrega ? 'Confirmar Entrega' : 'Crear pedido del día';
  const submittingLabel = esEntregaCadete ? 'Enviando...' : 'Registrando...';

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !esVistaEntrega) return;
    setMontoPagado('');
    setNoPagaNada(false);
  }, [isOpen, esVistaEntrega]);

  // Atajo de teclado: ENTER para pago exacto
  useEffect(() => {
    if (!isOpen || !mostrarPago || submitting) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        // Solo activar si no hay un input enfocado
        const activeElement = document.activeElement;
        if (activeElement?.tagName === 'INPUT' || activeElement?.tagName === 'TEXTAREA') {
          return;
        }

        e.preventDefault();
        setMontoPagado(String(totalEsperado));
        setNoPagaNada(false);
        setTimeout(() => {
          void handleConfirmar();
        }, 300);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, mostrarPago, submitting, totalEsperado, handleConfirmar]);

  const totalEsperado = totalPedido - saldoPrevio;

  const pagoPreview = useMemo(() => {
    if (!mostrarPago) return null;
    const monto = Number(montoPagado);
    if (noPagaNada) {
      return calcularDiferenciaPago(0, totalEsperado);
    }
    if (!Number.isFinite(monto) || monto <= 0) {
      return null;
    }

    return calcularDiferenciaPago(monto, totalEsperado);
  }, [mostrarPago, montoPagado, noPagaNada, totalEsperado]);

  const handleConfirmar = async () => {
    const monto = mostrarPago ? Number(montoPagado) : 0;
    if (mostrarPago) {
      const montoValido = Number.isFinite(monto) && (noPagaNada || monto > 0);
      if (!montoValido) {
        return;
      }
    }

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
      saldoAnterior: esVistaEntrega ? saldoPrevio : 0,
      includeSaldo: esVistaEntrega,
      showPrices: esVistaEntrega,
      showTotal: esVistaEntrega,
      items: detalleItems,
    });
    const ventanaImpresion = window.open('', '_blank');
    if (ventanaImpresion) {
      ventanaImpresion.document.write(html);
      ventanaImpresion.document.close();
    }
  };

  const resumenPedido = pedidoEncontrado && !loadingPedido ? (
    <div className="rounded-md border border-primary/15 bg-primary/5 p-3 text-sm dark:border-dark-border dark:bg-dark-bg">
      <div className="flex items-center justify-between">
        <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido del dia:</span>
        <span className="font-semibold text-primary-dark dark:text-dark-text">
          {formatCurrency(totalPedido)}
        </span>
      </div>
    </div>
  ) : null;

  const resumenEntrega = (
    <div className="space-y-2 rounded-md border border-primary/15 bg-primary/5 p-3 text-sm dark:border-dark-border dark:bg-dark-bg">
      <div className="flex items-center justify-between">
        <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido del dia:</span>
        <span className="font-semibold text-primary-dark dark:text-dark-text">
          {formatCurrency(totalPedido)}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-primary-dark/70 dark:text-dark-text/70">
          {saldoPrevio > 0 ? 'Saldo a favor:' : 'Deuda anterior:'}
        </span>
        <span
          className={`font-semibold ${
            saldoPrevio > 0
              ? 'text-green-600 dark:text-green-400'
              : 'text-red-600 dark:text-red-400'
          }`}
        >
          {saldoPrevio > 0 ? '-' : ''}
          {formatCurrency(Math.abs(saldoPrevio))}
        </span>
      </div>
      <div className="border-t border-primary/20 pt-2 dark:border-dark-border">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-primary-dark dark:text-dark-text">Total a cobrar:</span>
          <span className="text-lg font-bold text-primary dark:text-primary-light">
            {formatCurrency(totalEsperado)}
          </span>
        </div>
      </div>
    </div>
  );

  const contenidoPedido = (
    <>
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
            {!esVistaEntrega && (
              <button
                type="button"
                className="btn-secondary text-xs border-primary/30 hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                onClick={onAddItem}
                disabled={pedidoEntregado}
              >
                Agregar producto
              </button>
            )}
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
                  {!esVistaEntrega && <th className="px-3 py-2 font-semibold text-right">Acciones</th>}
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
                          {esVistaEntrega ? (
                            <span className="text-primary-dark dark:text-white">{producto?.nombre ?? 'Producto'}</span>
                          ) : (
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
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {esVistaEntrega ? (
                            <span className="text-primary-dark dark:text-white">
                              {item.cantidad === ''
                                ? ''
                                : permiteDecimal
                                  ? String(item.cantidad)
                                  : formatNumberInput(item.cantidad)}
                            </span>
                          ) : (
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
                          )}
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
                        {!esVistaEntrega && (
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
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );

  if (!isOpen || !portalReady) return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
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

        {esVistaEntrega ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="space-y-4">{contenidoPedido}</div>
            <div className="space-y-4">
              {pedidoEncontrado && !loadingPedido ? resumenEntrega : null}
              {mostrarPago && pedidoEncontrado && !loadingPedido && (
                <>
                  {/* Botón grande "Pagó exacto" */}
                  <button
                    type="button"
                    onClick={() => {
                      setMontoPagado(String(totalEsperado));
                      setNoPagaNada(false);
                      // Auto-confirmar después de un pequeño delay para que se vea el preview
                      setTimeout(() => {
                        void handleConfirmar();
                      }, 300);
                    }}
                    className="w-full py-4 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold text-lg transition-all hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
                    disabled={submitting}
                  >
                    ✓ Pagó {formatCurrency(totalEsperado)} (exacto) - ENTER
                  </button>

                  {/* Divisor */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-primary/20 dark:border-dark-border"></div>
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white dark:bg-dark-card px-2 text-primary-dark/60 dark:text-dark-text-secondary">
                        o pagó diferente
                      </span>
                    </div>
                  </div>

                  {/* Input alternativo para monto diferente */}
                  <div>
                    <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
                      Monto recibido
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="input-field w-full"
                      value={formatNumberInput(montoPagado)}
                      onChange={(e) => {
                        setMontoPagado(stripNonDigits(e.target.value));
                        setNoPagaNada(false);
                      }}
                      placeholder="0"
                      disabled={noPagaNada}
                    />
                    <label className="mt-2 flex items-center gap-2 text-sm text-primary-dark/80 dark:text-dark-text/80">
                      <input
                        type="checkbox"
                        checked={noPagaNada}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNoPagaNada(checked);
                          setMontoPagado(checked ? "0" : "");
                        }}
                      />
                      No paga nada
                    </label>
                  </div>

                  {pagoPreview && Number(montoPagado) !== totalEsperado && (
                    <div
                      className={`rounded-md border p-3 text-sm ${
                        pagoPreview.estado === "completo"
                          ? "border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300"
                          : pagoPreview.estado === "a_favor"
                            ? "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300"
                            : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
                      }`}
                    >
                      {pagoPreview.estado === "completo" && <div className="font-semibold">Pago completo</div>}
                      {pagoPreview.estado === "a_favor" && (
                        <>
                          <div className="font-semibold">Excedente: {formatCurrency(pagoPreview.diferencia)}</div>
                          <div className="mt-1 text-xs">
                            Se acreditara como saldo a favor para la proxima entrega
                          </div>
                        </>
                      )}
                      {pagoPreview.estado === "falta" && (
                        <>
                          <div className="font-semibold">Falta: {formatCurrency(Math.abs(pagoPreview.diferencia))}</div>
                          <div className="mt-1 text-xs">Se registrara como deuda para la proxima entrega</div>
                        </>
                      )}
                    </div>
                  )}
                </>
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
                    pedidoEntregado ||
                    (mostrarPago && !pagoPreview)
                  }
                >
                  {submitting ? submittingLabel : confirmLabel}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {contenidoPedido}
            {resumenPedido}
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
        )}
      </div>
    </div>,
    document.body
  );
}


