'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import ModalPortal from '@/components/ModalPortal';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';
import ConfirmationModal from '@/components/ConfirmationModal';

type Gasto = {
  id: string;
  anio: number;
  mes: number;
  concepto: string;
  detalle: string | null;
  forma_pago: string;
  monto: number;
  observaciones: string | null;
  created_at: string;
};

type GastoForm = {
  anio: number;
  mes: number;
  concepto: string;
  detalle: string;
  forma_pago: string;
  monto: string;
  observaciones: string;
};

const MESES = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

const CONCEPTOS_DEFAULT = [
  'Casa',
  'Cuenta Marcela',
  'Gastos generales',
  'Gastos sucursal',
  'Mantenimiento',
  'Otros gastos Panadería',
  'Semanal',
  'Gastos personales',
  'Proveedores',
  'Servicios Panadería',
];

const FORMAS_PAGO_DEFAULT = [
  'Cheque BBVA',
  'Depósito Macro',
  'Efectivo',
  'Transferencia Macro',
  'Transferencia SAS',
  'Transferencia Mercado Pago Panadería',
  'Transferencia Mercado Pago Yerba Buena',
  'Transferencia BBVA',
  'Servicios Panadería',
];

const createInitialForm = (): GastoForm => {
  const now = new Date();
  return {
    anio: now.getFullYear(),
    mes: now.getMonth() + 1,
    concepto: '',
    detalle: '',
    forma_pago: '',
    monto: '',
    observaciones: '',
  };
};

export default function GastosPage() {
  const { isAdmin, isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [items, setItems] = useState<Gasto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<GastoForm>(createInitialForm);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Gasto | null>(null);

  const fetchGastos = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any)
        .from('gastos')
        .select('*')
        .order('anio', { ascending: false })
        .order('mes', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      setItems((data ?? []) as Gasto[]);
    } catch (error) {
      console.error('Error cargando gastos:', error);
      showToast('No se pudieron cargar los gastos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin && !isDeveloper) return;
    void fetchGastos();
  }, [isAdmin, isDeveloper, fetchGastos]);

  const conceptosOptions = useMemo(() => {
    const dynamic = Array.from(new Set(items.map((item) => item.concepto).filter(Boolean)));
    return Array.from(new Set([...CONCEPTOS_DEFAULT, ...dynamic]));
  }, [items]);

  const formaPagoOptions = useMemo(() => {
    const dynamic = Array.from(new Set(items.map((item) => item.forma_pago).filter(Boolean)));
    return Array.from(new Set([...FORMAS_PAGO_DEFAULT, ...dynamic]));
  }, [items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) =>
      [item.anio, item.mes, item.concepto, item.detalle, item.forma_pago, item.observaciones]
        .map((value) => String(value ?? '').toLowerCase())
        .some((value) => value.includes(term))
    );
  }, [items, query]);

  const resumenMensual = useMemo(() => {
    const map = new Map<string, { anio: number; mes: number; total: number }>();
    items.forEach((item) => {
      const key = `${item.anio}-${item.mes}`;
      const prev = map.get(key);
      if (prev) {
        prev.total += Number(item.monto ?? 0);
      } else {
        map.set(key, { anio: item.anio, mes: item.mes, total: Number(item.monto ?? 0) });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.anio !== b.anio) return b.anio - a.anio;
      return b.mes - a.mes;
    });
  }, [items]);

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setEditingId(null);
    setForm(createInitialForm());
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(createInitialForm());
    setIsModalOpen(true);
  };

  const openEditModal = (item: Gasto) => {
    setEditingId(item.id);
    setForm({
      anio: item.anio,
      mes: item.mes,
      concepto: item.concepto,
      detalle: item.detalle ?? '',
      forma_pago: item.forma_pago,
      monto: String(Number(item.monto ?? 0)),
      observaciones: item.observaciones ?? '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    const concepto = form.concepto.trim();
    const formaPago = form.forma_pago.trim();
    const monto = Number(form.monto);

    if (!concepto || !formaPago || !Number.isFinite(monto)) {
      showToast('Completa concepto, forma de pago y monto.', 'error');
      return;
    }
    if (monto < 0) {
      showToast('El monto debe ser mayor o igual a 0.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        anio: form.anio,
        mes: form.mes,
        concepto,
        detalle: form.detalle.trim() || null,
        forma_pago: formaPago,
        monto: Number(monto.toFixed(2)),
        observaciones: form.observaciones.trim() || null,
      };

      if (editingId) {
        const { error } = await (supabase as any).from('gastos').update(payload).eq('id', editingId);
        if (error) throw error;
        showToast('Gasto actualizado.', 'success');
      } else {
        const { error } = await (supabase as any).from('gastos').insert(payload);
        if (error) throw error;
        showToast('Gasto agregado.', 'success');
      }

      closeModal();
      await fetchGastos();
    } catch (error) {
      console.error('Error guardando gasto:', error);
      showToast('No se pudo guardar el gasto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      const { error } = await (supabase as any).from('gastos').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      showToast('Gasto eliminado.', 'success');
      await fetchGastos();
      setDeleteTarget(null);
    } catch (error) {
      console.error('Error eliminando gasto:', error);
      showToast('No se pudo eliminar el gasto.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (!isAdmin && !isDeveloper) {
    return (
      <div className="app-module max-w-3xl mx-auto py-12">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Acceso restringido</h1>
          <p className="text-slate-600 dark:text-slate-400">Solo administradores y desarrolladores pueden acceder.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module max-w-screen-2xl mx-auto space-y-6">
      <header className="module-hero flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Gastos</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Registro y control mensual de gastos.</p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary inline-flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Agregar nuevo gasto
        </button>
      </header>

      <section className="card space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
            placeholder="Buscar por año, mes, concepto, forma de pago o detalle..."
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Cargando gastos...</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No hay gastos registrados.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Año</th>
                  <th className="px-3 py-2 text-left font-semibold">Mes</th>
                  <th className="px-3 py-2 text-left font-semibold">Concepto</th>
                  <th className="px-3 py-2 text-left font-semibold">Detalle</th>
                  <th className="px-3 py-2 text-left font-semibold">Forma de pago</th>
                  <th className="px-3 py-2 text-right font-semibold">Monto</th>
                  <th className="px-3 py-2 text-left font-semibold">Observaciones</th>
                  <th className="px-3 py-2 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="px-3 py-2">{item.anio}</td>
                    <td className="px-3 py-2">{MESES.find((mes) => mes.value === item.mes)?.label ?? item.mes}</td>
                    <td className="px-3 py-2">{item.concepto}</td>
                    <td className="px-3 py-2">{item.detalle || '-'}</td>
                    <td className="px-3 py-2">{item.forma_pago}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatCurrency(Number(item.monto ?? 0))}</td>
                    <td className="px-3 py-2">{item.observaciones || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="btn-icon btn-icon-sm btn-icon-ghost text-slate-700 dark:text-slate-200"
                          title="Editar gasto"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          disabled={deletingId === item.id}
                          className="btn-icon btn-icon-sm btn-icon-ghost text-rose-600 dark:text-rose-300"
                          title="Eliminar gasto"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Resumen mensual</h2>
        {resumenMensual.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Todavia no hay datos para el resumen mensual.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Período</th>
                  <th className="px-3 py-2 text-right font-semibold">Total gastos</th>
                </tr>
              </thead>
              <tbody>
                {resumenMensual.map((row) => (
                  <tr key={`${row.anio}-${row.mes}`} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="px-3 py-2">
                      {MESES.find((mes) => mes.value === row.mes)?.label ?? row.mes} {row.anio}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatCurrency(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-4xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingId ? 'Editar gasto' : 'Agregar nuevo gasto'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="btn-icon btn-icon-sm btn-icon-ghost text-slate-700 dark:text-slate-200"
                title="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="label-field">Año</label>
                <input
                  type="number"
                  value={form.anio}
                  onChange={(e) => setForm((prev) => ({ ...prev, anio: Number(e.target.value) || prev.anio }))}
                  className="input-field"
                />
              </div>
              <div className="space-y-1">
                <label className="label-field">Mes</label>
                <select
                  value={form.mes}
                  onChange={(e) => setForm((prev) => ({ ...prev, mes: Number(e.target.value) }))}
                  className="input-field"
                >
                  {MESES.map((mes) => (
                    <option key={mes.value} value={mes.value}>
                      {mes.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="label-field">Concepto</label>
                <ProductCombobox
                  value={form.concepto}
                  options={conceptosOptions.map((option) => ({ id: option, nombre: option }))}
                  onChange={(value) => setForm((prev) => ({ ...prev, concepto: value }))}
                  allowCustomValue
                  forceDarkText
                  placeholder="Selecciona o escribe"
                  className="input-field"
                />
              </div>
              <div className="space-y-1">
                <label className="label-field">Forma de pago</label>
                <ProductCombobox
                  value={form.forma_pago}
                  options={formaPagoOptions.map((option) => ({ id: option, nombre: option }))}
                  onChange={(value) => setForm((prev) => ({ ...prev, forma_pago: value }))}
                  allowCustomValue
                  forceDarkText
                  placeholder="Selecciona o escribe"
                  className="input-field"
                />
              </div>
              <div className="space-y-1 lg:col-span-2">
                <label className="label-field">Detalle</label>
                <input
                  value={form.detalle}
                  onChange={(e) => setForm((prev) => ({ ...prev, detalle: e.target.value }))}
                  className="input-field"
                  placeholder="Detalle del gasto"
                />
              </div>
              <div className="space-y-1">
                <label className="label-field">Monto</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.monto}
                    onChange={(e) => setForm((prev) => ({ ...prev, monto: e.target.value }))}
                    className="input-field pl-7"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="label-field">Observaciones</label>
                <input
                  value={form.observaciones}
                  onChange={(e) => setForm((prev) => ({ ...prev, observaciones: e.target.value }))}
                  className="input-field"
                  placeholder="Opcional"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={closeModal} disabled={saving} className="btn-secondary">
                Cancelar
              </button>
              <button type="button" onClick={() => void handleSave()} disabled={saving} className="btn-primary inline-flex items-center gap-2">
                <Save className="h-4 w-4" />
                {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar gasto'}
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Eliminar gasto"
        message={deleteTarget ? `Se eliminara el gasto "${deleteTarget.concepto}".` : ''}
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
        forceDarkText
      />

      <ToastContainer />
    </div>
  );
}
