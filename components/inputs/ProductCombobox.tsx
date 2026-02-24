'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FocusEventHandler, InputHTMLAttributes, KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

type ProductOption = {
  id: string;
  nombre: string;
};

type ProductComboboxProps = {
  value: string;
  options: ProductOption[];
  onChange: (id: string) => void;
  onSelected?: (id: string) => void;
  allowCustomValue?: boolean;
  placeholder?: string;
  disabled?: boolean;
  forceDarkText?: boolean;
} & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'list' | 'placeholder' | 'disabled'
>;

export function ProductCombobox({
  value,
  options,
  onChange,
  onSelected,
  allowCustomValue = false,
  placeholder = 'Selecciona producto',
  disabled = false,
  forceDarkText = false,
  onBlur,
  onKeyDown,
  ...inputProps
}: ProductComboboxProps) {
  const selected = useMemo(
    () => options.find((option) => option.id === value) ?? null,
    [options, value]
  );
  const selectedName = allowCustomValue ? value : selected?.nombre ?? '';
  const [query, setQuery] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevValueRef = useRef(value);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number } | null>(null);
  const [portalReady, setPortalReady] = useState(false);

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

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const updateDropdownPosition = () => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    setDropdownStyle({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateDropdownPosition();
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const handleScroll = () => updateDropdownPosition();
    const handleResize = () => updateDropdownPosition();
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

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
    if (allowCustomValue) {
      onChange(nextValue);
      return;
    }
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
    if (allowCustomValue) {
      onChange(option.nombre);
    } else {
      onChange(option.id);
    }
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
      if (!allowCustomValue) {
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
      }
      setOpen(false);
      onBlur?.(event);
    }, 80);
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        {...inputProps}
        ref={inputRef}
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
      {open && filteredOptions.length > 0 && !disabled && portalReady && dropdownStyle
        ? createPortal(
            <div
              style={{
                position: 'fixed',
                top: dropdownStyle.top,
                left: dropdownStyle.left,
                width: dropdownStyle.width,
              }}
              className="z-[100000] max-h-64 overflow-auto rounded-lg border border-primary/20 bg-white shadow-lg dark:border-dark-border dark:bg-dark-card"
            >
              <ul role="listbox" className="py-1 text-sm">
                {filteredOptions.map((option, index) => {
                  const active = index === activeIndex;
                  const activeClasses = forceDarkText
                    ? 'bg-slate-100 text-slate-900'
                    : 'bg-primary/10 text-primary-dark dark:bg-dark-hover dark:text-white';
                  const baseClasses = forceDarkText
                    ? 'text-slate-900 hover:bg-slate-100'
                    : 'text-primary-dark hover:bg-primary/5 dark:text-dark-text';
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        className={`w-full px-3 py-2 text-left transition ${
                          active ? activeClasses : baseClasses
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
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
