'use client';

import { useState, useCallback, useEffect } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate } from '../../lib/dates';
import { formatCurrency } from '@/lib/format';
import { CadeteCard } from '../cadetes/CadeteCard';
import { CadeteDetalleModal } from '../cadetes/CadeteDetalleModal';
import { RendicionModal } from '../cadetes/RendicionModal';
import { useRendicionesCadetes } from '../../hooks/useRendicionesCadetes';
import type { ReventaCadete } from '@/types/database';

interface CadetesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
    loading: boolean;
    crearCadete: (nombre: string) => Promise<{ success: boolean; error?: string }>;
    actualizarCadete: (id: string, nombre: string) => Promise<{ success: boolean; error?: string }>;
    eliminarCadete: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface OperacionesCadete {
  entregas: Array<{ clienteNombre: string; monto: number }>;
  egresosDetalle: Array<{ concepto: string; monto: number }>;
  egresos: {
    insumosCasaCentral: number;
    insumosReventa: number;
    otrosEgresos: number;
  };
  totalRendir: number;
}

export function CadetesTab({ cadetesHook, showToast }: CadetesTabProps) {
  const { cadetes, loading, crearCadete, actualizarCadete, eliminarCadete } = cadetesHook;

  const { rendiciones, refetch, registrarRendicion, eliminarRendicion } = useRendicionesCadetes();
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  // Estado
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [operaciones, setOperaciones] = useState<Record<string, OperacionesCadete>>({});
  const [loadingOps, setLoadingOps] = useState(false);
  const [detalleCadete, setDetalleCadete] = useState<{
    cadeteId: string;
    cadeteNombre: string;
  } | null>(null);

  // Modal de rendición
  const [rendicionModalOpen, setRendicionModalOpen] = useState(false);
  const [cadeteRendicion, setCadeteRendicion] = useState<{
    cadeteId: string;
    cadeteNombre: string;
    montoEsperado: number;
  } | null>(null);

  // Cargar operaciones de cadetes para la fecha
  const cargarOperaciones = useCallback(async () => {
    setLoadingOps(true);
    try {
      if (!isValidDateString(fecha)) {
        return;
      }

      // Cargar entregas
      const selectBase =
        'cadete_id, reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const selectWithPagos =
        'cadete_id, monto_pagado, saldo_previo, reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio))';

      let { data: entregas, error: entregasErr } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(selectWithPagos)
        .eq('fecha_entrega', fecha)
        .eq('entregado', true)
        .not('cadete_id', 'is', null);

      if (entregasErr) {
        const message = (entregasErr as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(selectBase)
            .eq('fecha_entrega', fecha)
            .eq('entregado', true)
            .not('cadete_id', 'is', null);
          entregasErr = fallback.error;
          entregas = fallback.data;
        }
      }

      if (entregasErr) throw entregasErr;

      // Cargar egresos
      const { data: egresos, error: egresosErr } = await (supabase as any)
        .from('reventa_egresos')
        .select('cadete_id, concepto, monto')
        .eq('fecha', fecha);

      if (egresosErr) throw egresosErr;

      // Cargar rendiciones
      await refetch(fecha);

      // Procesar datos
      const ops: Record<string, OperacionesCadete> = {};

      cadetes.forEach((cadete) => {
        const entregasCadete = (entregas ?? [])
          .filter((e: any) => e.cadete_id === cadete.id)
          .map((e: any) => {
            const total = (e.items ?? []).reduce(
              (acc: number, item: any) =>
                acc + item.cantidad * item.reventa_productos.precio,
              0
            );
            const saldoPrevio = Number(e.saldo_previo ?? 0);
            const totalEsperado = total - saldoPrevio;
            const montoPagado =
              e.monto_pagado !== undefined && e.monto_pagado !== null
                ? Number(e.monto_pagado ?? 0)
                : totalEsperado;
            return {
              clienteNombre: e.reventa_clientes?.nombre ?? 'Desconocido',
              monto: montoPagado,
            };
          });

        const egresosCadete = (egresos ?? []).filter((e: any) => e.cadete_id === cadete.id);
        const egresosDetalle = egresosCadete.map((e: any) => ({
          concepto: e.concepto,
          monto: Number(e.monto),
        }));
        const egresosAgrupados = {
          insumosCasaCentral: egresosCadete
            .filter((e: any) => e.concepto === 'Insumos Casa Central')
            .reduce((acc: number, e: any) => acc + Number(e.monto), 0),
          insumosReventa: egresosCadete
            .filter((e: any) => e.concepto === 'Insumos Reventa' || e.concepto === 'Insumos Cantina')
            .reduce((acc: number, e: any) => acc + Number(e.monto), 0),
          otrosEgresos: egresosCadete
            .filter((e: any) => e.concepto === 'Otros egresos')
            .reduce((acc: number, e: any) => acc + Number(e.monto), 0),
        };

        const totalEntregas = entregasCadete.reduce((acc, e) => acc + e.monto, 0);
        const totalEgresos =
          egresosAgrupados.insumosCasaCentral +
          egresosAgrupados.insumosReventa +
          egresosAgrupados.otrosEgresos;

        ops[cadete.id] = {
          entregas: entregasCadete,
          egresosDetalle,
          egresos: egresosAgrupados,
          totalRendir: totalEntregas - totalEgresos,
        };
      });

      setOperaciones(ops);
    } catch (err) {
      console.error('Error cargando operaciones:', err);
      showToast('Error al cargar operaciones de cadetes', 'error');
    } finally {
      setLoadingOps(false);
    }
  }, [fecha, cadetes, refetch, showToast, isValidDateString]);

  useEffect(() => {
    void cargarOperaciones();
  }, [cargarOperaciones]);

  // Handlers
  const handleCrearCadete = async () => {
    if (!nuevoNombre.trim()) return;

    const result = await crearCadete(nuevoNombre);
    if (result.success) {
      showToast('Cadete creado exitosamente', 'success');
      setNuevoNombre('');
    } else {
      showToast(result.error ?? 'Error al crear cadete', 'error');
    }
  };

  const handleActualizarCadete = async () => {
    if (!editandoId || !editandoNombre.trim()) return;

    const result = await actualizarCadete(editandoId, editandoNombre);
    if (result.success) {
      showToast('Cadete actualizado', 'success');
      setEditandoId(null);
      setEditandoNombre('');
    } else {
      showToast(result.error ?? 'Error al actualizar cadete', 'error');
    }
  };

  const handleEliminarCadete = async (id: string, nombre: string) => {
    if (!confirm(`Eliminar al cadete "${nombre}"?`)) return;

    const result = await eliminarCadete(id);
    if (result.success) {
      showToast('Cadete eliminado', 'success');
    } else {
      showToast(result.error ?? 'Error al eliminar cadete', 'error');
    }
  };

  const handleMarcarRendido = (cadeteId: string, cadeteNombre: string, montoEsperado: number) => {
    setCadeteRendicion({ cadeteId, cadeteNombre, montoEsperado });
    setRendicionModalOpen(true);
  };

  const handleConfirmarRendicion = async (params: { montoRendido: number; notas: string }) => {
    if (!cadeteRendicion) return;

    const result = await registrarRendicion({
      cadeteId: cadeteRendicion.cadeteId,
      fecha,
      montoEsperado: cadeteRendicion.montoEsperado,
      montoRendido: params.montoRendido,
      notas: params.notas,
    });

    if (result.success) {
      showToast('Rendición registrada exitosamente', 'success');
      setRendicionModalOpen(false);
      setCadeteRendicion(null);
      await cargarOperaciones();
    } else {
      showToast(result.error ?? 'Error al registrar rendición', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sección de gestión de cadetes */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Cadetes
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {cadetes.length} {cadetes.length === 1 ? 'cadete' : 'cadetes'}
            </h2>
          </div>
          <div className="flex-1" />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nombre del nuevo cadete"
              className="input-field"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleCrearCadete()}
            />
            <button
              type="button"
              className="btn-primary flex items-center gap-2"
              onClick={() => void handleCrearCadete()}
            >
              <Plus size={16} />
              Agregar
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
        ) : (
          <div className="space-y-2">
            {cadetes.map((cadete) => {
              const esEdicion = editandoId === cadete.id;

              return (
                <div
                  key={cadete.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  {esEdicion ? (
                    <>
                      <input
                        type="text"
                        className="input-field flex-1"
                        value={editandoNombre}
                        onChange={(e) => setEditandoNombre(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleActualizarCadete()}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => void handleActualizarCadete()}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-sm"
                        onClick={() => {
                          setEditandoId(null);
                          setEditandoNombre('');
                        }}
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 font-medium text-primary-dark dark:text-white">
                        {cadete.nombre}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoId(cadete.id);
                          setEditandoNombre(cadete.nombre);
                        }}
                        className="rounded p-1 hover:bg-primary/10"
                      >
                        <Pencil size={16} className="text-primary" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEliminarCadete(cadete.id, cadete.nombre)}
                        className="rounded p-1 hover:bg-red-100"
                      >
                        <Trash2 size={16} className="text-red-600" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Resumen diario de cadetes */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Resumen
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              Rendiciones del día
            </h2>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
            <input
              type="date"
              className="input-field"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
        </div>

        {loadingOps ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando operaciones...
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {cadetes.map((cadete) => {
              const ops = operaciones[cadete.id] ?? {
                entregas: [],
                egresosDetalle: [],
                egresos: { insumosCasaCentral: 0, insumosReventa: 0, otrosEgresos: 0 },
                totalRendir: 0,
              };
              const rendicionesCadete = rendiciones.filter(
                (r) => r.cadete_id === cadete.id && r.fecha === fecha
              );
              const totalRendido = rendicionesCadete.reduce(
                (acc, r) => acc + Number(r.monto_rendido ?? 0),
                0
              );
              const rendicion = rendicionesCadete.reduce((latest, current) => {
                if (!latest) return current;
                const latestTime = new Date(latest.rendido_at).getTime();
                const currentTime = new Date(current.rendido_at).getTime();
                return currentTime > latestTime ? current : latest;
              }, undefined as (typeof rendicionesCadete)[number] | undefined);
              const cadeteYaRendio = rendicionesCadete.length > 0;
              const totalPendiente = ops.totalRendir - totalRendido;

              return (
                <CadeteCard
                  key={cadete.id}
                  cadete={cadete}
                  entregas={ops.entregas}
                  egresos={ops.egresos}
                  totalARendir={totalPendiente}
                  yaRendio={cadeteYaRendio}
                  rendidoAt={rendicion?.rendido_at}
                  onMarcarRendido={() =>
                    handleMarcarRendido(cadete.id, cadete.nombre, Math.max(0, totalPendiente))
                  }
                  onVerDetalle={() => setDetalleCadete({ cadeteId: cadete.id, cadeteNombre: cadete.nombre })}
                />
              );
            })}
          </div>
        )}
      </div>

      {detalleCadete && (
        <CadeteDetalleModal
          isOpen={Boolean(detalleCadete)}
          onClose={() => setDetalleCadete(null)}
          cadeteNombre={detalleCadete.cadeteNombre}
          fecha={fecha}
          entregas={operaciones[detalleCadete.cadeteId]?.entregas ?? []}
          egresos={operaciones[detalleCadete.cadeteId]?.egresosDetalle ?? []}
          totalARendir={
            (operaciones[detalleCadete.cadeteId]?.totalRendir ?? 0) -
            rendiciones
              .filter((r) => r.cadete_id === detalleCadete.cadeteId && r.fecha === fecha)
              .reduce((acc, r) => acc + Number(r.monto_rendido ?? 0), 0)
          }
          rendicionId={
            rendiciones
              .filter((r) => r.cadete_id === detalleCadete.cadeteId && r.fecha === fecha)
              .sort((a, b) => new Date(b.rendido_at).getTime() - new Date(a.rendido_at).getTime())[0]?.id
          }
          onRevertirRendicion={async (id) => {
            const ok = confirm('Revertir rendicion del cadete?');
            if (!ok) return;
            const result = await eliminarRendicion(id);
            if (result.success) {
              showToast('Rendicion revertida', 'success');
              await cargarOperaciones();
              setDetalleCadete(null);
            } else {
              showToast(result.error ?? 'Error al revertir rendicion', 'error');
            }
          }}
        />
      )}

      {/* Modal de rendición */}
      {cadeteRendicion && (
        <RendicionModal
          isOpen={rendicionModalOpen}
          onClose={() => {
            setRendicionModalOpen(false);
            setCadeteRendicion(null);
          }}
          cadeteNombre={cadeteRendicion.cadeteNombre}
          montoEsperado={cadeteRendicion.montoEsperado}
          onConfirmar={handleConfirmarRendicion}
        />
      )}
    </div>
  );
}
