'use client';

import { useState, useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { formatCurrency } from '@/lib/format';

type Destino = 'reventa' | 'salon' | 'empleados' | 'fiestas';

interface Categoria {
  nombre: string;
  cantidad: number;
}

interface ProductoPreview {
  nombre: string;
  precioActual: number;
  precioNuevo: number;
}

interface AjusteMasivoModalProps {
  isOpen: boolean;
  onClose: () => void;
  categoriasFiestas: Categoria[];
  categoriasCatalogo: Categoria[];
  preciosFiestas: { variedad: string; precio: number; categoria?: string | null }[];
  preciosReventa: { nombre: string; precio: number; categoria?: string | null }[];
  preciosSalon: { nombre: string; precio: number; categoria?: string | null }[];
  preciosEmpleados: { nombre: string; precio: number; categoria?: string | null }[];
  onAjustarFiestas: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarReventa: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarSalon: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarEmpleados: (categoria: string, porcentaje: number) => Promise<void>;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function AjusteMasivoModal({
  isOpen,
  onClose,
  categoriasFiestas,
  categoriasCatalogo,
  preciosFiestas,
  preciosReventa,
  preciosSalon,
  preciosEmpleados,
  onAjustarFiestas,
  onAjustarReventa,
  onAjustarSalon,
  onAjustarEmpleados,
  onShowToast,
}: AjusteMasivoModalProps) {
  const [destino, setDestino] = useState<Destino>('reventa');
  const [categoria, setCategoria] = useState('');
  const [porcentaje, setPorcentaje] = useState('');
  const [saving, setSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const categorias = destino === 'fiestas' ? categoriasFiestas : categoriasCatalogo;

  const porcentajeNum = Number(porcentaje) || 0;
  const esCambioGrande = Math.abs(porcentajeNum) > 50;

  const preview = useMemo<ProductoPreview[]>(() => {
    if (!categoria || porcentajeNum === 0) return [];

    let productos: { nombre: string; precio: number }[] = [];

    if (destino === 'fiestas') {
      productos = preciosFiestas
        .filter((p) => (p.categoria ?? '') === categoria)
        .map((p) => ({ nombre: p.variedad, precio: p.precio }));
    } else if (destino === 'reventa') {
      productos = preciosReventa
        .filter((p) => (p.categoria ?? '') === categoria)
        .map((p) => ({ nombre: p.nombre, precio: p.precio }));
    } else if (destino === 'empleados') {
      productos = preciosEmpleados
        .filter((p) => (p.categoria ?? '') === categoria)
        .map((p) => ({ nombre: p.nombre, precio: p.precio }));
    } else {
      productos = preciosSalon
        .filter((p) => (p.categoria ?? '') === categoria)
        .map((p) => ({ nombre: p.nombre, precio: p.precio }));
    }

    return productos.map((p) => ({
      nombre: p.nombre,
      precioActual: p.precio,
      precioNuevo: Math.round(p.precio * (1 + porcentajeNum / 100)),
    }));
  }, [destino, categoria, porcentajeNum, preciosFiestas, preciosReventa, preciosSalon]);

  const handleSubmit = async () => {
    if (!categoria || porcentajeNum === 0) return;

    if (esCambioGrande && !showConfirm) {
      setShowConfirm(true);
      return;
    }

    setSaving(true);
    try {
      if (destino === 'fiestas') {
        await onAjustarFiestas(categoria, porcentajeNum);
      } else if (destino === 'reventa') {
        await onAjustarReventa(categoria, porcentajeNum);
      } else if (destino === 'empleados') {
        await onAjustarEmpleados(categoria, porcentajeNum);
      } else {
        await onAjustarSalon(categoria, porcentajeNum);
      }
      onShowToast(`Precios de ${categoria} ajustados ${porcentajeNum > 0 ? '+' : ''}${porcentajeNum}%`, 'success');
      handleClose();
    } catch {
      onShowToast('Error al ajustar precios', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setDestino('reventa');
    setCategoria('');
    setPorcentaje('');
    setShowConfirm(false);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Ajuste Masivo de Precios" size="lg">
      {showConfirm ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg bg-yellow-50 p-4 dark:bg-yellow-900/20">
            <AlertTriangle className="h-5 w-5 flex-shrink-0 text-yellow-600 dark:text-yellow-400" />
            <div>
              <p className="font-medium text-yellow-800 dark:text-yellow-300">Cambio significativo</p>
              <p className="mt-1 text-sm text-yellow-700 dark:text-yellow-400">
                Estás por aplicar un cambio de{' '}
                <strong>
                  {porcentajeNum > 0 ? '+' : ''}
                  {porcentajeNum}%
                </strong>{' '}
                a {preview.length} productos en <strong>{categoria}</strong>.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowConfirm(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? 'Aplicando...' : 'Confirmar cambio'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
              Destino
            </label>
            <div className="flex gap-2">
              {(['reventa', 'salon', 'empleados', 'fiestas'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDestino(d);
                    setCategoria('');
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    destino === d
                      ? 'bg-primary text-white'
                      : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
                  }`}
                >
                  {d === 'reventa' ? 'Reventa' : d === 'salon' ? 'Salón' : 'Fiestas'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
              Categoría
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
            >
              <option value="">Seleccionar categoría</option>
              {categorias.map((cat) => (
                <option key={cat.nombre} value={cat.nombre}>
                  {cat.nombre} ({cat.cantidad} productos)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
              Porcentaje de ajuste
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value)}
                placeholder="Ej: 10 o -5"
                className="w-32 rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
              />
              <span className="text-sm text-primary-dark dark:text-white">%</span>
              <div className="flex gap-1">
                {[5, 10, 15, -5, -10].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPorcentaje(String(p))}
                    className="rounded px-2 py-1 text-xs font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
                  >
                    {p > 0 ? '+' : ''}
                    {p}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {preview.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-primary-dark dark:text-white">
                Vista previa ({preview.length} productos)
              </p>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-primary/10 dark:border-dark-border">
                <table className="min-w-full text-xs">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr>
                      <th className="px-2 py-1.5 text-left font-medium text-primary-dark dark:text-white">
                        Producto
                      </th>
                      <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                        Actual
                      </th>
                      <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                        Nuevo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 10).map((p) => (
                      <tr key={p.nombre} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-2 py-1.5 text-primary-dark dark:text-white">{p.nombre}</td>
                        <td className="px-2 py-1.5 text-right text-primary-dark/70 dark:text-dark-text-secondary">
                          {formatCurrency(p.precioActual)}
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-medium ${
                            p.precioNuevo > p.precioActual
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatCurrency(p.precioNuevo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.length > 10 && (
                  <p className="px-2 py-1.5 text-center text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                    ... y {preview.length - 10} más
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving || !categoria || porcentajeNum === 0}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? 'Aplicando...' : 'Aplicar ajuste'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
