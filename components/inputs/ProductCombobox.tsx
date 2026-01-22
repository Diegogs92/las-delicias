'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FocusEventHandler, InputHTMLAttributes } from 'react';

type ProductOption = {
  id: string;
  nombre: string;
};

type ProductComboboxProps = {
  value: string;
  options: ProductOption[];
  onChange: (id: string) => void;
  placeholder?: string;
  disabled?: boolean;
} & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'list' | 'placeholder' | 'disabled'
>;

export function ProductCombobox({
  value,
  options,
  onChange,
  placeholder = 'Selecciona producto',
  disabled = false,
  onBlur,
  ...inputProps
}: ProductComboboxProps) {
  const listId = useId();
  const selected = useMemo(
    () => options.find((option) => option.id === value) ?? null,
    [options, value]
  );
  const selectedName = selected?.nombre ?? '';
  const [query, setQuery] = useState(selectedName);
  const prevValueRef = useRef(value);

  useEffect(() => {
    if (prevValueRef.current !== value) {
      setQuery(selectedName);
      prevValueRef.current = value;
    }
  }, [value, selectedName]);

  const handleChange = (nextValue: string) => {
    setQuery(nextValue);
    const trimmed = nextValue.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    const match = options.find(
      (option) => option.nombre.toLowerCase() === trimmed.toLowerCase()
    );
    if (match) {
      onChange(match.id);
    }
  };

  const handleBlur: FocusEventHandler<HTMLInputElement> = (event) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setQuery('');
    } else {
      const match = options.find(
        (option) => option.nombre.toLowerCase() === trimmed.toLowerCase()
      );
      if (!match) {
        setQuery(selectedName);
      }
    }
    onBlur?.(event);
  };

  return (
    <>
      <input
        {...inputProps}
        list={listId}
        value={query}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option.id} value={option.nombre} />
        ))}
      </datalist>
    </>
  );
}
