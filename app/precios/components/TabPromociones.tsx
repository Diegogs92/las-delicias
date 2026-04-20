'use client';

import { useMemo, useState } from 'react';
import { Plus, Trash2, Tag } from 'lucide-react';
import { formatCurrency, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import { usePromociones, type Promocion, type DestinoPromo } from '../hooks/usePromociones';
import { usePreciosFiestas } from '../hooks/usePreciosFiestas';
import { usePreciosCatalogo } from '../hooks/usePreciosCatalogo';
import ModalPortal from '@/components/ModalPortal';

interface TabPromocionesProps {
  busqueda: string;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

const DESTINO_LABELS: Record<DestinoPromo, { label: string; color: string }> = {
  pedidos: {
    label: 'Fiestas',
    color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  },
  reventa: {
    label: 'Reventa',
    color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  },
  salon: {
    label: 'Salón',
    color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  },
};

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function TabPromociones({ busqueda, onShowToast }: TabPromocionesProps) {
  const { promociones, loading, saving, crear, eliminar } = usePromociones();
  const { precios: preciosFiestas } = usePreciosFiestas();
  const { preciosReventa, preciosSalon } = usePreciosCatalogo();

  const [showForm, setShowForm] = useState(false);
  const [formDestino, setFormDestino] = useState<DestinoPromo>('pedidos');
  const [formProducto, setFormProducto] = useState('');
  const [formCantidad, setFormCantidad] = useState('');
  const [formPrecio, setFormPrecio] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Promocion | null>(null);

  const opcionesProducto = useMemo(() => {
    switch (formDestino) {
      case 'pedidos':
        return preciosFiestas.map((p) => p.variedad).sort((a, b) => a.localeCompare(b, 'es'));
      case 'reventa':
        return preciosReventa.map((p) => p.nombre).sort((a, b) => a.localeCompare(b, 'es'));
      case 'salon':
        return preciosSalon.map((p) => p.nombre).sort((a, b) => a.localeCompare(b, 'es'));
      default:
        return [];
    }
  }, [formDestino, preciosFiestas, preciosReventa, preciosSalon]);

  const promocionesFiltradas = useMemo(() => {
    if (!busqueda.trim()) return promociones;
    const term = normalizeStr(busqueda);
    return promociones.filter((p) => normalizeStr(p.producto).includes(term));
  }, [promociones, busqueda]);

  const handleCrear = async () => {
    const producto = formProducto.trim();
    const cantidad = Number(formCantidad);
    const precio = Number(formPrecio);

    if (!producto) {
      onShowToast('Ingresa un producto', 'error');
      return;
    }
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      onShowToast('Ingresa una cantidad válida', 'error');
      return;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      onShowToast('Ingresa un precio válido', 'error');
      return;
    }

    try {
      await crear({ producto, cantidad, precio, destino: formDestino });
      onShowToast('Promoción creada', 'success');
      setFormProducto('');
      setFormCantidad('');
      setFormPrecio('');
      setShowForm(false);
    } catch {
      onShowToast('Error al crear promoción', 'error');
    }
  };

  const handleEliminar = async (promo: Promocion) => {
    try {
      await eliminar(promo.id);
      onShowToast('Promoción eliminada', 'success');
      setConfirmDelete(null);
    } catch {
      onShowToast('Error al eliminar', 'error');
    }
  };

  if (loading) {
    return (
      <div className="card">
        <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando promociones...</p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
              Promociones
            </p>
            <h2 className="text-xl font-semibold text-primary-dark dark:text-white">
              Ofertas y combos especiales
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="btn-primary inline-flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Nueva promoción
          </button>
        </div>

        {showForm && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
            <h3 className="mb-4 text-sm font-semibold text-primary-dark dark:text-white">
              Crear nueva promoción
            </h3>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-primary-dark/70 dark:text-dark-text-secondary">
                  Destino
                </label>
                <select
                  value={formDestino}
                  onChange={(e) => {
                    setFormDestino(e.target.value as DestinoPromo);
                    setFormProducto('');
                  }}
                  className="input-field"
                >
                  <option value="pedidos">Fiestas</option>
                  <option value="reventa">Reventa</option>
                  <option value="salon">Salón</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-primary-dark/70 dark:text-dark-text-secondary">
                  Producto
                </label>
                <select
                  value={formProducto}
                  onChange={(e) => setFormProducto(e.target.value)}
                  className="input-field"
                >
                  <option value="">Seleccionar...</option>
                  {opcionesProducto.map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-primary-dark/70 dark:text-dark-text-secondary">
                  Cantidad
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formCantidad}
                  onChange={(e) => setFormCantidad(stripNonDigitsAllowDecimal(e.target.value))}
                  placeholder="Ej: 3"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-primary-dark/70 dark:text-dark-text-secondary">
                  Precio promoción
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formPrecio}
                  onChange={(e) => setFormPrecio(stripNonDigits(e.target.value))}
                  placeholder="Ej: 900"
                  className="input-field"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-primary/30 px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/5 dark:border-dark-border dark:text-white dark:hover:bg-dark-hover"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleCrear()}
                disabled={saving}
                className="btn-primary"
              >
                Crear promoción
              </button>
            </div>
          </div>
        )}
      </div>

      {promocionesFiltradas.length === 0 ? (
        <div className="card">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Tag className="mb-3 h-12 w-12 text-primary/30 dark:text-dark-text-secondary" />
            <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              {busqueda.trim() ? 'No hay promociones que coincidan' : 'No hay promociones activas'}
            </p>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-primary/5 dark:bg-dark-hover">
                <tr className="text-left text-primary-dark dark:text-white">
                  <th className="px-4 py-3 font-semibold">Producto</th>
                  <th className="px-4 py-3 font-semibold text-center">Cantidad</th>
                  <th className="px-4 py-3 font-semibold">Precio promo</th>
                  <th className="px-4 py-3 font-semibold">Destino</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {promocionesFiltradas.map((promo) => (
                  <tr key={promo.id} className="border-t border-primary/10 dark:border-dark-border">
                    <td className="px-4 py-3 font-medium text-primary-dark dark:text-white">
                      {promo.producto}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary-dark dark:bg-dark-hover dark:text-white">
                        {promo.cantidad}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-green-600 dark:text-green-400">
                      {formatCurrency(promo.precio)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${DESTINO_LABELS[promo.destino].color}`}
                      >
                        {DESTINO_LABELS[promo.destino].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(promo)}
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
      )}

      {confirmDelete && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <h3 className="mb-2 text-lg font-semibold text-primary-dark dark:text-white">
                Eliminar promoción
              </h3>
              <p className="mb-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                ¿Eliminar la promoción de <strong>{confirmDelete.cantidad} {confirmDelete.producto}</strong> por{' '}
                <strong>{formatCurrency(confirmDelete.precio)}</strong>?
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
