'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, UserPlus, X } from 'lucide-react';
import type { Cliente } from '@/types/database';
import { normalizarTelefono } from '@/lib/pedidos/form-utils';
import { buscarClientes, existeClienteConNombre, telefonoClienteValido } from '@/lib/pedidos/clientesBusqueda';

interface FormularioClienteProps {
  clientes: Cliente[];
  selectedClienteId: string;
  onSelectCliente: (id: string) => void;
  onCreateCliente: (nombre: string, telefono: string) => Promise<void>;
  disabled?: boolean;
}

/**
 * Cliente del pedido: se tipea para buscar. Si no existe, la misma lista ofrece
 * agregarlo como cliente nuevo y entonces se pide su celular.
 */
export default function FormularioCliente({
  clientes,
  selectedClienteId,
  onSelectCliente,
  onCreateCliente,
  disabled = false,
}: FormularioClienteProps) {
  const idLista = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const [nuevoNombre, setNuevoNombre] = useState<string | null>(null);
  const [telefono, setTelefono] = useState('');
  const [creando, setCreando] = useState(false);

  const seleccionado = useMemo(
    () => clientes.find((c) => c.id === selectedClienteId) ?? null,
    [clientes, selectedClienteId]
  );

  const resultados = useMemo(() => buscarClientes(clientes, texto), [clientes, texto]);
  const puedeAgregar = texto.trim() !== '' && !existeClienteConNombre(clientes, texto);
  // Opciones navegables: los clientes encontrados y, al final, "agregar nuevo".
  const totalOpciones = resultados.length + (puedeAgregar ? 1 : 0);

  const limpiarNuevo = () => {
    setNuevoNombre(null);
    setTelefono('');
  };

  // Cuando el cliente nuevo queda creado y seleccionado, se cierra todo.
  useEffect(() => {
    if (selectedClienteId) {
      setTexto('');
      setAbierto(false);
      limpiarNuevo();
    }
  }, [selectedClienteId]);

  useEffect(() => {
    const alHacerClickFuera = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', alHacerClickFuera);
    return () => document.removeEventListener('mousedown', alHacerClickFuera);
  }, []);

  const elegir = (id: string) => {
    onSelectCliente(id);
    setTexto('');
    setAbierto(false);
  };

  const empezarNuevo = () => {
    setNuevoNombre(texto.trim());
    setAbierto(false);
  };

  const alTeclear = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAbierto(true);
      setResaltado((i) => (totalOpciones === 0 ? 0 : (i + 1) % totalOpciones));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setResaltado((i) => (totalOpciones === 0 ? 0 : (i - 1 + totalOpciones) % totalOpciones));
    } else if (e.key === 'Enter') {
      // Dentro de un formulario, Enter no debe enviar el pedido.
      e.preventDefault();
      if (!abierto || totalOpciones === 0) return;
      if (resaltado < resultados.length) elegir(resultados[resaltado].id);
      else empezarNuevo();
    } else if (e.key === 'Escape') {
      setAbierto(false);
    }
  };

  const crear = async () => {
    if (!nuevoNombre?.trim() || !telefonoClienteValido(telefono)) return;
    setCreando(true);
    try {
      await onCreateCliente(nuevoNombre.trim(), telefono.trim());
    } catch (error) {
      console.error('Error creando cliente:', error);
    } finally {
      setCreando(false);
    }
  };

  const etiqueta = (
    <label className="label-field" htmlFor={`${idLista}-cliente`}>
      Cliente <span className="text-red-500">*</span>
    </label>
  );

  // Cliente ya elegido.
  if (seleccionado) {
    return (
      <div className="space-y-3">
        {etiqueta}
        <div className="flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-900/60 dark:bg-emerald-900/20">
          <div className="flex min-w-0 items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">{seleccionado.apellido_nombre}</p>
              {seleccionado.telefono && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{seleccionado.telefono}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectCliente('')}
            disabled={disabled}
            className="btn-secondary btn-sm shrink-0"
          >
            Cambiar
          </button>
        </div>
      </div>
    );
  }

  // Cliente nuevo: pide el celular.
  if (nuevoNombre !== null) {
    const telefonoOk = telefonoClienteValido(telefono);
    return (
      <div className="space-y-3">
        {etiqueta}
        <div className="space-y-3 rounded-md border border-brand/40 bg-brand/5 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-brand dark:text-dark-accent" />
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Cliente nuevo: {nuevoNombre}</p>
            </div>
            <button
              type="button"
              onClick={limpiarNuevo}
              disabled={creando}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Cambiar nombre
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400" htmlFor={`${idLista}-tel`}>
              Celular <span className="text-red-500">*</span>
            </label>
            <input
              id={`${idLista}-tel`}
              type="tel"
              inputMode="numeric"
              value={telefono}
              onChange={(e) => setTelefono(normalizarTelefono(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void crear();
                }
              }}
              placeholder="Ej: 3815551234"
              disabled={creando}
              className="input-field w-full"
              autoFocus
            />
            {telefono !== '' && !telefonoOk && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">Escribí el celular completo, solo números.</p>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void crear()}
              disabled={!telefonoOk || creando}
              className="btn-primary flex-1"
            >
              {creando ? 'Guardando...' : 'Guardar cliente'}
            </button>
            <button type="button" onClick={limpiarNuevo} disabled={creando} className="btn-secondary flex items-center gap-1">
              <X className="h-4 w-4" />
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Buscar o tipear un nombre nuevo.
  const mostrarLista = abierto && texto.trim() !== '';
  return (
    <div className="space-y-3">
      {etiqueta}
      <div className="relative" ref={contenedor}>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          id={`${idLista}-cliente`}
          type="text"
          role="combobox"
          aria-expanded={mostrarLista}
          aria-controls={`${idLista}-lista`}
          aria-autocomplete="list"
          autoComplete="off"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            setResaltado(0);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={alTeclear}
          disabled={disabled}
          placeholder="Escribí el nombre o el celular del cliente"
          className="input-field w-full pl-10"
        />

        {mostrarLista && (
          <ul
            id={`${idLista}-lista`}
            role="listbox"
            className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
          >
            {resultados.map((c, i) => (
              <li
                key={c.id}
                role="option"
                aria-selected={i === resaltado}
                onMouseEnter={() => setResaltado(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  elegir(c.id);
                }}
                className={`cursor-pointer px-3 py-2 text-sm ${
                  i === resaltado ? 'bg-brand/10 text-zinc-900 dark:text-zinc-50' : 'text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <span className="font-medium">{c.apellido_nombre}</span>
                {c.telefono && <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">{c.telefono}</span>}
              </li>
            ))}
            {puedeAgregar && (
              <li
                role="option"
                aria-selected={resaltado === resultados.length}
                onMouseEnter={() => setResaltado(resultados.length)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  empezarNuevo();
                }}
                className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium text-brand-dark dark:text-dark-accent ${
                  resultados.length > 0 ? 'border-t border-zinc-100 dark:border-zinc-800' : ''
                } ${resaltado === resultados.length ? 'bg-brand/10' : ''}`}
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="truncate">Agregar «{texto.trim()}» como cliente nuevo</span>
              </li>
            )}
          </ul>
        )}
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Si no figura, escribí el nombre y elegí «Agregar como cliente nuevo».
      </p>
    </div>
  );
}
