'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Package, Pencil, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import type { RawMaterial, MovementType, StockParametroCatalogo } from '@/types/stock';
import ModalPortal from '@/components/ModalPortal';

type QuickMovementType = 'IN' | 'OUT';
type StockViewFilter = 'WITH_STOCK' | 'WITHOUT_STOCK' | 'ALL';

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

interface MovementCatalogMaterial {
  catalog_id: string;
  material_id: string | null;
  name: string;
  envase?: string | null;
  cantidad_por_envase?: number | null;
  peso_tamano_por_unidad?: number | null;
  unidad_presentacion?: string | null;
  quantity: number;
  unit: string;
}

export default function StockPage() {
  const { isDeveloper, userName } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [catalog, setCatalog] = useState<StockParametroCatalogo[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockViewFilter>('WITH_STOCK');

  const [movementType, setMovementType] = useState<QuickMovementType | null>(null);
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [movementSearch, setMovementSearch] = useState('');
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingMovement, setEditingMovement] = useState<MovementRow | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null);

  const formatDecimal = useCallback((value: number) => {
    if (!Number.isFinite(value)) return '';
    const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
    const fixed = Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toFixed(2).replace(/\.?0+$/, '');
    return fixed.replace('.', ',');
  }, []);

  const formatStockPresentation = useCallback(({
    envase,
    cantidad,
    pesoTamano,
    unidad,
  }: {
    envase?: string | null;
    cantidad?: number | null;
    pesoTamano?: number | null;
    unidad?: string | null;
  }) => {
    const envaseLabel = (envase || '').trim();
    const hasCantidad = typeof cantidad === 'number' && Number.isFinite(cantidad);
    const hasPeso = typeof pesoTamano === 'number' && Number.isFinite(pesoTamano);
    const unitLabel = (unidad || '').trim();

    let detail = '';
    if (hasCantidad && hasPeso) {
      detail = `${formatDecimal(Number(cantidad))} x ${formatDecimal(Number(pesoTamano))}${unitLabel ? ` ${unitLabel}` : ''}`;
    } else if (hasPeso) {
      detail = `${formatDecimal(Number(pesoTamano))}${unitLabel ? ` ${unitLabel}` : ''}`;
    } else if (hasCantidad) {
      detail = `${formatDecimal(Number(cantidad))} un`;
    } else if (unitLabel) {
      detail = unitLabel;
    }

    if (envaseLabel && detail) return `${envaseLabel} - ${detail}`;
    return envaseLabel || detail || null;
  }, [formatDecimal]);

  const formatEnvaseLabel = useCallback((envase: string, amount: number) => {
    const normalized = envase.trim().toLowerCase();
    if (!normalized) return '';

    const isSingular = Math.abs(amount - 1) < 0.000001;
    if (isSingular) return normalized;
    if (normalized.endsWith('z')) return `${normalized.slice(0, -1)}ces`;
    if (normalized.endsWith('s')) return normalized;
    return `${normalized}s`;
  }, []);

  const formatStockLabel = useCallback(({
    quantity,
    unit,
    envase,
    cantidadPorEnvase,
    pesoTamanoPorUnidad,
    unidadPresentacion,
  }: {
    quantity: number;
    unit?: string | null;
    envase?: string | null;
    cantidadPorEnvase?: number | null;
    pesoTamanoPorUnidad?: number | null;
    unidadPresentacion?: string | null;
  }) => {
    const safeQuantity = Number(quantity || 0);
    const envaseLabel = (envase || '').trim();
    const hasCantidadPorEnvase = typeof cantidadPorEnvase === 'number' && Number.isFinite(cantidadPorEnvase);
    const hasPesoPorUnidad = typeof pesoTamanoPorUnidad === 'number' && Number.isFinite(pesoTamanoPorUnidad);
    const unitLabel = (unidadPresentacion || unit || '').trim();

    if (envaseLabel && hasPesoPorUnidad) {
      const envasesText = `${formatDecimal(safeQuantity)} ${formatEnvaseLabel(envaseLabel, safeQuantity)}`;
      const totalBase = safeQuantity * Number(pesoTamanoPorUnidad) * (hasCantidadPorEnvase ? Number(cantidadPorEnvase) : 1);
      const totalText = `${formatDecimal(totalBase)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
      return `${envasesText} - ${totalText}`;
    }

    return `${formatDecimal(safeQuantity)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
  }, [formatDecimal, formatEnvaseLabel]);

  const parseQuantityValue = (value: string) => {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const formatQuantityValue = (value: number) => {
    const safe = Math.max(0, Math.round(value * 100) / 100);
    return Number.isInteger(safe) ? String(safe) : safe.toString();
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [materialsRes, movementsRes, catalogRes] = await Promise.all([
        (supabase as any).from('raw_materials').select('*').order('name', { ascending: true }),
        (supabase as any)
          .from('stock_movements')
          .select('id, material_id, type, quantity, reason, created_at, material:raw_materials(name, unit)')
          .order('created_at', { ascending: false })
          .limit(12),
        (supabase as any)
          .from('stock_parametros_catalogo')
          .select('*')
          .eq('activo', true)
          .order('producto', { ascending: true }),
      ]);

      if (materialsRes.error) throw materialsRes.error;
      if (movementsRes.error) throw movementsRes.error;
      if (catalogRes.error) throw catalogRes.error;

      setMaterials((materialsRes.data || []) as RawMaterial[]);
      setMovements((movementsRes.data || []) as MovementRow[]);
      setCatalog((catalogRes.data || []) as StockParametroCatalogo[]);
    } catch (error) {
      console.error('Error loading stock data:', error);
      showToast('No se pudo cargar stock.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const movementCatalogMaterials = useMemo<MovementCatalogMaterial[]>(() => {
    const materialByCatalogId = new Map<string, RawMaterial>();
    materials.forEach((material) => {
      const catalogId = String(material.parametro_catalogo_id || '').trim();
      if (!catalogId || materialByCatalogId.has(catalogId)) return;
      materialByCatalogId.set(catalogId, material);
    });

    return catalog.map((entry) => {
      const linkedMaterial = materialByCatalogId.get(entry.id);
      const unitFromCatalog = String(entry.unidad_medida || 'un');
      return {
        catalog_id: entry.id,
        material_id: linkedMaterial?.id ?? null,
        name: linkedMaterial?.name || entry.producto,
        envase: linkedMaterial?.envase ?? entry.envase ?? null,
        cantidad_por_envase: linkedMaterial?.cantidad_por_envase ?? entry.cantidad ?? null,
        peso_tamano_por_unidad: linkedMaterial?.peso_tamano_por_unidad ?? entry.peso_tamano ?? null,
        unidad_presentacion: linkedMaterial?.unidad_presentacion ?? unitFromCatalog,
        quantity: Number(linkedMaterial?.quantity || 0),
        unit: linkedMaterial?.unit || unitFromCatalog,
      };
    });
  }, [catalog, materials]);

  const stockSummary = useMemo(() => {
    const total = movementCatalogMaterials.length;
    const withStock = movementCatalogMaterials.filter((material) => Number(material.quantity || 0) > 0).length;
    const withoutStock = total - withStock;
    return { total, withStock, withoutStock };
  }, [movementCatalogMaterials]);

  const filteredMaterials = useMemo(() => {
    const term = search.trim().toLowerCase();
    let base = movementCatalogMaterials;

    if (stockFilter === 'WITH_STOCK') {
      base = base.filter((material) => Number(material.quantity || 0) > 0);
    } else if (stockFilter === 'WITHOUT_STOCK') {
      base = base.filter((material) => Number(material.quantity || 0) <= 0);
    }

    if (!term) return base;

    return base.filter((material) => {
      const presentation =
        formatStockPresentation({
          envase: material.envase,
          cantidad: material.cantidad_por_envase,
          pesoTamano: material.peso_tamano_por_unidad,
          unidad: material.unidad_presentacion,
        }) || '';
      return (
        material.name.toLowerCase().includes(term) ||
        presentation.toLowerCase().includes(term)
      );
    });
  }, [movementCatalogMaterials, search, stockFilter, formatStockPresentation]);

  const recentCatalogMaterials = useMemo(() => {
    const byMaterialId = new Map<string, MovementCatalogMaterial>();
    movementCatalogMaterials.forEach((material) => {
      if (!material.material_id) return;
      byMaterialId.set(material.material_id, material);
    });

    const seen = new Set<string>();
    const recent: MovementCatalogMaterial[] = [];

    for (const movement of movements) {
      const material = byMaterialId.get(movement.material_id);
      if (!material) continue;
      if (seen.has(material.catalog_id)) continue;
      seen.add(material.catalog_id);
      recent.push(material);
      if (recent.length >= 6) break;
    }

    return recent;
  }, [movementCatalogMaterials, movements]);

  const filteredMovementMaterials = useMemo(() => {
    const term = movementSearch.trim().toLowerCase();
    const baseMaterials = movementCatalogMaterials;
    if (!term) {
      return [];
    }
    return baseMaterials.filter((material) => {
      const presentation =
        formatStockPresentation({
          envase: material.envase,
          cantidad: material.cantidad_por_envase,
          pesoTamano: material.peso_tamano_por_unidad,
          unidad: material.unidad_presentacion,
        }) || '';
      return (
        material.name.toLowerCase().includes(term) ||
        presentation.toLowerCase().includes(term)
      );
    });
  }, [movementCatalogMaterials, movementSearch, formatStockPresentation]);

  const selectedMaterial = useMemo(
    () => movementCatalogMaterials.find((m) => m.catalog_id === selectedMaterialId) || null,
    [movementCatalogMaterials, selectedMaterialId]
  );

  const openMovementModal = (type: QuickMovementType, preselectedCatalogId?: string) => {
    setMovementType(type);
    setSelectedMaterialId(preselectedCatalogId || '');
    setMovementSearch('');
    setQuantity('1');
    setShowMovementModal(true);
  };

  const closeMovementModal = () => {
    if (saving) return;
    setShowMovementModal(false);
    setMovementType(null);
  };

  const adjustMovementQuantity = (step: number, direction: 1 | -1) => {
    const current = parseQuantityValue(quantity);
    let next = current + step * direction;
    if (movementType === 'OUT' && selectedMaterial) {
      next = Math.min(next, Number(selectedMaterial.quantity || 0));
    }
    setQuantity(formatQuantityValue(next));
  };

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementType) return;

    const selectedCatalogMaterial = selectedMaterial;
    const qty = parseQuantityValue(quantity);

    if (!selectedCatalogMaterial) {
      showToast('Selecciona una materia prima.', 'error');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Ingresa una cantidad válida.', 'error');
      return;
    }
    let targetMaterialId = selectedCatalogMaterial.material_id;
    let currentQuantity = Number(selectedCatalogMaterial.quantity || 0);

    if (!targetMaterialId) {
      const { data: existingRows, error: existingError } = await (supabase as any)
        .from('raw_materials')
        .select('id, quantity')
        .eq('parametro_catalogo_id', selectedCatalogMaterial.catalog_id)
        .order('created_at', { ascending: true })
        .limit(1);
      if (existingError) throw existingError;

      const existingMaterial = (existingRows || [])[0];
      if (existingMaterial?.id) {
        targetMaterialId = String(existingMaterial.id);
        currentQuantity = Number(existingMaterial.quantity || 0);
      } else {
        const { data: createdMaterial, error: createMaterialError } = await (supabase as any)
          .from('raw_materials')
          .insert([{ parametro_catalogo_id: selectedCatalogMaterial.catalog_id, quantity: 0 }])
          .select('id, quantity')
          .single();
        if (createMaterialError) throw createMaterialError;
        targetMaterialId = String(createdMaterial.id);
        currentQuantity = Number(createdMaterial.quantity || 0);
      }
    }

    if (movementType === 'OUT' && qty > currentQuantity) {
      showToast('No hay stock suficiente para ese egreso.', 'error');
      return;
    }

    const newQuantity =
      movementType === 'IN'
        ? currentQuantity + qty
        : currentQuantity - qty;

    setSaving(true);
    try {
      const { error: movementError } = await (supabase as any).from('stock_movements').insert([
        {
          material_id: targetMaterialId,
          type: movementType,
          quantity: qty,
          reason: movementType === 'IN' ? 'Ingreso manual' : 'Egreso manual',
          user_id: userName || null,
        },
      ]);
      if (movementError) throw movementError;

      const { error: updateError } = await (supabase as any)
        .from('raw_materials')
        .update({ quantity: newQuantity })
        .eq('id', targetMaterialId);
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
    <div className="app-module module-stock mx-auto w-full max-w-screen-2xl space-y-5 text-slate-900 dark:text-white">
      <ToastContainer />
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary dark:text-dark-accent" />
              <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Stock</h1>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Ingreso y egreso de materia prima.
            </p>
          </div>
        </header>

        <section className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => openMovementModal('IN')}
            className="group flex min-h-[140px] items-center justify-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-100 text-emerald-800 shadow-sm transition hover:scale-[1.01] hover:bg-emerald-200 active:scale-[0.99] dark:border-emerald-800/50 dark:bg-emerald-900/25 dark:text-emerald-300"
          >
            <ArrowDownLeft className="h-8 w-8" />
            <span className="text-3xl font-black tracking-[0.06em]">INGRESO</span>
          </button>
          <button
            type="button"
            onClick={() => openMovementModal('OUT')}
            className="group flex min-h-[140px] items-center justify-center gap-3 rounded-2xl border border-rose-300 bg-rose-100 text-rose-800 shadow-sm transition hover:scale-[1.01] hover:bg-rose-200 active:scale-[0.99] dark:border-rose-800/50 dark:bg-rose-900/25 dark:text-rose-300"
          >
            <ArrowUpRight className="h-8 w-8" />
            <span className="text-3xl font-black tracking-[0.06em]">EGRESO</span>
          </button>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Catalogo</p>
            <p className="mt-1 text-3xl font-black text-slate-900 dark:text-white">{stockSummary.total}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-sm dark:border-emerald-900/40 dark:bg-emerald-900/20">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">Con stock</p>
            <p className="mt-1 text-3xl font-black text-emerald-800 dark:text-emerald-200">{stockSummary.withStock}</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 shadow-sm dark:border-rose-900/40 dark:bg-rose-900/20">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-rose-700 dark:text-rose-300">Sin stock</p>
            <p className="mt-1 text-3xl font-black text-rose-800 dark:text-rose-200">{stockSummary.withoutStock}</p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar materia prima..."
              className="h-14 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { id: 'WITH_STOCK' as const, label: `Con stock (${stockSummary.withStock})` },
              { id: 'WITHOUT_STOCK' as const, label: `Sin stock (${stockSummary.withoutStock})` },
              { id: 'ALL' as const, label: `Todos (${stockSummary.total})` },
            ].map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setStockFilter(filter.id)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  stockFilter === filter.id
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Cargando materias primas...</div>
          ) : filteredMaterials.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">No hay materias primas para mostrar.</div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredMaterials.map((material) => {
                const presentation = formatStockPresentation({
                  envase: material.envase,
                  cantidad: material.cantidad_por_envase,
                  pesoTamano: material.peso_tamano_por_unidad,
                  unidad: material.unidad_presentacion,
                });
                const stockLabel = formatStockLabel({
                  quantity: Number(material.quantity || 0),
                  unit: material.unit,
                  envase: material.envase,
                  cantidadPorEnvase: material.cantidad_por_envase,
                  pesoTamanoPorUnidad: material.peso_tamano_por_unidad,
                  unidadPresentacion: material.unidad_presentacion,
                });
                const hasStock = Number(material.quantity || 0) > 0;

                return (
                  <div
                    key={material.catalog_id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-base font-bold text-slate-900 dark:text-white">{material.name}</p>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold ${
                        hasStock
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}>
                        {hasStock ? 'Con stock' : 'Sin stock'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      Stock: <span className="font-bold text-slate-700 dark:text-slate-200">{stockLabel}</span>
                    </p>
                    {presentation && (
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        Presentacion: {presentation}
                      </p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openMovementModal('IN', material.catalog_id)}
                        className="h-11 rounded-lg border border-emerald-300 bg-emerald-100 text-sm font-black text-emerald-800 transition hover:bg-emerald-200 active:scale-[0.99] dark:border-emerald-800/60 dark:bg-emerald-900/30 dark:text-emerald-300"
                      >
                        Ingresar
                      </button>
                      <button
                        type="button"
                        disabled={!hasStock}
                        onClick={() => openMovementModal('OUT', material.catalog_id)}
                        className="h-11 rounded-lg border border-rose-300 bg-rose-100 text-sm font-black text-rose-800 transition hover:bg-rose-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-800/60 dark:bg-rose-900/30 dark:text-rose-300"
                      >
                        Egresar
                      </button>
                    </div>
                  </div>
                );
              })}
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

      {showMovementModal && movementType && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-2 backdrop-blur-sm sm:p-4"
            onClick={closeMovementModal}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-6">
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

              <form onSubmit={submitMovement} className="flex h-full flex-col">
                <div className="space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
                  <div className="mx-auto w-full max-w-3xl space-y-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-200">
                    <span className="font-semibold">Flujo rapido:</span> 1) Busca o toca un material reciente. 2) Ajusta la cantidad. 3) Confirma el movimiento.
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                      Materia prima del catalogo
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={movementSearch}
                        onChange={(e) => setMovementSearch(e.target.value)}
                        placeholder="Buscar materia prima..."
                        className="h-14 w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-11 pr-3 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>

                    {selectedMaterial && (
                      <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 dark:border-primary/40 dark:bg-primary/10">
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Materia seleccionada</p>
                        <p className="mt-1 text-base font-black text-slate-900 dark:text-white">{selectedMaterial.name}</p>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          Stock actual: {formatStockLabel({
                            quantity: Number(selectedMaterial.quantity || 0),
                            unit: selectedMaterial.unit,
                            envase: selectedMaterial.envase,
                            cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                            pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                            unidadPresentacion: selectedMaterial.unidad_presentacion,
                          })}
                        </p>
                      </div>
                    )}

                    {movementSearch.trim().length === 0 && recentCatalogMaterials.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                          Usadas recientemente
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {recentCatalogMaterials.map((material) => {
                            const outWithoutStock = movementType === 'OUT' && Number(material.quantity || 0) <= 0;
                            return (
                              <button
                                key={`recent-${material.catalog_id}`}
                                type="button"
                                disabled={outWithoutStock}
                                onClick={() => setSelectedMaterialId(material.catalog_id)}
                                className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                {material.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {movementSearch.trim().length > 0 && (
                      <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/40">
                        <div className="grid gap-2 sm:grid-cols-2">
                          {filteredMovementMaterials.length === 0 ? (
                            <p className="col-span-2 py-6 text-center text-sm text-slate-500">
                              No se encontraron materias primas para esa busqueda.
                            </p>
                          ) : (
                            filteredMovementMaterials.map((material) => {
                              const presentation = formatStockPresentation({
                                envase: material.envase,
                                cantidad: material.cantidad_por_envase,
                                pesoTamano: material.peso_tamano_por_unidad,
                                unidad: material.unidad_presentacion,
                              });
                              const stockLabel = formatStockLabel({
                                quantity: Number(material.quantity || 0),
                                unit: material.unit,
                                envase: material.envase,
                                cantidadPorEnvase: material.cantidad_por_envase,
                                pesoTamanoPorUnidad: material.peso_tamano_por_unidad,
                                unidadPresentacion: material.unidad_presentacion,
                              });
                              const outWithoutStock = movementType === 'OUT' && Number(material.quantity || 0) <= 0;
                              const active = selectedMaterialId === material.catalog_id;
                              return (
                                <button
                                  key={material.catalog_id}
                                  type="button"
                                  disabled={outWithoutStock}
                                  onClick={() => setSelectedMaterialId(material.catalog_id)}
                                  className={`rounded-lg border px-3 py-3 text-left transition ${
                                    active
                                      ? 'border-primary bg-primary/10 text-primary'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                  } disabled:cursor-not-allowed disabled:opacity-50`}
                                >
                                  <p className="truncate text-sm font-bold">{material.name}</p>
                                  {presentation && <p className="truncate text-[11px] opacity-80">{presentation}</p>}
                                  <p className="mt-1 text-xs">
                                    Stock: {stockLabel}
                                    {outWithoutStock ? ' - Sin stock' : ''}
                                  </p>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                      Cantidad
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustMovementQuantity(1, -1)}
                        className="h-14 w-14 rounded-lg border border-slate-300 bg-white text-3xl font-black text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        aria-label="Disminuir cantidad"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        placeholder="0"
                        className="h-14 w-full rounded-lg border border-slate-200 bg-white px-3 text-center text-3xl font-black text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => adjustMovementQuantity(1, 1)}
                        className="h-14 w-14 rounded-lg border border-slate-300 bg-white text-3xl font-black text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        aria-label="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {[1, 5, 10, 20].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => adjustMovementQuantity(step, 1)}
                          className="h-11 rounded-lg border border-slate-200 bg-white px-2 text-base font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          +{step}
                        </button>
                      ))}
                      {movementType === 'OUT' && selectedMaterial && (
                        <button
                          type="button"
                          onClick={() => setQuantity(formatQuantityValue(Number(selectedMaterial.quantity || 0)))}
                          className="h-11 rounded-lg border border-rose-300 bg-rose-100 px-2 text-base font-black text-rose-800 transition hover:bg-rose-200 dark:border-rose-800/60 dark:bg-rose-900/30 dark:text-rose-300"
                        >
                          Todo
                        </button>
                      )}
                    </div>
                    {selectedMaterial ? (
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Stock actual: {formatStockLabel({
                          quantity: Number(selectedMaterial.quantity || 0),
                          unit: selectedMaterial.unit,
                          envase: selectedMaterial.envase,
                          cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                          pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                          unidadPresentacion: selectedMaterial.unidad_presentacion,
                        })}
                        {movementType === 'OUT' ? ` - Maximo para egreso: ${formatStockLabel({
                          quantity: Number(selectedMaterial.quantity || 0),
                          unit: selectedMaterial.unit,
                          envase: selectedMaterial.envase,
                          cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                          pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                          unidadPresentacion: selectedMaterial.unidad_presentacion,
                        })}` : ''}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Selecciona una materia prima para habilitar la confirmacion.
                      </p>
                    )}
                  </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-900 sm:px-6">
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                    <button
                      type="button"
                      onClick={closeMovementModal}
                      className="h-12 rounded-lg px-5 text-base font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !selectedMaterial}
                      className={`h-12 rounded-lg px-5 text-base font-black text-white shadow-sm transition disabled:opacity-60 ${
                        movementType === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {saving ? 'Guardando...' : movementType === 'IN' ? 'Confirmar ingreso' : 'Confirmar egreso'}
                    </button>
                  </div>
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
