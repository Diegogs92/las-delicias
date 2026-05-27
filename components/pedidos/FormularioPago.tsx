'use client';

import { useMemo } from 'react';
import { formatCurrency, formatNumberInput, parseNumberInput, stripNonDigits } from '@/lib/format';
import { MEDIOS_PAGO, type SandwichInput } from '@/lib/pedidos/form-constants';
import type { MedioPago, Pedido } from '@/types/database';

interface FormularioPagoProps {
  // Pago de seÃ±a
  montoSena: number;
  onMontoSenaChange: (monto: number) => void;
  medioPagoSena: MedioPago;
  onMedioPagoSenaChange: (medio: MedioPago) => void;
  fechaPagoSena: string;
  onFechaPagoSenaChange: (fecha: string) => void;

  // Pago de saldo
  saldoRestantePagado: boolean;
  onSaldoRestantePagadoChange: (pagado: boolean) => void;
  medioPagoSaldo: MedioPago;
  onMedioPagoSaldoChange: (medio: MedioPago) => void;
  fechaPagoSaldo: string;
  onFechaPagoSaldoChange: (fecha: string) => void;

  // Sandwiches para calcular el total
  sandwiches: SandwichInput[];

  // Modo solo pago (para registrar pago de pedido existente)
  paymentOnly?: boolean;
  pedido?: Pedido | null;

  // Pedido sin seña
  sinSena?: boolean;
  onSinSenaChange?: (valor: boolean) => void;

  disabled?: boolean;
}

export default function FormularioPago({
  montoSena,
  onMontoSenaChange,
  medioPagoSena,
  onMedioPagoSenaChange,
  fechaPagoSena,
  onFechaPagoSenaChange,
  saldoRestantePagado,
  onSaldoRestantePagadoChange,
  medioPagoSaldo,
  onMedioPagoSaldoChange,
  fechaPagoSaldo,
  onFechaPagoSaldoChange,
  sandwiches,
  paymentOnly = false,
  pedido,
  sinSena = false,
  onSinSenaChange,
  disabled = false,
}: FormularioPagoProps) {
  const precioTotal = useMemo(
    () =>
      paymentOnly && pedido
        ? Number(pedido.precio_total ?? 0)
        : sandwiches.reduce(
          (total, item) => total + Number(item.precio_unitario ?? 0) * Number(item.cantidad ?? 0),
          0
        ),
    [sandwiches, paymentOnly, pedido]
  );

  const totalRedondeado = useMemo(() => Math.max(Math.round(precioTotal), 0), [precioTotal]);
  const saldoCalculado = useMemo(
    () => Math.max(totalRedondeado - montoSena, 0),
    [totalRedondeado, montoSena]
  );

  const fechaPagoSaldoFormateada = useMemo(() => {
    if (!fechaPagoSaldo) return '';
    const date = new Date(`${fechaPagoSaldo}T00:00:00`);
    return Number.isNaN(date.getTime()) ? fechaPagoSaldo : date.toLocaleDateString('es-AR');
  }, [fechaPagoSaldo]);

  const manejarCambioMontoSena = (valor: string) => {
    if (disabled) return;
    const numero = parseNumberInput(valor);
    const totalDisponible = Math.max(Math.round(precioTotal), 0);

    if (!Number.isFinite(numero)) {
      onMontoSenaChange(0);
      return;
    }

    const sanitizado = Math.max(Math.round(numero), 0);
    const ajustado = Math.min(sanitizado, totalDisponible);
    onMontoSenaChange(ajustado);
  };

  if (paymentOnly) {
    // Modo solo pago: Vista simplificada
    return (
      <div className="card space-y-6">
        <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
          Completar pago del pedido
        </h2>

        {/* Resumen de pagos */}
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-primary-dark/70 dark:text-dark-text-secondary">Total del pedido:</span>
              <span className="text-lg font-bold text-primary-dark dark:text-white">
                {formatCurrency(totalRedondeado)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-blue-200 pt-2 dark:border-blue-800">
              <span className="text-slate-600 dark:text-slate-400">Total a pagar:</span>
              <span className="font-semibold text-green-600 dark:text-green-400">
                - {formatCurrency(montoSena)}
                {pedido?.medio_pago_sena && <span className="ml-1 text-xs">({pedido.medio_pago_sena})</span>}
              </span>
            </div>
            <div className="flex items-center justify-between border-t-2 border-blue-300 pt-3 dark:border-blue-700">
              <span className="font-semibold text-primary-dark dark:text-white">Saldo a pagar:</span>
              <span className="text-2xl font-bold text-red-600 dark:text-red-400">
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
            onChange={(e) => onMedioPagoSaldoChange(e.target.value as MedioPago)}
            disabled={disabled}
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

        <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
          La fecha de pago se registrarÃ¡ automÃ¡ticamente al guardar.
        </p>
      </div>
    );
  }

  // Modo normal: formulario completo de pago
  return (
    <div className="card space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-2xl font-semibold text-slate-900 dark:text-white">Detalle del pago</h3>
        <label className="flex shrink-0 items-center gap-2 font-semibold text-primary-dark dark:text-dark-text">
          <input
            type="checkbox"
            checked={sinSena}
            onChange={(e) => onSinSenaChange?.(e.target.checked)}
            disabled={disabled}
            className="h-5 w-5 rounded border-primary-darker text-primary focus:ring-primary"
          />
          Sin seña
        </label>
      </div>

      {!sinSena && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label-field">Monto de seña</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={montoSena === 0 ? '' : formatNumberInput(montoSena)}
              onChange={(e) => {
                const valor = stripNonDigits(e.target.value);
                manejarCambioMontoSena(valor || '0');
              }}
              onFocus={(e) => {
                if (montoSena === 0) {
                  e.target.value = '';
                } else {
                  e.target.select();
                }
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  manejarCambioMontoSena('0');
                }
              }}
              disabled={disabled}
              className="input-field"
              placeholder="0"
            />
          </div>
          <div>
            <label className="label-field">Medio de pago</label>
            <select
              value={medioPagoSena}
              onChange={(e) => onMedioPagoSenaChange(e.target.value as MedioPago)}
              disabled={disabled}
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
      )}

      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-bg">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h4 className="text-xl font-semibold leading-tight text-primary-dark dark:text-white">
            Pago de saldo restante
          </h4>
          <label className="flex shrink-0 items-center gap-2 font-semibold text-primary-dark dark:text-dark-text">
            <input
              type="checkbox"
              checked={saldoRestantePagado}
              onChange={(e) => onSaldoRestantePagadoChange(e.target.checked)}
              disabled={disabled}
              className="h-5 w-5 rounded border-primary-darker text-primary focus:ring-primary"
            />
            Saldo pagado
          </label>
        </div>

        {saldoRestantePagado && (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="label-field">Fecha de pago</label>
              <input
                type="date"
                value={fechaPagoSaldo}
                onChange={(e) => onFechaPagoSaldoChange(e.target.value)}
                disabled={disabled}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-field">Medio de pago</label>
              <select
                value={medioPagoSaldo}
                onChange={(e) => onMedioPagoSaldoChange(e.target.value as MedioPago)}
                disabled={disabled}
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
        )}
      </div>
    </div>
  );
}
