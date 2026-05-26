'use client';

import { useEffect, useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatCurrency, formatNumberInput, parseNumberInput } from '@/lib/format';
import { VARIEDADES_CATEGORIZADAS, type VariedadNombre } from '@/lib/variedades';
import {
  TIPOS_PAN,
  OPCIONES_CANTIDAD,
  MIN_CANTIDAD,
  COMBO_OPTIONS,
  type SandwichInput,
  type ComboTipo,
} from '@/lib/pedidos/form-constants';
import { crearSandwichVacio } from '@/lib/pedidos/form-utils';
import { usePrecioVariedades } from '@/hooks/usePrecioVariedades';
import { useVariedadesCatalogo } from '@/hooks/useVariedadesCatalogo';

interface SelectorSandwichesProps {
  sandwiches: SandwichInput[];
  onSandwichesChange: (sandwiches: SandwichInput[]) => void;
  disabled?: boolean;
}

export default function SelectorSandwiches({
  sandwiches,
  onSandwichesChange,
  disabled = false,
}: SelectorSandwichesProps) {
  const { getPrecio: getPrecioVariedadActual } = usePrecioVariedades();
  const { categoriasVariedad } = useVariedadesCatalogo();
  const heartbeatTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAddedIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (heartbeatTimeoutRef.current) {
        clearTimeout(heartbeatTimeoutRef.current);
      }
    };
  }, []);

  const totalSandwichesSinCombos = sandwiches
    .filter((sandwich) => !sandwich.esCombo)
    .reduce((sum, s) => sum + Number(s.cantidad ?? 0), 0);

  const comboSugerido =
    totalSandwichesSinCombos === 48
      ? { count: 2, target: 50 }
      : totalSandwichesSinCombos === 96
        ? { count: 4, target: 100 }
        : null;

  const comboSeleccionado =
    sandwiches.find((s) => s.esCombo)?.variedad as ComboTipo | undefined;

  // Auto-limpiar combo si no hay sugerencia
  useEffect(() => {
    if (!comboSugerido) {
      onSandwichesChange(sandwiches.filter((sandwich) => !sandwich.esCombo));
    }
  }, [comboSugerido]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-deseleccionar combo si fue eliminado manualmente
  useEffect(() => {
    if (comboSeleccionado && !sandwiches.some((sandwich) => sandwich.esCombo)) {
      // El combo fue eliminado, no hacer nada especial
    }
  }, [comboSeleccionado, sandwiches]);

  const agregarSandwich = () => {
    if (disabled) return;
    const nuevo = { ...crearSandwichVacio(), precio_unitario: getPrecioVariedadActual('') };
    onSandwichesChange([nuevo, ...sandwiches]);
    lastAddedIdRef.current = nuevo.id;
    if (heartbeatTimeoutRef.current) {
      clearTimeout(heartbeatTimeoutRef.current);
    }
    heartbeatTimeoutRef.current = setTimeout(() => {
      lastAddedIdRef.current = null;
      heartbeatTimeoutRef.current = null;
    }, 900);
  };

  const eliminarSandwich = (index: number) => {
    if (disabled) return;
    if (sandwiches.length === 1) return;
    onSandwichesChange(sandwiches.filter((_, i) => i !== index));
  };

  const actualizarSandwich = <K extends keyof SandwichInput>(
    index: number,
    campo: K,
    valor: SandwichInput[K]
  ) => {
    if (disabled) return;
    onSandwichesChange(
      sandwiches.map((sandwich, i) => {
        if (i !== index) return sandwich;
        if (campo === 'precio_unitario') {
          return { ...sandwich, precio_unitario: getPrecioVariedadActual(sandwich.variedad) };
        }

        // Si se está cambiando la variedad a surtidos, resetear cantidad a 1
        if (
          campo === 'variedad' &&
          (valor === 'Surtidos' || valor === 'Surtidos sin verduras')
        ) {
          return {
            ...sandwich,
            [campo]: valor,
            cantidad: 1,
            precio_unitario: getPrecioVariedadActual(valor as VariedadNombre),
          };
        }

        // Si se está cambiando la variedad de surtidos a otra, resetear a MIN_CANTIDAD
        if (
          campo === 'variedad' &&
          (sandwich.variedad === 'Surtidos' || sandwich.variedad === 'Surtidos sin verduras') &&
          valor !== 'Surtidos' &&
          valor !== 'Surtidos sin verduras'
        ) {
          return {
            ...sandwich,
            [campo]: valor,
            cantidad: MIN_CANTIDAD,
            precio_unitario: getPrecioVariedadActual(valor as VariedadNombre),
          };
        }

        return {
          ...sandwich,
          [campo]: campo === 'cantidad' ? Number(valor) : valor,
          precio_unitario:
            campo === 'variedad'
              ? getPrecioVariedadActual(valor as VariedadNombre)
              : sandwich.precio_unitario,
        };
      })
    );
  };

  const handleComboSelection = (variedad: ComboTipo) => {
    if (disabled || !comboSugerido) return;
    const base = sandwiches.filter((sandwich) => !sandwich.esCombo);
    const comboEntry: SandwichInput = {
      id: `combo-${variedad}-${Date.now()}`,
      variedad,
      tipo_pan: TIPOS_PAN[0],
      cantidad: comboSugerido.count,
      precio_unitario: getPrecioVariedadActual(variedad),
      esCombo: true,
    };
    onSandwichesChange([comboEntry, ...base]);
  };

  useEffect(() => {
    if (disabled) return;
    onSandwichesChange(
      sandwiches.map((sandwich) => ({
        ...sandwich,
        precio_unitario: getPrecioVariedadActual(sandwich.variedad),
      }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getPrecioVariedadActual]);

  return (
    <div className="space-y-6">
      {/* Header con botón de agregar */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Sandwiches</h2>
        <button
          type="button"
          onClick={agregarSandwich}
          disabled={disabled}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Agregar variedad
        </button>
      </div>

      {/* Lista de sandwiches */}
      <div className="space-y-4">
        {sandwiches.map((sandwich, index) => {
          const subtotal = Number(sandwich.precio_unitario ?? 0) * Number(sandwich.cantidad ?? 0);
          const isRecentlyAdded = lastAddedIdRef.current === sandwich.id;

          return (
            <div
              key={sandwich.id ?? `sandwich-${index}`}
              className={`rounded-xl border border-primary/30 bg-primary-light/20 p-4 transition-transform duration-300 dark:border-dark-border dark:bg-dark-hover ${isRecentlyAdded ? 'animate-pedido-heartbeat' : ''
                }`}
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                {/* Variedad */}
                <div>
                  <label className="label-field">Variedad</label>
                  <select
                    value={sandwich.variedad}
                    onChange={(e) =>
                      actualizarSandwich(index, 'variedad', e.target.value as SandwichInput['variedad'])
                    }
                    disabled={disabled}
                    className="input-field"
                    required
                  >
                    <option value="">Selecciona variedad</option>
                    {categoriasVariedad.map((categoria) => (
                      <optgroup key={categoria.label} label={categoria.label}>
                        {categoria.opciones.map((opcion) => (
                          <option
                            key={opcion.value}
                            value={opcion.value}
                            style={
                              opcion.veggie
                                ? {
                                  backgroundImage: 'url(/veggie.svg)',
                                  backgroundRepeat: 'no-repeat',
                                  backgroundPosition: 'right 6px center',
                                  backgroundSize: '14px',
                                  paddingRight: '26px',
                                }
                                : undefined
                            }
                          >
                            {opcion.label ?? opcion.value}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Tipo de pan */}
                <div>
                  <label className="label-field">Tipo de pan</label>
                  <select
                    value={sandwich.tipo_pan}
                    onChange={(e) =>
                      actualizarSandwich(index, 'tipo_pan', e.target.value as SandwichInput['tipo_pan'])
                    }
                    disabled={disabled}
                    className="input-field"
                    required
                  >
                    <option value="">Selecciona pan</option>
                    {TIPOS_PAN.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Cantidad */}
                <div>
                  <label className="label-field">Cantidad</label>
                  {sandwich.variedad === 'Surtidos' || sandwich.variedad === 'Surtidos sin verduras' ? (
                    <>
                      <input
                        type="text"
                        min="1"
                        max="200"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={sandwich.cantidad ? formatNumberInput(sandwich.cantidad) : ''}
                        onChange={(e) =>
                          actualizarSandwich(index, 'cantidad', parseNumberInput(e.target.value))
                        }
                        onFocus={(e) => {
                          if (parseNumberInput(e.target.value) === 0) {
                            actualizarSandwich(index, 'cantidad', 1);
                          }
                        }}
                        disabled={disabled}
                        className="input-field"
                        required
                      />
                      <p className="mt-1 text-xs text-primary-dark dark:text-dark-text-secondary">
                        Para surtidos: cantidad libre (1-200).
                      </p>
                    </>
                  ) : (
                    <>
                      <select
                        value={sandwich.cantidad}
                        onChange={(e) => actualizarSandwich(index, 'cantidad', Number(e.target.value))}
                        disabled={disabled}
                        className="input-field"
                        required
                      >
                        {OPCIONES_CANTIDAD.map((cantidad) => (
                          <option key={cantidad} value={cantidad}>
                            {cantidad}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-primary-dark dark:text-dark-text-secondary">
                        Múltiplos de 8 (entre 8 y 96).
                      </p>
                    </>
                  )}
                </div>

                {/* Precio unitario */}
                {sandwich.variedad && (
                  <div>
                    <label className="label-field">Precio unitario</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={formatNumberInput(sandwich.precio_unitario)}
                      readOnly
                      disabled
                      className="input-field cursor-not-allowed bg-slate-100 text-slate-600 dark:bg-dark-card/60 dark:text-dark-text-secondary"
                      aria-readonly
                    />
                  </div>
                )}
              </div>

              {/* Subtotal y botón eliminar */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Subtotal: {formatCurrency(subtotal)}
                </span>
                {sandwiches.length > 1 && (
                  <button
                    type="button"
                    onClick={() => eliminarSandwich(index)}
                    disabled={disabled}
                    className="flex items-center gap-2 text-sm text-red-500 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                    Quitar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sugerencia de combo */}
      {comboSugerido && !comboSeleccionado && (
        <div className="space-y-3 rounded-xl border border-primary/20 bg-primary-light/10 p-4 dark:border-dark-border dark:bg-dark-card/40">
          <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
            Completa tu pedido para llegar a {comboSugerido.target}
          </h3>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Con {totalSandwichesSinCombos} sándwiches mantenés la opción de elegir {comboSugerido.count}{' '}
            sándwiches surtidos (con o sin verduras).
          </p>
          <div className="flex flex-wrap gap-3">
            {COMBO_OPTIONS.map((opcion) => (
              <button
                type="button"
                key={opcion.value}
                onClick={() => handleComboSelection(opcion.value)}
                disabled={disabled}
                className={`rounded-full border px-4 py-2 font-semibold transition-colors ${comboSeleccionado === opcion.value
                    ? 'border-primary bg-primary text-white'
                    : 'border-primary/30 bg-transparent text-primary-dark dark:border-dark-border'
                  }`}
              >
                {comboSugerido.count} x {opcion.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
            Elegí si preferís los surtidos con verduras o sin verduras.
          </p>
        </div>
      )}

      {/* Animación CSS */}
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
    </div>
  );
}
