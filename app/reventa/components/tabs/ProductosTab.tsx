'use client';

import { formatCurrency } from '@/lib/format';

interface ProductosTabProps {
  productosHook: {
    productos: any[];
    loading: boolean;
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export function ProductosTab({ productosHook }: ProductosTabProps) {
  const { productos, loading } = productosHook;

  return (
    <section className="card space-y-4">
      <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
        Productos
      </p>
      <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
        Catálogo para revendedores
      </h2>

      <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-0 dark:border-dark-border dark:bg-dark-card">
        {loading ? (
          <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando productos de reventa...
          </p>
        ) : productos.length === 0 ? (
          <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay productos configurados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-primary-darker/20 dark:border-dark-border bg-white/70 dark:bg-dark-hover">
                  <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">
                    Producto
                  </th>
                  <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">
                    Precio revendedor
                  </th>
                </tr>
              </thead>
              <tbody>
                {productos.map((producto) => (
                  <tr
                    key={producto.id}
                    className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"
                  >
                    <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">
                      {producto.nombre}
                    </td>
                    <td className="px-4 py-2 text-primary-dark dark:text-white">
                      {formatCurrency(producto.precio)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
