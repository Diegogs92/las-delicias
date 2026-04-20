'use client';

import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { usePreciosFiestas, type VariedadPrecio } from '../hooks/usePreciosFiestas';
import { CategoriaChips } from './CategoriaChips';
import { EditablePriceCell } from './EditablePriceCell';
import { IndicadorCambio } from './IndicadorCambio';
import ModalPortal from '@/components/ModalPortal';

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface TabFiestasProps {
  busqueda: string;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function TabFiestas({ busqueda, onShowToast }: TabFiestasProps) {
  const {
    secciones,
    categorias,
    loading,
    saving,
    guardarPrecio,
    eliminar,
    obtenerCategoriaDeVariedad,
  } = usePreciosFiestas();

  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState('Todas');
  const [confirmDelete, setConfirmDelete] = useState<VariedadPrecio | null>(null);

  const seccionesFiltradas = useMemo(() => {
    let resultado = secciones;

    if (busqueda.trim()) {
      const term = normalizeStr(busqueda);
      resultado = resultado
        .map((seccion) => ({
          ...seccion,
          rows: seccion.rows.filter((r) => normalizeStr(r.variedad).includes(term)),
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

  const handleGuardarPrecio = async (variedad: VariedadPrecio, nuevoPrecio: number) => {
    try {
      const categoria = variedad.categoria ?? obtenerCategoriaDeVariedad(variedad.variedad);
      await guardarPrecio(variedad.variedad, nuevoPrecio, categoria);
      onShowToast('Precio actualizado', 'success');
    } catch {
      onShowToast('Error al guardar el precio', 'error');
    }
  };

  const handleEliminar = async (variedad: VariedadPrecio) => {
    try {
      await eliminar(variedad.variedad);
      onShowToast('Producto eliminado', 'success');
      setConfirmDelete(null);
    } catch {
      onShowToast('Error al eliminar', 'error');
    }
  };

  if (loading) {
    return (
      <div className="card">
        <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando precios...</p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
              Fiestas
            </p>
            <h2 className="text-xl font-semibold text-primary-dark dark:text-white">
              Precios de productos para fiestas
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
                      <th className="px-4 py-2 font-semibold">Variedad</th>
                      <th className="px-4 py-2 font-semibold">Precio</th>
                      <th className="px-4 py-2 font-semibold">Actualizado</th>
                      <th className="px-4 py-2 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seccion.rows.map((row) => (
                      <tr key={row.variedad} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">
                          {row.variedad}
                        </td>
                        <td className="px-4 py-2">
                          <EditablePriceCell
                            precio={row.precio}
                            onSave={(precio) => handleGuardarPrecio(row, precio)}
                            disabled={saving}
                          />
                        </td>
                        <td className="px-4 py-2">
                          <IndicadorCambio updatedAt={row.updated_at} />
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(row)}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-full border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 transition-all hover:bg-red-50 disabled:opacity-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-900/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </button>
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
                ¿Eliminar <strong>{confirmDelete.variedad}</strong> del catálogo de fiestas?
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
                  onClick={() => void handleEliminar(confirmDelete)}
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
