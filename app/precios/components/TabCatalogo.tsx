'use client';

import { useMemo, useState } from 'react';
import { Trash2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { usePreciosCatalogo, type ProductoUnificado } from '../hooks/usePreciosCatalogo';
import { CategoriaChips } from './CategoriaChips';
import { EditablePriceCell } from './EditablePriceCell';
import { IndicadorCambio } from './IndicadorCambio';
import ModalPortal from '@/components/ModalPortal';

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface TabCatalogoProps {
  busqueda: string;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function TabCatalogo({ busqueda, onShowToast }: TabCatalogoProps) {
  const {
    secciones,
    categorias,
    loading,
    saving,
    guardarPrecioReventa,
    guardarPrecioSalon,
    eliminarReventa,
    eliminarSalon,
    eliminarAmbos,
  } = usePreciosCatalogo();

  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState('Todas');
  const [confirmDelete, setConfirmDelete] = useState<{
    producto: ProductoUnificado;
    destino: 'reventa' | 'salon' | 'ambos';
  } | null>(null);

  const seccionesFiltradas = useMemo(() => {
    let resultado = secciones;

    if (busqueda.trim()) {
      const term = normalizeStr(busqueda);
      resultado = resultado
        .map((seccion) => ({
          ...seccion,
          rows: seccion.rows.filter((r) => normalizeStr(r.nombre).includes(term)),
        }))
        .filter((seccion) => seccion.rows.length > 0);
    }

    if (categoriaSeleccionada !== 'Todas') {
      resultado = resultado.filter((s) => s.categoria === categoriaSeleccionada);
    }

    return resultado;
  }, [secciones, busqueda, categoriaSeleccionada]);

  const totalFiltrados = useMemo(
    () => seccionesFiltradas.reduce((acc, s) => acc + s.rows.length, 0),
    [seccionesFiltradas]
  );

  const totalGeneral = useMemo(
    () => secciones.reduce((acc, s) => acc + s.rows.length, 0),
    [secciones]
  );

  const handleGuardarReventa = async (producto: ProductoUnificado, precio: number) => {
    if (!producto.reventa) return;
    try {
      await guardarPrecioReventa(producto.reventa.id, precio);
      onShowToast('Precio reventa actualizado', 'success');
    } catch {
      onShowToast('Error al guardar precio', 'error');
    }
  };

  const handleGuardarSalon = async (producto: ProductoUnificado, precio: number) => {
    if (!producto.salon) return;
    try {
      await guardarPrecioSalon(producto.salon.id, precio);
      onShowToast('Precio salón actualizado', 'success');
    } catch {
      onShowToast('Error al guardar precio', 'error');
    }
  };

  const handleEliminar = async () => {
    if (!confirmDelete) return;
    try {
      const { producto, destino } = confirmDelete;
      if (destino === 'ambos') {
        await eliminarAmbos(producto);
      } else if (destino === 'reventa' && producto.reventa) {
        await eliminarReventa(producto.reventa.id);
      } else if (destino === 'salon' && producto.salon) {
        await eliminarSalon(producto.salon.id);
      }
      onShowToast('Producto eliminado', 'success');
      setConfirmDelete(null);
    } catch {
      onShowToast('Error al eliminar', 'error');
    }
  };

  const renderDiferencia = (producto: ProductoUnificado) => {
    if (!producto.reventa || !producto.salon) {
      return <span className="text-primary-dark/40 dark:text-dark-text-secondary">-</span>;
    }

    const diff = producto.diferenciaPorcentual;
    if (diff === null || diff === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-primary-dark/60 dark:text-dark-text-secondary">
          <Minus className="h-3.5 w-3.5" />
          0%
        </span>
      );
    }

    if (diff > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
          <TrendingUp className="h-3.5 w-3.5" />
          +{diff}%
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
        <TrendingDown className="h-3.5 w-3.5" />
        {diff}%
      </span>
    );
  };

  const getUpdatedAt = (producto: ProductoUnificado) => {
    const reventaDate = producto.reventa?.updated_at;
    const salonDate = producto.salon?.updated_at;

    if (!reventaDate && !salonDate) return null;
    if (!reventaDate) return salonDate;
    if (!salonDate) return reventaDate;

    return new Date(reventaDate) > new Date(salonDate) ? reventaDate : salonDate;
  };

  if (loading) {
    return (
      <div className="card">
        <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando catálogo...</p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
              Catálogo
            </p>
            <h2 className="text-xl font-semibold text-primary-dark dark:text-white">
              Comparativa Reventa / Salón
            </h2>
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
            {totalFiltrados}/{totalGeneral} productos
          </span>
        </div>

        <CategoriaChips
          categorias={categorias}
          seleccionada={categoriaSeleccionada}
          onSelect={setCategoriaSeleccionada}
        />
      </div>

      {seccionesFiltradas.length === 0 ? (
        <div className="card">
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay productos que coincidan con la búsqueda.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {seccionesFiltradas.map((seccion) => (
            <div key={seccion.categoria} className="card overflow-hidden p-0">
              <div className="border-b border-primary/10 bg-primary/5 px-4 py-3 dark:border-dark-border dark:bg-dark-hover">
                <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Categoría
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                  {seccion.categoria}
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-primary-dark dark:text-white">
                      <th className="px-4 py-2 font-semibold">Producto</th>
                      <th className="px-4 py-2 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          Reventa
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                            Mayorista
                          </span>
                        </span>
                      </th>
                      <th className="px-4 py-2 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          Salón
                          <span className="rounded bg-purple-100 px-1.5 py-0.5 text-xs text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                            Público
                          </span>
                        </span>
                      </th>
                      <th className="px-4 py-2 font-semibold text-center">Diferencia</th>
                      <th className="px-4 py-2 font-semibold">Actualizado</th>
                      <th className="px-4 py-2 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seccion.rows.map((row) => (
                      <tr key={row.nombre} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">
                          {row.nombre}
                        </td>
                        <td className="px-4 py-2">
                          {row.reventa ? (
                            <EditablePriceCell
                              precio={row.reventa.precio}
                              onSave={(precio) => handleGuardarReventa(row, precio)}
                              disabled={saving}
                            />
                          ) : (
                            <span className="text-primary-dark/40 dark:text-dark-text-secondary">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {row.salon ? (
                            <EditablePriceCell
                              precio={row.salon.precio}
                              onSave={(precio) => handleGuardarSalon(row, precio)}
                              disabled={saving}
                            />
                          ) : (
                            <span className="text-primary-dark/40 dark:text-dark-text-secondary">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-center text-sm font-medium">
                          {renderDiferencia(row)}
                        </td>
                        <td className="px-4 py-2">
                          <IndicadorCambio updatedAt={getUpdatedAt(row)} />
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {row.reventa && row.salon ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ producto: row, destino: 'ambos' })}
                                disabled={saving}
                                className="inline-flex items-center gap-1 rounded-full border border-red-300 px-2 py-1 text-xs font-medium text-red-600 transition-all hover:bg-red-50 disabled:opacity-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-900/20"
                              >
                                <Trash2 className="h-3 w-3" />
                                Ambos
                              </button>
                            ) : row.reventa ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ producto: row, destino: 'reventa' })}
                                disabled={saving}
                                className="inline-flex items-center gap-1 rounded-full border border-red-300 px-2 py-1 text-xs font-medium text-red-600 transition-all hover:bg-red-50 disabled:opacity-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-900/20"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ) : row.salon ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ producto: row, destino: 'salon' })}
                                disabled={saving}
                                className="inline-flex items-center gap-1 rounded-full border border-red-300 px-2 py-1 text-xs font-medium text-red-600 transition-all hover:bg-red-50 disabled:opacity-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-900/20"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDelete && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <h3 className="mb-2 text-lg font-semibold text-primary-dark dark:text-white">
                Confirmar eliminación
              </h3>
              <p className="mb-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                ¿Eliminar <strong>{confirmDelete.producto.nombre}</strong>
                {confirmDelete.destino === 'ambos'
                  ? ' de Reventa y Salón'
                  : confirmDelete.destino === 'reventa'
                    ? ' de Reventa'
                    : ' de Salón'}
                ?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 rounded-lg border border-primary/30 px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/5 dark:border-dark-border dark:text-white dark:hover:bg-dark-hover"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleEliminar()}
                  disabled={saving}
                  className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}
