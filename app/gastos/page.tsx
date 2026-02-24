'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';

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
  'Otros gastos Panaderia',
  'Semanal',
  'Gastos personales',
  'Proveedores',
  'Servicios Panaderia',
];

const FORMAS_PAGO_DEFAULT = [
  'Cheque BBVA',
  'Deposito Macro',
  'Efectivo',
  'Transferencia Macro',
  'Transferencia SAS',
  'Transferencia Mercado Pago Panaderia',
  'Transferencia Mercado Pago Yerba Buena',
  'Transferencia BBVA',
  'Servicios Panaderia',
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
    const map = new Map<string, number>();
    items.forEach((item) => {
      const key = `${item.anio}-${String(item.mes).padStart(2, '0')}`;
      map.set(key, (map.get(key) ?? 0) + Number(item.monto ?? 0));
    });
    return Array.from(map.entries())
      .map(([periodo, total]) => ({
        periodo,
        total,
      }))
      .sort((a, b) => b.periodo.localeCompare(a.periodo));
  }, [items]);

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);

  const handleCreate = async () => {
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
      const { error } = await (supabase as any).from('gastos').insert({
        anio: form.anio,
        mes: form.mes,
        concepto,
        detalle: form.detalle.trim() || null,
        forma_pago: formaPago,
        monto: Number(monto.toFixed(2)),
        observaciones: form.observaciones.trim() || null,
      });
      if (error) throw error;
      showToast('Gasto agregado.', 'success');
      setForm(createInitialForm());
      await fetchGastos();
    } catch (error) {
      console.error('Error creando gasto:', error);
      showToast('No se pudo guardar el gasto.', 'error');
    } finally {
      setSaving(false);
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
      <header className="module-hero space-y-1">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Gastos</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Registro y control mensual de gastos.</p>
      </header>

      <section className="card space-y-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="label-field">Ano</label>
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
            <input
              list="gastos-conceptos"
              value={form.concepto}
              onChange={(e) => setForm((prev) => ({ ...prev, concepto: e.target.value }))}
              className="input-field"
              placeholder="Selecciona o escribe"
            />
            <datalist id="gastos-conceptos">
              {conceptosOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1">
            <label className="label-field">Forma de pago</label>
            <input
              list="gastos-formas-pago"
              value={form.forma_pago}
              onChange={(e) => setForm((prev) => ({ ...prev, forma_pago: e.target.value }))}
              className="input-field"
              placeholder="Selecciona o escribe"
            />
            <datalist id="gastos-formas-pago">
              {formaPagoOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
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
            <label className="label-field">Monto (ARS)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.monto}
              onChange={(e) => setForm((prev) => ({ ...prev, monto: e.target.value }))}
              className="input-field"
              placeholder="0.00"
            />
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
        <div>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={saving}
            className="btn-primary inline-flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Agregar nuevo gasto'}
          </button>
        </div>
      </section>

      <section className="card space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
            placeholder="Buscar por anio, mes, concepto, forma de pago o detalle..."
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
                  <th className="px-3 py-2 text-left font-semibold">Ano</th>
                  <th className="px-3 py-2 text-left font-semibold">Mes</th>
                  <th className="px-3 py-2 text-left font-semibold">Concepto</th>
                  <th className="px-3 py-2 text-left font-semibold">Detalle</th>
                  <th className="px-3 py-2 text-left font-semibold">Forma de pago</th>
                  <th className="px-3 py-2 text-right font-semibold">Monto</th>
                  <th className="px-3 py-2 text-left font-semibold">Observaciones</th>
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
                  <th className="px-3 py-2 text-left font-semibold">Periodo</th>
                  <th className="px-3 py-2 text-right font-semibold">Total gastos</th>
                </tr>
              </thead>
              <tbody>
                {resumenMensual.map((row) => (
                  <tr key={row.periodo} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="px-3 py-2">{row.periodo}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatCurrency(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ToastContainer />
    </div>
  );
}
