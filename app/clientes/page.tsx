'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import type { Cliente } from '@/types/database';
import { Search, X, Save, Users } from 'lucide-react';
import { WhatsappButton } from '@/components/WhatsappButton';
// Datos de icono (no componentes) para los morphs de estado.
import { ChevronRight, ChevronDown, Pencil, Trash2, X as XData } from 'lucide';
import { useToast } from '@/hooks/useToast';
import { toTitleCase, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { MorphIcon } from '@/components/ui/morph-icon';
import { ActionIconButton } from '@/components/ui/action-icon-button';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [pedidosCounts, setPedidosCounts] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Cliente | null>(null);
  const [expandedLetters, setExpandedLetters] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<Cliente | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { showToast, ToastContainer } = useToast();
  const { isAdmin } = useAuth();

  const fetchClientes = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .order('apellido_nombre');

      if (error) throw error;

      if (data) {
        setClientes(data as Cliente[]);

        const { data: pedidosData, error: pedidosError } = await supabase
          .from('pedidos')
          .select('cliente_id');

        if (pedidosError) {
          console.error('Error fetching pedidos:', pedidosError);
          setPedidosCounts({});
        } else {
          const counts: Record<string, number> = {};
          (pedidosData ?? []).forEach((pedido) => {
            const clienteId = (pedido as { cliente_id: string }).cliente_id;
            counts[clienteId] = (counts[clienteId] ?? 0) + 1;
          });
          setPedidosCounts(counts);
        }
      }
    } catch (error) {
      console.error('Error fetching clientes:', error);
      showToast('Error al cargar los clientes', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchClientes();
  }, [fetchClientes, isAdmin]);

  const filteredClientes = useMemo(() => {
    if (!searchTerm.trim()) return clientes;
    const term = searchTerm.toLowerCase();
    return clientes.filter((cliente) => {
      const nombre = cliente.apellido_nombre.toLowerCase();
      const telefono = cliente.telefono ?? '';
      return nombre.includes(term) || telefono.includes(term);
    });
  }, [clientes, searchTerm]);

  const clientesOrdenados = useMemo(
    () => filteredClientes.slice().sort((a, b) => a.apellido_nombre.localeCompare(b.apellido_nombre, 'es')),
    [filteredClientes]
  );

  const clientesAgrupados = useMemo(() => {
    const grupos = new Map<string, Cliente[]>();
    clientesOrdenados.forEach((cliente) => {
      const inicialRaw = cliente.apellido_nombre.trim().charAt(0).toLocaleUpperCase('es');
      const inicial = inicialRaw ? inicialRaw : '#';
      const letra = /[A-ZÑ]/i.test(inicial) ? inicial : '#';
      if (!grupos.has(letra)) {
        grupos.set(letra, []);
      }
      grupos.get(letra)?.push(cliente);
    });
    return Array.from(grupos.entries());
  }, [clientesOrdenados]);

  const totalPedidos = useMemo(
    () => Object.values(pedidosCounts).reduce((a, b) => a + b, 0),
    [pedidosCounts]
  );

  const promedioPorCliente = useMemo(
    () =>
      clientes.length > 0
        ? (totalPedidos / clientes.length).toLocaleString('es-AR', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })
        : '0',
    [clientes.length, totalPedidos]
  );

  const handleToggleGrupo = useCallback((letra: string) => {
    setExpandedLetters((prev) => ({ ...prev, [letra]: !prev[letra] }));
  }, []);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-AR');
  };

  const handleEdit = (cliente: Cliente) => {
    setEditingId(cliente.id);
    setEditForm({ ...cliente });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const handleSaveEdit = async () => {
    if (!editForm) return;

    try {
      // Verificar si el teléfono cambió
      const clienteOriginal = clientes.find(c => c.id === editForm.id);
      const telefonoNormalizado = editForm.telefono.replace(/\D/g, '');

      if (clienteOriginal && clienteOriginal.telefono !== telefonoNormalizado) {
        // Verificar si ya existe otro cliente con el mismo teléfono
        const { data: clienteExistente, error: checkError } = await (supabase as any)
          .from('clientes')
          .select('id, apellido_nombre, telefono')
          .eq('telefono', telefonoNormalizado)
          .neq('id', editForm.id)
          .maybeSingle();

        if (checkError) {
          console.error('Error verificando teléfono duplicado:', checkError);
          throw checkError;
        }

        if (clienteExistente) {
          showToast(
            `Ya existe otro cliente con el teléfono ${telefonoNormalizado}: ${clienteExistente.apellido_nombre}`,
            'error'
          );
          return;
        }
      }

      const updateData = {
        apellido_nombre: toTitleCase(editForm.apellido_nombre),
        telefono: telefonoNormalizado,
      };

      const { error } = await (supabase as any)
        .from('clientes')
        .update(updateData)
        .eq('id', editForm.id);

      if (error) throw error;

      showToast('Cliente actualizado exitosamente', 'success');
      setEditingId(null);
      setEditForm(null);
      void fetchClientes();
    } catch (error) {
      console.error('Error updating cliente:', error);
      showToast('Error al actualizar el cliente', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!isAdmin) return;

    setDeleting(true);
    try {
      const { error } = await supabase.from('clientes').delete().eq('id', deleteTarget.id);
      if (error) throw error;

      showToast('Cliente eliminado correctamente', 'success');
      await fetchClientes();
    } catch (error) {
      console.error('Error deleting cliente:', error);
      showToast('Error al eliminar el cliente', 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <Card>
          <CardHeader>
            <CardTitle>Acceso restringido</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Sólo los administradores pueden administrar la base de clientes.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6">
      {/* ── Encabezado ─────────────────────────────────────────────── */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Clientes</h1>
          <p className="text-sm text-muted-foreground">
            Base de clientes del salón y su historial de pedidos.
          </p>
        </div>
        <Badge variant="secondary" className="gap-1.5">
          <Users className="size-3.5" />
          {formatNumber(clientes.length)} registrados
        </Badge>
      </header>

      {/* ── Resumen ────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Total de clientes', value: formatNumber(clientes.length) },
          { label: 'Total de pedidos', value: formatNumber(totalPedidos) },
          { label: 'Promedio por cliente', value: promedioPorCliente },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent>
              <p className="text-sm text-muted-foreground">{kpi.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                {loading ? <Skeleton className="h-8 w-20" /> : kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Buscador ───────────────────────────────────────────────── */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Buscar por nombre o teléfono…"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* ── Listado ────────────────────────────────────────────────── */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={`cliente-skeleton-${index}`}>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredClientes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <Users className="size-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              {searchTerm ? 'No se encontraron clientes' : 'No hay clientes registrados'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {clientesAgrupados.map(([letra, grupo]) => {
            const isSearchActive = Boolean(searchTerm.trim());
            const isExpanded = isSearchActive ? true : Boolean(expandedLetters[letra]);
            return (
              <section key={letra} className="space-y-3">
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  onClick={() => handleToggleGrupo(letra)}
                  aria-expanded={isExpanded}
                >
                  <span className="text-sm font-semibold text-foreground">{letra}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    {formatNumber(grupo.length)}
                    {/* El giro de 90° lo deduce morphicons solo (Procrustes), no se declara. */}
                    <MorphIcon icon={isExpanded ? ChevronDown : ChevronRight} className="size-4" />
                  </span>
                </button>

                {isExpanded && (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {grupo.map((cliente) => {
                      // Narrowing explícito: `editing` es el form o null, no un boolean.
                      const editing = editingId === cliente.id && editForm ? editForm : null;
                      return (
                      <Card key={cliente.id} className="transition-shadow hover:shadow-card-hover">
                        <CardContent className="flex flex-1 flex-col gap-4">
                          {/* Cabecera persistente entre modos: el botón NO se desmonta,
                              que es la condición para que el morph ocurra. */}
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-base font-semibold leading-tight text-foreground">
                              {cliente.apellido_nombre}
                            </h3>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {/* Morph de ESTADO: lápiz ↔ X al entrar y salir de
                                  edición. Par congruente (2↔2 subpaths). */}
                              <ActionIconButton
                                variant="ghost-brand"
                                icon={editing ? XData : Pencil}
                                onClick={() => (editing ? handleCancelEdit() : handleEdit(cliente))}
                                title={editing ? 'Cancelar edición' : 'Editar cliente'}
                                aria-label={
                                  editing
                                    ? `Cancelar edición de ${cliente.apellido_nombre}`
                                    : `Editar ${cliente.apellido_nombre}`
                                }
                              />
                              {isAdmin && (
                                /* Sin morph: borrar no tiene un estado que cambie.
                                   El hover se responde con color. */
                                <ActionIconButton
                                  variant="ghost-destructive"
                                  icon={Trash2}
                                  onClick={() => setDeleteTarget(cliente)}
                                  title="Eliminar cliente"
                                  aria-label={`Eliminar ${cliente.apellido_nombre}`}
                                />
                              )}
                            </div>
                          </div>

                        {editing ? (
                          <div className="space-y-4">
                            <div className="space-y-1.5">
                              <Label htmlFor={`nombre-${cliente.id}`}>Apellido y nombre</Label>
                              <Input
                                id={`nombre-${cliente.id}`}
                                value={editing.apellido_nombre}
                                onChange={(e) => setEditForm({ ...editing, apellido_nombre: e.target.value })}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor={`tel-${cliente.id}`}>Teléfono</Label>
                              <Input
                                id={`tel-${cliente.id}`}
                                type="tel"
                                value={editing.telefono}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editing,
                                    telefono: e.target.value.replace(/\D/g, ''),
                                  })
                                }
                                inputMode="numeric"
                                pattern="\d*"
                              />
                            </div>

                            <div className="flex gap-2">
                              {/* Guardar/confirmar → SIEMPRE verde */}
                              <Button variant="success" size="sm" className="flex-1" onClick={handleSaveEdit}>
                                <Save />
                                Guardar
                              </Button>
                              <Button variant="outline" size="sm" className="flex-1" onClick={handleCancelEdit}>
                                <X />
                                Cancelar
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-1 flex-col gap-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm tabular-nums text-muted-foreground">
                                {cliente.telefono}
                              </span>
                              <WhatsappButton
                                telefono={cliente.telefono}
                                title={`Escribir a ${cliente.apellido_nombre} por WhatsApp`}
                              />
                            </div>

                            {/* `mt-auto` ancla este bloque abajo: con nombres de
                                distinto largo, las cards siguen alineadas entre sí. */}
                            <Separator className="mt-auto" />

                            <div className="flex items-end justify-between gap-2">
                              <div>
                                <p className="text-xs text-muted-foreground">Pedidos realizados</p>
                                <p className="text-lg font-semibold tabular-nums text-foreground">
                                  {formatNumber(pedidosCounts[cliente.id] || 0)}
                                </p>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Desde {formatDate(cliente.created_at)}
                              </p>
                            </div>
                          </div>
                        )}
                        </CardContent>
                      </Card>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* ── Confirmación destructiva ───────────────────────────────── */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar cliente</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Eliminar a{' '}
              <span className="font-medium text-foreground">{deleteTarget?.apellido_nombre}</span>?
              También se eliminarán sus pedidos asociados. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              {deleting ? 'Eliminando…' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ToastContainer />
    </div>
  );
}
