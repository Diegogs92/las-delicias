'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FocusEventHandler, InputHTMLAttributes, KeyboardEvent } from 'react';

type ProductOption = {
  id: string;
  nombre: string;
};

type ProductComboboxProps = {
  value: string;
  options: ProductOption[];
  onChange: (id: string) => void;
  onSelected?: (id: string) => void;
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
  onSelected,
  placeholder = 'Selecciona producto',
  disabled = false,
  onBlur,
  onKeyDown,
  ...inputProps
}: ProductComboboxProps) {
  const selected = useMemo(
    () => options.find((option) => option.id === value) ?? null,
    [options, value]
  );
  const selectedName = selected?.nombre ?? '';
  const [query, setQuery] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prevValueRef = useRef(value);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (prevValueRef.current !== value) {
      setQuery(selectedName);
      prevValueRef.current = value;
    }
  }, [value, selectedName]);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) {
        clearTimeout(blurTimeoutRef.current);
      }
    };
  }, []);

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter((option) =>
      option.nombre.toLowerCase().includes(trimmed)
    );
  }, [options, query]);

  const handleChange = (nextValue: string) => {
    setQuery(nextValue);
    setOpen(true);
    setActiveIndex(0);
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

  const selectOption = (option: ProductOption) => {
    setQuery(option.nombre);
    onChange(option.id);
    setOpen(false);
    onSelected?.(option.id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) {
      onKeyDown?.(event);
      return;
    }

    if (event.key === 'ArrowDown') {
      if (!open) setOpen(true);
      event.preventDefault();
      setActiveIndex((prev) =>
        Math.min(prev + 1, Math.max(filteredOptions.length - 1, 0))
      );
      return;
    }

    if (event.key === 'ArrowUp') {
      if (!open) setOpen(true);
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }

    if (event.key === 'Enter') {
      if (open && filteredOptions.length > 0) {
        event.preventDefault();
        const target = filteredOptions[activeIndex] ?? filteredOptions[0];
        if (target) {
          selectOption(target);
          return;
        }
      }
      const trimmed = query.trim();
      if (trimmed) {
        const match = options.find(
          (option) => option.nombre.toLowerCase() === trimmed.toLowerCase()
        );
        if (match) {
          event.preventDefault();
          selectOption(match);
          return;
        }
      }
    }

    if (event.key === 'Escape') {
      setOpen(false);
    }

    onKeyDown?.(event);
  };

  const handleBlur: FocusEventHandler<HTMLInputElement> = (event) => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
    }
    blurTimeoutRef.current = setTimeout(() => {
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
      setOpen(false);
      onBlur?.(event);
    }, 80);
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        {...inputProps}
        value={query}
        onChange={(event) => handleChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-haspopup="listbox"
      />
      {open && filteredOptions.length > 0 && !disabled && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-primary/20 bg-white shadow-lg dark:border-dark-border dark:bg-dark-card">
          <ul role="listbox" className="py-1 text-sm">
            {filteredOptions.map((option, index) => {
              const active = index === activeIndex;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    className={`w-full px-3 py-2 text-left transition ${
                      active
                        ? 'bg-primary/10 text-primary-dark dark:bg-dark-hover dark:text-white'
                        : 'text-primary-dark hover:bg-primary/5 dark:text-dark-text'
                    }`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectOption(option)}
                  >
                    {option.nombre}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
