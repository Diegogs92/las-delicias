'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import type { RawMaterial, MovementType } from '@/types/stock';
import ModalPortal from '@/components/ModalPortal';

type QuickMovementType = 'IN' | 'OUT';

interface MovementRow {
  id: string;
  material_id: string;
  type: MovementType;
  quantity: number;
  reason?: string | null;
  created_at: string;
  material?: {
    name?: string | null;
    unit?: string | null;
  } | null;
}

export default function StockPage() {
  const { isDeveloper, userName } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [movementType, setMovementType] = useState<QuickMovementType | null>(null);
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [showCreateMaterialModal, setShowCreateMaterialModal] = useState(false);
  const [newMaterialName, setNewMaterialName] = useState('');
  const [newMaterialUnit, setNewMaterialUnit] = useState('');
  const [creatingMaterial, setCreatingMaterial] = useState(false);
  const [editingMovement, setEditingMovement] = useState<MovementRow | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [materialsRes, movementsRes] = await Promise.all([
        (supabase as any).from('raw_materials').select('*').order('name', { ascending: true }),
        (supabase as any)
          .from('stock_movements')
          .select('id, material_id, type, quantity, reason, created_at, material:raw_materials(name, unit)')
          .order('created_at', { ascending: false })
          .limit(12),
      ]);

      if (materialsRes.error) throw materialsRes.error;
      if (movementsRes.error) throw movementsRes.error;

      setMaterials((materialsRes.data || []) as RawMaterial[]);
      setMovements((movementsRes.data || []) as MovementRow[]);
    } catch (error) {
      console.error('Error loading stock data:', error);
      showToast('No se pudo cargar stock.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  const filteredMaterials = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return materials;
    return materials.filter((m) => m.name.toLowerCase().includes(term));
  }, [materials, search]);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) || null,
    [materials, selectedMaterialId]
  );

  const openMovementModal = (type: QuickMovementType) => {
    setMovementType(type);
    setSelectedMaterialId('');
    setQuantity('');
    setReason('');
    setShowMovementModal(true);
  };

  const closeMovementModal = () => {
    if (saving) return;
    setShowMovementModal(false);
    setMovementType(null);
  };

  const closeCreateMaterialModal = () => {
    if (creatingMaterial) return;
    setShowCreateMaterialModal(false);
    setNewMaterialName('');
    setNewMaterialUnit('');
  };

  const submitNewMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newMaterialName.trim();
    const unit = newMaterialUnit.trim();

    if (!name) {
      showToast('Ingresa el nombre de la materia prima.', 'error');
      return;
    }
    if (!unit) {
      showToast('Ingresa la unidad de medida.', 'error');
      return;
    }

    setCreatingMaterial(true);
    try {
      const { error } = await (supabase as any).from('raw_materials').insert([
        {
          name,
          unit,
          quantity: 0,
          min_stock: 0,
          cost: 0,
          category: 'General',
        },
      ]);
      if (error) throw error;

      showToast('Materia prima creada.', 'success');
      closeCreateMaterialModal();
      await fetchData();
    } catch (error) {
      console.error('Error creating raw material:', error);
      showToast('No se pudo crear la materia prima.', 'error');
    } finally {
      setCreatingMaterial(false);
    }
  };

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementType) return;

    const material = selectedMaterial;
    const qty = Number(quantity);

    if (!material) {
      showToast('Selecciona una materia prima.', 'error');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Ingresa una cantidad válida.', 'error');
      return;
    }
    if (movementType === 'OUT' && qty > Number(material.quantity || 0)) {
      showToast('No hay stock suficiente para ese egreso.', 'error');
      return;
    }

    const newQuantity =
      movementType === 'IN'
        ? Number(material.quantity || 0) + qty
        : Number(material.quantity || 0) - qty;

    setSaving(true);
    try {
      const { error: movementError } = await (supabase as any).from('stock_movements').insert([
        {
          material_id: material.id,
          type: movementType,
          quantity: qty,
          reason: reason.trim() || (movementType === 'IN' ? 'Ingreso manual' : 'Egreso manual'),
          user_id: userName || null,
        },
      ]);
      if (movementError) throw movementError;

      const { error: updateError } = await (supabase as any)
        .from('raw_materials')
        .update({ quantity: newQuantity })
        .eq('id', material.id);
      if (updateError) throw updateError;

      showToast(
        movementType === 'IN' ? 'Ingreso registrado correctamente.' : 'Egreso registrado correctamente.',
        'success'
      );

      closeMovementModal();
      await fetchData();
    } catch (error) {
      console.error('Error saving stock movement:', error);
      showToast('No se pudo registrar el movimiento.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const movementSignedQuantity = (movement: MovementRow) => {
    if (movement.type === 'IN') return Number(movement.quantity || 0);
    if (movement.type === 'OUT') return -Number(movement.quantity || 0);
    return 0;
  };

  const applyMaterialDelta = async (materialId: string, delta: number) => {
    const { data: materialData, error: readError } = await (supabase as any)
      .from('raw_materials')
      .select('quantity')
      .eq('id', materialId)
      .single();
    if (readError) throw readError;

    const currentQuantity = Number(materialData?.quantity || 0);
    const nextQuantity = currentQuantity + delta;
    if (nextQuantity < 0) {
      throw new Error('La operación dejaría stock negativo.');
    }

    const { error: updateError } = await (supabase as any)
      .from('raw_materials')
      .update({ quantity: nextQuantity })
      .eq('id', materialId);
    if (updateError) throw updateError;
  };

  const openEditMovementModal = (movement: MovementRow) => {
    if (movement.type === 'ADJUSTMENT') {
      showToast('Los ajustes no se editan desde esta vista.', 'info');
      return;
    }
    setEditingMovement(movement);
    setEditQuantity(String(movement.quantity || ''));
    setEditReason(movement.reason || '');
  };

  const closeEditMovementModal = () => {
    if (savingEdit) return;
    setEditingMovement(null);
    setEditQuantity('');
    setEditReason('');
  };

  const submitEditMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMovement) return;

    const qty = Number(editQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Ingresa una cantidad válida.', 'error');
      return;
    }

    const oldSigned = movementSignedQuantity(editingMovement);
    const newSigned = editingMovement.type === 'IN' ? qty : -qty;
    const delta = newSigned - oldSigned;

    setSavingEdit(true);
    try {
      if (delta !== 0) {
        await applyMaterialDelta(editingMovement.material_id, delta);
      }

      const { error: movementError } = await (supabase as any)
        .from('stock_movements')
        .update({
          quantity: qty,
          reason: editReason.trim() || null,
        })
        .eq('id', editingMovement.id);

      if (movementError) {
        if (delta !== 0) {
          await applyMaterialDelta(editingMovement.material_id, -delta);
        }
        throw movementError;
      }

      showToast('Movimiento actualizado.', 'success');
      closeEditMovementModal();
      await fetchData();
    } catch (error: any) {
      console.error('Error editing stock movement:', error);
      showToast(error?.message || 'No se pudo editar el movimiento.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteMovement = async (movement: MovementRow) => {
    if (movement.type === 'ADJUSTMENT') {
      showToast('Los ajustes no se eliminan desde esta vista.', 'info');
      return;
    }

    const ok = window.confirm('¿Eliminar este movimiento?');
    if (!ok) return;

    const reverseDelta = -movementSignedQuantity(movement);
    setDeletingMovementId(movement.id);
    try {
      if (reverseDelta !== 0) {
        await applyMaterialDelta(movement.material_id, reverseDelta);
      }

      const { error: deleteError } = await (supabase as any)
        .from('stock_movements')
        .delete()
        .eq('id', movement.id);

      if (deleteError) {
        if (reverseDelta !== 0) {
          await applyMaterialDelta(movement.material_id, -reverseDelta);
        }
        throw deleteError;
      }

      showToast('Movimiento eliminado.', 'success');
      await fetchData();
    } catch (error: any) {
      console.error('Error deleting stock movement:', error);
      showToast(error?.message || 'No se pudo eliminar el movimiento.', 'error');
    } finally {
      setDeletingMovementId(null);
    }
  };

  if (!isDeveloper) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-slate-500">Acceso restringido.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-white">
      <ToastContainer />

      <div className="mx-auto w-full max-w-screen-2xl space-y-5">
        <header className="module-hero flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary dark:text-dark-accent" />
              <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Stock</h1>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Ingreso y egreso de materia prima.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateMaterialModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" />
            Materia prima
          </button>
        </header>

        <section className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => openMovementModal('IN')}
            className="group flex min-h-[130px] items-center justify-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-100 text-emerald-800 shadow-sm transition hover:scale-[1.01] hover:bg-emerald-200 active:scale-[0.99] dark:border-emerald-800/50 dark:bg-emerald-900/25 dark:text-emerald-300"
          >
            <ArrowDownLeft className="h-8 w-8" />
            <span className="text-3xl font-black tracking-[0.06em]">INGRESO</span>
          </button>
          <button
            type="button"
            onClick={() => openMovementModal('OUT')}
            className="group flex min-h-[130px] items-center justify-center gap-3 rounded-2xl border border-rose-300 bg-rose-100 text-rose-800 shadow-sm transition hover:scale-[1.01] hover:bg-rose-200 active:scale-[0.99] dark:border-rose-800/50 dark:bg-rose-900/25 dark:text-rose-300"
          >
            <ArrowUpRight className="h-8 w-8" />
            <span className="text-3xl font-black tracking-[0.06em]">EGRESO</span>
          </button>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar materia prima..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Cargando materias primas...</div>
          ) : filteredMaterials.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">No hay materias primas para mostrar.</div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredMaterials.map((material) => (
                <div
                  key={material.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{material.name}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Stock: <span className="font-bold text-slate-700 dark:text-slate-200">{material.quantity}</span> {material.unit}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-slate-500">Últimos movimientos</h2>
          {movements.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Todavía no hay movimientos registrados.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {movements.map((movement) => {
                const isIn = movement.type === 'IN';
                const isAdjustment = movement.type === 'ADJUSTMENT';
                return (
                  <div
                    key={movement.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      isAdjustment
                        ? 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40'
                        : isIn
                        ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-900/20'
                        : 'border-rose-200 bg-rose-50 dark:border-rose-900/40 dark:bg-rose-900/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {movement.material?.name || 'Materia prima'}
                      </p>
                      <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                        {movement.reason || '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-black ${
                        isAdjustment
                          ? 'text-slate-700 dark:text-slate-200'
                          : isIn
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                      }`}>
                        {isAdjustment ? '±' : isIn ? '+' : '-'}{movement.quantity} {movement.material?.unit || ''}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(movement.created_at).toLocaleString('es-AR')}
                      </p>
                      <div className="mt-1.5 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditMovementModal(movement)}
                          disabled={isAdjustment}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMovement(movement)}
                          disabled={isAdjustment || deletingMovementId === movement.id}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-900/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          {deletingMovementId === movement.id ? 'Eliminando...' : 'Eliminar'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {showMovementModal && movementType && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={closeMovementModal}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className={`text-xl font-black ${movementType === 'IN' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                  {movementType === 'IN' ? 'INGRESO' : 'EGRESO'} de materia prima
                </h3>
                <button
                  type="button"
                  onClick={closeMovementModal}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={submitMovement} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Materia prima
                  </label>
                  <select
                    required
                    value={selectedMaterialId}
                    onChange={(e) => setSelectedMaterialId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Seleccionar...</option>
                    {materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {selectedMaterial && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Stock actual: {selectedMaterial.quantity} {selectedMaterial.unit}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Observación (opcional)
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                    placeholder={movementType === 'IN' ? 'Ej: compra recibida' : 'Ej: uso en producción'}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeMovementModal}
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className={`rounded-lg px-4 py-2 text-sm font-bold text-white shadow-sm transition disabled:opacity-60 ${
                      movementType === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {saving ? 'Guardando...' : movementType === 'IN' ? 'Confirmar ingreso' : 'Confirmar egreso'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {showCreateMaterialModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={closeCreateMaterialModal}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-xl font-black text-slate-900 dark:text-white">Nueva materia prima</h3>
                <button
                  type="button"
                  onClick={closeCreateMaterialModal}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={submitNewMaterial} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Nombre
                  </label>
                  <input
                    type="text"
                    required
                    value={newMaterialName}
                    onChange={(e) => setNewMaterialName(e.target.value)}
                    placeholder="Ej: Harina 000"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Unidad de medida
                  </label>
                  <input
                    type="text"
                    required
                    value={newMaterialUnit}
                    onChange={(e) => setNewMaterialUnit(e.target.value)}
                    placeholder="Ej: kg, lt, un"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeCreateMaterialModal}
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creatingMaterial}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-primary-dark disabled:opacity-60"
                  >
                    {creatingMaterial ? 'Guardando...' : 'Crear materia prima'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {editingMovement && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={closeEditMovementModal}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-xl font-black text-slate-900 dark:text-white">Editar movimiento</h3>
                <button
                  type="button"
                  onClick={closeEditMovementModal}
                  className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={submitEditMovement} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Tipo
                  </label>
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {editingMovement.type === 'IN' ? 'Ingreso' : 'Egreso'}
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Observación
                  </label>
                  <textarea
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closeEditMovementModal}
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-primary-dark disabled:opacity-60"
                  >
                    {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
