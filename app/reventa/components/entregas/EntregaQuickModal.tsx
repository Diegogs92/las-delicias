'use client';

import { useState, useMemo, useEffect, useCallback, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpDown, Plus, Star, X } from 'lucide-react';
import { formatCurrency, formatNumberInput, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import { buildReventaEntregaPdfHtml } from '@/lib/reventa/entregaPdf';
import { calcularDiferenciaPago } from '../../lib/calculations';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';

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
  diaPlantilla: number;
  onDiaPlantillaChange: (value: number) => void;
  items: Array<{ producto_id: string; cantidad: number | string | ''; observaciones: string; unidad: 'gr' | 'kg' | 'un' | 'paq'; precio: number }>;
  productos: Array<{
    id: string;
    nombre: string;
    precio: number;
    permite_un?: boolean | null;
    permite_paq?: boolean | null;
    permite_gr?: boolean | null;
    permite_kg?: boolean | null;
  }>;
  promociones: Array<{
    id: string;
    producto: string;
    precio: number;
    cantidad: number;
    unidad?: 'un' | 'kg' | 'paq' | 'gr' | null;
    detalle?: {
      tipo: 'surtidas' | 'detalle';
      items?: Array<{ nombre: string; cantidad: number }>;
    } | null;
  }>;
  promoItems: Array<{ promocion_id: string; cantidad: number | string | '' }>;
  observaciones: string;
  onObservacionesChange: (value: string) => void;
  loadingPedido: boolean;
  pedidoEncontrado: boolean;
  pedidoEntregado: boolean;
  onAddItem: () => void;
  onAddPromo: () => void;
  onRemoveItem: (index: number) => void;
  onRemovePromo: (index: number) => void;
  onUpdateItem: (index: number, field: 'producto_id' | 'cantidad' | 'observaciones' | 'unidad', value: string) => void;
  onUpdatePromo: (index: number, field: 'promocion_id' | 'cantidad', value: string) => void;
  onRevertirEntrega?: () => void;
  onConfirmar: (params: {
    montoPagado: number;
    cadeteId: string;
    nota?: string;
    entregaModo: 'local' | 'cadete';
    fecha: string;
    items: Array<{
      producto_id: string;
      cantidad: number;
      precioUnitario: number;
      unidad: 'gr' | 'kg' | 'un' | 'paq';
      observaciones?: string;
    }>;
    promos: Array<{ promocion_id: string; cantidad: number; precioUnitario: number }>;
  }) => Promise<void>;
}

const KILO_PATTERN = /\b(kg|kilo|kilos)\b/i;
const WEEK_DAYS = [
  { value: 1, label: 'LUN' },
  { value: 2, label: 'MAR' },
  { value: 3, label: 'MIE' },
  { value: 4, label: 'JUE' },
  { value: 5, label: 'VIE' },
  { value: 6, label: 'SAB' },
  { value: 7, label: 'DO' },
];

const getUnidadesPermitidas = (producto?: {
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
}) => {
  const permiteUn = producto?.permite_un ?? true;
  const permitePaq = producto?.permite_paq ?? true;
  const permiteGr = producto?.permite_gr ?? false;
  const permiteKg = producto?.permite_kg ?? false;
  const unidades: Array<'un' | 'paq' | 'gr' | 'kg'> = [];
  if (permiteUn) unidades.push('un');
  if (permitePaq) unidades.push('paq');
  if (permiteGr) unidades.push('gr');
  if (permiteKg) unidades.push('kg');
  return unidades.length ? unidades : ['un'];
};

const formatPromocionDetalle = (detalle?: EntregaQuickModalProps['promociones'][number]['detalle']) => {
  if (!detalle) return '';
  if (detalle.tipo === 'surtidas') return 'Surtidas';
  const items = detalle.items ?? [];
  if (!items.length) return '';
  return items.map((item) => `${item.nombre}: ${item.cantidad}`).join(', ');
};

const formatPromoTotalLabel = (
  total: number,
  unidad?: EntregaQuickModalProps['promociones'][number]['unidad']
) => {
  if (!Number.isFinite(total)) return '0';
  if (unidad === 'kg' || unidad === 'gr') {
    return total.toLocaleString('es-AR', {
      minimumFractionDigits: total % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return formatNumberInput(String(total));
};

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
  diaPlantilla,
  onDiaPlantillaChange,
  items,
  productos,
  promociones,
  promoItems,
  observaciones,
  onObservacionesChange,
  loadingPedido,
  pedidoEncontrado,
  pedidoEntregado,
  onAddItem,
  onAddPromo,
  onRemoveItem,
  onRemovePromo,
  onUpdateItem,
  onUpdatePromo,
  onRevertirEntrega,
  onConfirmar,
}: EntregaQuickModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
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

  const focusEntregaField = useCallback((rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
    const selector = `[data-entrega-row="${rowIndex}"][data-entrega-field="${field}"]`;
    const element = modalRef.current?.querySelector<HTMLElement>(selector);
    if (element) {
      element.focus();
    }
  }, []);

  const scheduleFocusEntregaField = useCallback(
    (rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
      window.requestAnimationFrame(() => focusEntregaField(rowIndex, field));
    },
    [focusEntregaField]
  );

  const handleEntregaItemKeyDown = useCallback(
    (
      event: KeyboardEvent<HTMLElement>,
      index: number,
      field: 'producto' | 'cantidad' | 'unidad'
    ) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
          onAddItem();
          scheduleFocusEntregaField(index + 1, 'producto');
          return;
        }
        if (field === 'producto') {
          scheduleFocusEntregaField(index, 'cantidad');
          return;
        }
        if (field === 'cantidad') {
          scheduleFocusEntregaField(index, 'unidad');
          return;
        }
        if (field === 'unidad') {
          const isLastRow = index === items.length - 1;
          if (isLastRow) {
            onAddItem();
            scheduleFocusEntregaField(index + 1, 'producto');
          } else {
            scheduleFocusEntregaField(index + 1, 'producto');
          }
        }
        return;
      }

      if (field === 'cantidad' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const nextIndex = event.key === 'ArrowDown' ? index + 1 : index - 1;
        if (nextIndex >= 0 && nextIndex < items.length) {
          scheduleFocusEntregaField(nextIndex, 'cantidad');
        }
      }
    },
    [items.length, onAddItem, scheduleFocusEntregaField]
  );

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !esVistaEntrega) return;
    setMontoPagado('');
    setNoPagaNada(false);
  }, [isOpen, esVistaEntrega]);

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

    const observacionesTexto = observaciones.trim();
    const cleanItems = items
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
        precioUnitario: Number(item.precio ?? 0),
        unidad: item.unidad,
        observaciones: observacionesTexto || undefined,
      }));

    const cleanPromos = promoItems
      .filter((item) => item.promocion_id && Number(item.cantidad) > 0)
      .map((item) => ({
        promocion_id: item.promocion_id,
        cantidad: Number(item.cantidad),
        precioUnitario: Number(promociones.find((promo) => promo.id === item.promocion_id)?.precio ?? 0),
      }));

    if (!cleanItems.length && !cleanPromos.length) {
      return;
    }

    const ventanaImpresion: Window | null = null;
    setSubmitting(true);
    let confirmOk = false;
    try {
      await onConfirmar({
        montoPagado: monto,
        cadeteId,
        nota: observacionesTexto || '',
        entregaModo,
        fecha,
        items: cleanItems,
        promos: cleanPromos,
      });
      confirmOk = true;
    } catch (err) {
      if (ventanaImpresion) {
        ventanaImpresion.close();
      }
    } finally {
      setSubmitting(false);
    }

    if (confirmOk) {
      onClose();
      window.setTimeout(() => {
        handleImprimirPedido(ventanaImpresion);
      }, 0);
    }
  };

  const handleImprimirPedido = (
    targetWindow?: Window | null,
    options: { autoPrint?: boolean } = {}
  ) => {
    if (esVistaEntrega && pedidoEntregado) {
      return;
    }

    const observacionesTexto = observaciones.trim();
    const detalleItems = items
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => {
        const producto = productos.find((prod) => prod.id === item.producto_id);
        const unidades = getUnidadesPermitidas(producto);
        const unidad = (unidades.includes(item.unidad) ? item.unidad : unidades[0]) as 'un' | 'paq' | 'gr' | 'kg';
        return {
          nombre: producto?.nombre ?? 'Producto',
          cantidad: Number(item.cantidad),
          precioUnitario: Number(producto?.precio ?? 0),
          observaciones: observacionesTexto || item.observaciones,
          unidad,
        };
      });

    const detallePromos = promoItems
      .filter((item) => item.promocion_id && Number(item.cantidad) > 0)
      .map((item) => {
        const promoData = promociones.find((promo) => promo.id === item.promocion_id);
        const totalPromo = Number(item.cantidad ?? 0) * Number(promoData?.cantidad ?? 0);
        const unidadPromo = promoData?.unidad ?? 'un';
        const totalLabel = formatPromoTotalLabel(totalPromo, unidadPromo);
        const unidadLabel = unidadPromo === 'paq' ? 'paquetes' : unidadPromo;
        return {
          nombre: promoData
            ? `Promo: ${promoData.producto} (${totalLabel} ${unidadLabel})`
            : 'Promo',
          cantidad: Number(item.cantidad ?? 0),
          precioUnitario: Number(promoData?.precio ?? 0),
          unidad: 'pr' as const,
        };
      });

    if (!detalleItems.length && !detallePromos.length) {
      return;
    }

    const observacionesPdf = observacionesTexto
      ? observacionesTexto
      : Array.from(
          new Set(
            detalleItems
              .map((item) => item.observaciones?.trim())
              .filter((value): value is string => Boolean(value))
          )
        ).join(' | ');

    const html = buildReventaEntregaPdfHtml({
      pedidoId,
      pedidoReventa,
      fecha,
      clienteNombre,
      saldoAnterior: esVistaEntrega ? saldoPrevio : 0,
      includeSaldo: esVistaEntrega,
      showPrices: esVistaEntrega,
      showTotal: esVistaEntrega,
      observaciones: observacionesPdf,
      items: [...detalleItems, ...detallePromos],
    });
    if (targetWindow) {
      targetWindow.document.write(html);
      targetWindow.document.close();
      targetWindow.focus();
      if (options.autoPrint !== false) {
        targetWindow.print();
      }
      return;
    }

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
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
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
      if (options.autoPrint !== false) {
        iframeWindow.print();
      }
      window.setTimeout(cleanup, 1000);
    };
    iframe.addEventListener('load', doPrint);
    window.setTimeout(doPrint, 0);
  };

  const resumenPedido = pedidoEncontrado && !loadingPedido ? (
    <div className="rounded-md border border-primary/15 bg-primary/5 p-2.5 text-xs dark:border-dark-border dark:bg-dark-bg">
      <div className="flex items-center justify-between">
        <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido del día:</span>
        <span className="font-semibold text-primary-dark dark:text-dark-text">
          {formatCurrency(totalPedido)}
        </span>
      </div>
    </div>
  ) : null;

  const resumenEntrega = (
    <div className="space-y-1.5 rounded-md border border-primary/15 bg-primary/5 p-2.5 text-xs dark:border-dark-border dark:bg-dark-bg">
      <div className="flex items-center justify-between">
        <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido del día:</span>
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
      <div className="border-t border-primary/20 pt-1.5 dark:border-dark-border">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-primary-dark dark:text-dark-text">Total a cobrar:</span>
          <span className="text-base font-bold text-primary dark:text-primary-light">
            {formatCurrency(totalEsperado)}
          </span>
        </div>
      </div>
    </div>
  );

  const contenidoPedido = (
    <>
      {loadingPedido ? (
        <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">Cargando pedido...</p>
      ) : !pedidoEncontrado ? (
        <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
          No hay pedido para esa fecha.
        </p>
      ) : pedidoEntregado && esVistaEntrega ? (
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
          </div>
          <div className="rounded-lg border border-primary/20 dark:border-dark-border">
            <table className="min-w-full text-xs">
              <thead className="bg-primary/5 dark:bg-dark-hover">
                <tr className="text-left text-primary-dark dark:text-white">
                  <th className="px-3 py-1.5 font-semibold w-[38%]">Producto</th>
                  <th className="px-3 py-1.5 font-semibold w-[12%]">Cantidad</th>
                  <th className="px-3 py-1.5 font-semibold w-[14%]">Unidad</th>
                  {mostrarPrecios && (
                    <>
                      <th className="px-3 py-1.5 font-semibold w-[10%]">Precio</th>
                      <th className="px-3 py-1.5 font-semibold w-[12%]">Subtotal</th>
                    </>
                  )}
                  {!esVistaEntrega && <th className="px-3 py-1.5 font-semibold text-right w-[12%]">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td className="px-3 py-2 text-primary-dark/70 dark:text-dark-text-secondary" colSpan={mostrarPrecios ? 6 : 4}>
                      Sin productos cargados.
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => {
                    const producto = productos.find((p) => p.id === item.producto_id);
                    const unidades = getUnidadesPermitidas(producto);
                    const permiteDecimal =
                      item.unidad === 'kg' || Boolean(producto?.nombre && KILO_PATTERN.test(producto.nombre));
                    const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
                    const subtotal = (producto ? Number(producto.precio ?? 0) : 0) * cantidad;
                    return (
                      <tr key={`${item.producto_id}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-3 py-1.5 w-[38%]">
                          {esVistaEntrega ? (
                            <span className="text-primary-dark dark:text-white">{producto?.nombre ?? 'Producto'}</span>
                          ) : (
                            <ProductCombobox
                              className="input-field"
                              value={item.producto_id}
                              options={productos}
                              onChange={(nextId) => {
                                onUpdateItem(index, 'producto_id', nextId);
                                const nextProducto = productos.find((prod) => prod.id === nextId);
                                const nextUnidades = getUnidadesPermitidas(nextProducto);
                                if (!nextUnidades.includes(item.unidad)) {
                                  onUpdateItem(index, 'unidad', nextUnidades[0]);
                                }
                              }}
                              onSelected={() => scheduleFocusEntregaField(index, 'cantidad')}
                              disabled={pedidoEntregado}
                              data-entrega-row={index}
                              data-entrega-field="producto"
                              onKeyDown={(event) => handleEntregaItemKeyDown(event, index, 'producto')}
                              placeholder="Selecciona producto"
                            />
                          )}
                        </td>
                        <td className="px-3 py-1.5 w-[12%]">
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
                              data-entrega-row={index}
                              data-entrega-field="cantidad"
                              onKeyDown={(event) => handleEntregaItemKeyDown(event, index, 'cantidad')}
                            />
                          )}
                        </td>
                        <td className="px-3 py-1.5 w-[14%]">
                          {esVistaEntrega ? (
                            <span className="text-primary-dark dark:text-white">
                              {item.unidad === 'paq' ? 'Paquetes' : item.unidad}
                            </span>
                          ) : (
                            <select
                              className="input-field"
                              value={item.unidad}
                              onChange={(e) => onUpdateItem(index, 'unidad', e.target.value)}
                              disabled={pedidoEntregado}
                              data-entrega-row={index}
                              data-entrega-field="unidad"
                              onKeyDown={(event) => handleEntregaItemKeyDown(event, index, 'unidad')}
                            >
                              {unidades.map((unidad) => (
                                <option key={unidad} value={unidad}>
                                  {unidad === 'paq' ? 'Paquetes' : unidad}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        {mostrarPrecios && (
                          <>
                            <td className="px-3 py-1.5 text-primary-dark dark:text-white w-[10%]">
                              {formatCurrency(producto?.precio ?? 0)}
                            </td>
                            <td className="px-3 py-1.5 text-primary-dark dark:text-white w-[12%]">
                              {formatCurrency(subtotal)}
                            </td>
                          </>
                        )}
                        {!esVistaEntrega && (
                          <td className="px-3 py-1.5 text-right w-[12%]">
                            <button
                              type="button"
                              className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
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

          {!esVistaEntrega && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                className="btn-primary text-xs inline-flex items-center gap-2"
                onClick={onAddItem}
                disabled={pedidoEntregado}
              >
                <Plus className="h-4 w-4" />
                Agregar producto
              </button>
              <button
                type="button"
                className="btn-secondary text-xs inline-flex items-center gap-2"
                onClick={onAddPromo}
                disabled={pedidoEntregado}
              >
                <Star className="h-4 w-4" />
                Agregar promoción
              </button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/60 dark:text-dark-text-secondary">
                Promociones
              </p>
            </div>
            <div className="rounded-lg border border-primary/20 dark:border-dark-border">
              <table className="min-w-full text-xs">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr className="text-left text-primary-dark dark:text-white">
                    <th className="px-3 py-1.5 font-semibold w-[45%]">Promoción</th>
                    <th className="px-3 py-1.5 font-semibold w-[15%]">Cantidad</th>
                    {mostrarPrecios && (
                      <>
                        <th className="px-3 py-1.5 font-semibold w-[15%]">Precio</th>
                        <th className="px-3 py-1.5 font-semibold w-[15%]">Subtotal</th>
                      </>
                    )}
                    {!esVistaEntrega && <th className="px-3 py-1.5 font-semibold text-right w-[10%]">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {promoItems.length === 0 ? (
                    <tr>
                      <td className="px-3 py-2 text-primary-dark/70 dark:text-dark-text-secondary" colSpan={mostrarPrecios ? 5 : 3}>
                        Sin promociones cargadas.
                      </td>
                    </tr>
                  ) : (
                    promoItems.map((item, index) => {
                      const promo = promociones.find((p) => p.id === item.promocion_id);
                      const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
                      const subtotal = (promo ? Number(promo.precio ?? 0) : 0) * cantidad;
                      const promoUnidades = promo ? Number(promo.cantidad ?? 0) * cantidad : 0;
                      return (
                        <tr key={`${item.promocion_id || 'promo'}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-3 py-1.5 w-[45%] align-top">
                            {esVistaEntrega ? (
                              <div className="space-y-1">
                                <span className="text-primary-dark dark:text-white">{promo?.producto ?? 'Promoción'}</span>
                                {promo && formatPromocionDetalle(promo.detalle) && formatPromocionDetalle(promo.detalle) !== 'Surtidas' && (
                                  <p className="text-[11px] text-primary-dark/60 dark:text-dark-text-secondary">
                                    {formatPromocionDetalle(promo.detalle)}
                                  </p>
                                )}
                              </div>
                          ) : (
                              <div className="space-y-1">
                                <ProductCombobox
                                  className="input-field"
                                  value={item.promocion_id}
                                  options={promociones.map((p) => ({ id: p.id, nombre: p.producto }))}
                                  onChange={(nextId) => onUpdatePromo(index, 'promocion_id', nextId)}
                                  disabled={pedidoEntregado}
                                  data-entrega-row={index}
                                  data-entrega-field="promocion"
                                  placeholder="Selecciona promoción"
                                />
                                {promo && formatPromocionDetalle(promo.detalle) && formatPromocionDetalle(promo.detalle) !== 'Surtidas' && (
                                  <p className="text-[11px] text-primary-dark/60 dark:text-dark-text-secondary">
                                    {formatPromocionDetalle(promo.detalle)}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-1.5 w-[15%] align-top">
                            <div className="space-y-1">
                              {esVistaEntrega ? (
                                <span className="text-primary-dark dark:text-white">
                                  {item.cantidad === '' ? '' : formatNumberInput(String(item.cantidad))}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  className="input-field"
                                  value={item.cantidad === '' ? '' : formatNumberInput(String(item.cantidad))}
                                  onChange={(e) => onUpdatePromo(index, 'cantidad', stripNonDigits(e.target.value))}
                                  disabled={pedidoEntregado}
                                  data-entrega-row={index}
                                  data-entrega-field="cantidad"
                                />
                              )}
                              {promo && promoUnidades > 0 && (
                                <p className="text-[11px] font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                                  {formatNumberInput(String(promoUnidades))} {promo.producto}
                                </p>
                              )}
                            </div>
                          </td>
                          {mostrarPrecios && (
                            <>
                              <td className="px-3 py-1.5 w-[15%] align-top text-primary-dark dark:text-white">
                                {formatCurrency(promo?.precio ?? 0)}
                              </td>
                              <td className="px-3 py-1.5 w-[15%] align-top text-primary-dark dark:text-white">
                                {formatCurrency(subtotal)}
                              </td>
                            </>
                          )}
                          {!esVistaEntrega && (
                            <td className="px-3 py-1.5 w-[10%] align-top text-right">
                              <button
                                type="button"
                                className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                                onClick={() => onRemovePromo(index)}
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
          {!esVistaEntrega && (
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                Observaciones
              </label>
              <textarea
                className="input-field min-h-[70px]"
                value={observaciones}
                onChange={(e) => onObservacionesChange(e.target.value)}
                placeholder="Observaciones generales para este pedido..."
                disabled={pedidoEntregado}
              />
            </div>
          )}
        </div>
      )}
    </>
  );

  if (!isOpen || !portalReady) return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div
        ref={modalRef}
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-lg bg-white p-3 shadow-xl dark:bg-dark-card"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-primary-dark dark:text-dark-text">
            {esVistaEntrega ? 'Entrega' : 'Pedido del día'} - {clienteNombre}
          </h3>
          <div className="flex items-center gap-2">
            <input
              type="date"
              className="input-field h-8 w-[140px] text-xs"
              value={fecha}
              onChange={(e) => onFechaChange(e.target.value)}
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {esVistaEntrega ? (
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="space-y-2">{contenidoPedido}</div>
            <div className="space-y-2">
              {pedidoEncontrado && !loadingPedido ? resumenEntrega : null}
              {mostrarPago && pedidoEncontrado && !loadingPedido && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-primary-dark dark:text-dark-text">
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
                      autoFocus
                      disabled={noPagaNada}
                    />
                    <label className="mt-1.5 flex items-center gap-2 text-xs text-primary-dark/80 dark:text-dark-text/80">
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

                  {pagoPreview && (
                    <div
                      className={`rounded-md border p-2.5 text-xs ${
                        pagoPreview.estado === "completo"
                          ? "border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300"
                          : pagoPreview.estado === "a_favor"
                            ? "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300"
                            : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
                      }`}
                    >
                      {pagoPreview.estado === "completo" && <div className="font-semibold">Pago completo</div>}
                      {pagoPreview.estado === "a_favor" && (
                        <div className="font-semibold">Excedente: {formatCurrency(pagoPreview.diferencia)}</div>
                      )}
                      {pagoPreview.estado === "falta" && (
                        <div className="font-semibold">Falta: {formatCurrency(Math.abs(pagoPreview.diferencia))}</div>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn-secondary text-sm hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                  onClick={() => handleImprimirPedido()}
                  disabled={loadingPedido || !pedidoEncontrado || pedidoEntregado}
                >
                  Imprimir
                </button>
                <button
                  type="button"
                  className="btn-secondary text-sm hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                  onClick={onClose}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary text-sm hover:shadow-md hover:shadow-primary/30 hover:-translate-y-px active:translate-y-0"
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
          <div className="space-y-3">
            {contenidoPedido}
            {resumenPedido}
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                className="btn-secondary text-sm hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                onClick={() => handleImprimirPedido()}
                disabled={loadingPedido || !pedidoEncontrado || pedidoEntregado}
              >
                Imprimir
              </button>
              <button
                type="button"
                className="btn-secondary text-sm hover:border-primary/60 hover:bg-primary/10 hover:text-primary-dark dark:hover:bg-dark-hover"
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm hover:shadow-md hover:shadow-primary/30 hover:-translate-y-px active:translate-y-0"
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
