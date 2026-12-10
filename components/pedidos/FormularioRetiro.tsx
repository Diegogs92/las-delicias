'use client';

import { ComponentType, useCallback, useMemo } from 'react';
import DatePicker, { DatePickerProps, registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale';
import { RETIRO_TURNOS, formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import {
  esFechaRetiroPermitida,
  toDateFromInputValue,
  formatDateToISO,
} from '@/lib/pedidos/form-utils';

registerLocale('es', es);

type SingleDatePickerProps = Omit<DatePickerProps, 'selectsRange' | 'selectsMultiple' | 'onChange'> & {
  onChange?: (
    date: Date | null,
    event?: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>
  ) => void;
};

const SingleDatePicker = DatePicker as ComponentType<SingleDatePickerProps>;

interface FormularioRetiroProps {
  fechaRetiro: string;
  onFechaRetiroChange: (fecha: string) => void;
  horaRetiro: string;
  onHoraRetiroChange: (hora: string) => void;
  observaciones: string;
  onObservacionesChange: (observaciones: string) => void;
  fechaRetiroMinima: string;
  onInvalidDate?: (mensaje: string) => void;
  disabled?: boolean;
}

export default function FormularioRetiro({
  fechaRetiro,
  onFechaRetiroChange,
  horaRetiro,
  onHoraRetiroChange,
  observaciones,
  onObservacionesChange,
  fechaRetiroMinima,
  onInvalidDate,
  disabled = false,
}: FormularioRetiroProps) {
  const fechaRetiroMinimaDate = useMemo(
    () => toDateFromInputValue(fechaRetiroMinima),
    [fechaRetiroMinima]
  );

  const fechaRetiroDate = useMemo(() => toDateFromInputValue(fechaRetiro), [fechaRetiro]);

  const horariosDisponibles = useMemo(() => RETIRO_TURNOS, []);

  const esFechaDisponible = useCallback((date: Date) => esFechaRetiroPermitida(formatDateToISO(date)), []);

  const handleFechaRetiroChange = useCallback(
    (date: Date | null) => {
      if (disabled) return;

      if (!date) {
        onFechaRetiroChange('');
        onHoraRetiroChange('');
        return;
      }

      const normalized = formatDateToISO(date);
      if (!esFechaRetiroPermitida(normalized)) {
        onFechaRetiroChange('');
        onHoraRetiroChange('');
        if (onInvalidDate) {
          onInvalidDate('La fecha seleccionada no está disponible para retiros.');
        }
        return;
      }

      onFechaRetiroChange(normalized);
      onHoraRetiroChange('');
    },
    [disabled, onFechaRetiroChange, onHoraRetiroChange, onInvalidDate]
  );

  return (
    <div className="rounded-xl bg-zinc-50 p-5 dark:bg-zinc-800/40 space-y-4">
      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Fecha de retiro</h3>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Fecha de retiro */}
        <div>
          <label className="label-field">Fecha</label>
          <SingleDatePicker
            selected={fechaRetiroDate}
            onChange={(date) => {
              const normalized = Array.isArray(date) ? date[0] ?? null : date;
              handleFechaRetiroChange(normalized);
            }}
            minDate={fechaRetiroMinimaDate ?? undefined}
            filterDate={(date) => esFechaDisponible(date)}
            locale="es"
            dateFormat="dd/MM/yyyy"
            placeholderText="dd/mm/aaaa"
            calendarStartDay={1}
            className="input-field cursor-pointer"
            onChangeRaw={(event) => event.preventDefault()}
            shouldCloseOnSelect
            disabled={disabled}
            required
          />
        </div>

        {/* Turno de retiro */}
        <div>
          <label className="label-field">Turno</label>
          <select
            value={horaRetiro}
            onChange={(e) => onHoraRetiroChange(e.target.value)}
            disabled={!fechaRetiro || disabled}
            className="input-field"
            required
          >
            <option value="">{!fechaRetiro ? 'Selecciona fecha primero' : 'Selecciona turno'}</option>
            {horariosDisponibles.map((turno) => (
              <option key={turno.value} value={turno.value}>
                {turno.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Observaciones */}
      <div>
        <label className="label-field">Observaciones</label>
        <textarea
          value={observaciones}
          onChange={(e) => onObservacionesChange(e.target.value)}
          disabled={disabled}
          className="input-field min-h-[100px]"
          placeholder="Indicá detalles adicionales del retiro o el pedido"
        />
      </div>
    </div>
  );
}
