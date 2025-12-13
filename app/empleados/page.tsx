'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { hash } from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import type { Database, Empleado, Pedido } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { toTitleCase, formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import {
  UserCheck,
  Briefcase,
  TrendingUp,
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
} from 'lucide-react';

type EmployeeRole = 'admin' | 'user' | 'developer';

const ROLE_LABELS: Record<EmployeeRole, string> = {
  admin: 'Administrador',
  user: 'Empleado',
  developer: 'Desarrollador',
};

interface EmpleadoStats {
  id: string;
  nombre: string;
  pedidosAsignados: number;
  pedidosEntregados: number;
  pedidosPendientes: number;
  ventasTotales: number;
}

interface EmpleadoFormState {
  nombre: string;
  usuario: string;
  password: string;
  rol: EmployeeRole;
}

const EMPLOYEE_ROLE_OPTIONS: Array<{ value: EmployeeRole; label: string; description: string }> = [
  { value: 'user', label: 'Empleado', description: 'Puede gestionar pedidos y clientes.' },
  { value: 'admin', label: 'Administrador', description: 'Acceso completo, incluye gestion de usuarios.' },
  { value: 'developer', label: 'Desarrollador', description: 'Acceso total para mantenimiento y soporte.' },
];


const EMPTY_EMPLOYEE: EmpleadoFormState = {
  nombre: '',
  usuario: '',
  password: '',
  rol: 'user',
};

const EMPLEADOS_TABLE = 'empleados' as const;
type EmpleadoInsert = Database['public']['Tables'][typeof EMPLEADOS_TABLE]['Insert'];
type EmpleadoUpdate = Database['public']['Tables'][typeof EMPLEADOS_TABLE]['Update'];

export default function EmpleadosPage() {
  const { isAdmin, isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(true);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);

  const [newEmpleado, setNewEmpleado] = useState<EmpleadoFormState>({ ...EMPTY_EMPLOYEE });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EmpleadoFormState>({ ...EMPTY_EMPLOYEE });

  const fetchPedidos = useCallback(async () => {
    try {
      setLoadingPedidos(true);
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario), empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching pedidos por empleado:', error);
        showToast('No se pudieron cargar los pedidos', 'error');
        return;
      }

      setPedidos((data as Pedido[]) || []);
    } finally {
      setLoadingPedidos(false);
    }
  }, [showToast]);

  const fetchEmpleados = useCallback(async () => {
    try {
      setLoadingEmpleados(true);
      const { data, error } = await supabase
        .from(EMPLEADOS_TABLE)
        .select('*')
        .order('nombre', { ascending: true });

      if (error) {
        console.error('Error fetching empleados:', error);
        showToast('No se pudieron cargar los usuarios', 'error');
        return;
      }

      setEmpleados((data as Empleado[]) || []);
    } finally {
      setLoadingEmpleados(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin) {
      setLoadingPedidos(false);
      setLoadingEmpleados(false);
      return;
    }

    void Promise.all([fetchPedidos(), fetchEmpleados()]);
  }, [isAdmin, fetchEmpleados, fetchPedidos]);

  const resetForms = () => {
    setNewEmpleado({ ...EMPTY_EMPLOYEE });
    setEditingId(null);
    setEditForm({ ...EMPTY_EMPLOYEE });
  };

  const handleCreateEmpleado = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = newEmpleado.nombre.trim();
    const trimmedUser = newEmpleado.usuario.trim().toLowerCase();
    const trimmedPassword = newEmpleado.password.trim();
    const selectedRole: EmployeeRole = (newEmpleado.rol === 'admin' || newEmpleado.rol === 'developer') ? newEmpleado.rol : 'user';

    if (!trimmedName || !trimmedUser || !trimmedPassword) {
      showToast('Completa todos los campos para crear un usuario', 'error');
      return;
    }

    try {
      const passwordHash = await hash(trimmedPassword, 10);
      const nuevoEmpleado: EmpleadoInsert = {
        nombre: toTitleCase(trimmedName),
        usuario: trimmedUser,
        password_hash: passwordHash,
        rol: selectedRole,
      };

      const { error } = await (supabase.from(EMPLEADOS_TABLE) as any).insert([nuevoEmpleado]);

      if (error) throw error;

      showToast('Usuario creado correctamente', 'success');
      resetForms();
      await fetchEmpleados();
    } catch (error) {
      console.error('Error creating empleado:', error);
      showToast('No se pudo crear el usuario. Verificá que el nombre de usuario no exista.', 'error');
    }
  };

const startEdit = (empleado: Empleado, isProtectedDev: boolean) => {
  if (isProtectedDev) {
    showToast('No podés editar un usuario Desarrollador.', 'info');
    return;
  }
  setEditingId(empleado.id);
  setEditForm({
    nombre: empleado.nombre,
    usuario: empleado.usuario,
    password: '',
    rol: (empleado.rol as EmployeeRole) ?? 'user',
  });
};

  const handleUpdateEmpleado = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) return;

    const trimmedName = editForm.nombre.trim();
    const trimmedUser = editForm.usuario.trim().toLowerCase();

    if (!trimmedName || !trimmedUser) {
      showToast('El nombre y usuario son obligatorios', 'error');
      return;
    }

    const selectedRole: EmployeeRole = (editForm.rol === 'admin' || editForm.rol === 'developer') ? editForm.rol : 'user';

    const updatePayload: EmpleadoUpdate = {
      nombre: toTitleCase(trimmedName),
      usuario: trimmedUser,
      rol: selectedRole,
    };

    if (editForm.password.trim()) {
      updatePayload.password_hash = await hash(editForm.password.trim(), 10);
    }

    try {
      const { error } = await (supabase.from(EMPLEADOS_TABLE) as any)
        .update(updatePayload)
        .eq('id', editingId);

      if (error) throw error;

      showToast('Usuario actualizado correctamente', 'success');
      resetForms();
      await fetchEmpleados();
    } catch (error) {
      console.error('Error updating empleado:', error);
      showToast('No se pudo actualizar el usuario. Probá con otro nombre de usuario.', 'error');
    }
  };

  const handleDeleteEmpleado = async (empleado: Empleado, isProtectedDev: boolean) => {
    if (isProtectedDev) {
      showToast('No podés eliminar un usuario Desarrollador.', 'info');
      return;
    }
    const confirmDelete = window.confirm(`Eliminar a "${empleado.nombre}"? Esta accion no se puede deshacer.`);
    if (!confirmDelete) {
      return;
    }

    try {
      const { error } = await (supabase.from(EMPLEADOS_TABLE) as any).delete().eq('id', empleado.id);
      if (error) throw error;

      showToast('Usuario eliminado', 'success');
      if (editingId === empleado.id) {
        resetForms();
      }
      await fetchEmpleados();
    } catch (error) {
      console.error('Error deleting empleado:', error);
      showToast('No se pudo eliminar el usuario', 'error');
    }
  };

  const stats = useMemo<EmpleadoStats[]>(() => {
    const statsMap = new Map<string, EmpleadoStats>();

    empleados.forEach((empleado) => {
      statsMap.set(empleado.id, {
        id: empleado.id,
        nombre: empleado.nombre,
        pedidosAsignados: 0,
        pedidosEntregados: 0,
        pedidosPendientes: 0,
        ventasTotales: 0,
      });
    });

    const unassignedKey = 'sin-asignar';

    pedidos.forEach((pedido) => {
      const empleadoId = pedido.empleado_toma_pedido_id ?? pedido.empleado_toma_pedido?.id ?? null;
      const key = empleadoId ?? unassignedKey;

      if (!statsMap.has(key)) {
        statsMap.set(key, {
          id: key,
          nombre:
            key === unassignedKey
              ? 'Sin asignar'
              : pedido.empleado_toma_pedido?.nombre ?? 'Empleado desconocido',
          pedidosAsignados: 0,
          pedidosEntregados: 0,
          pedidosPendientes: 0,
          ventasTotales: 0,
        });
      }

      const registro = statsMap.get(key)!;
      registro.pedidosAsignados += 1;
      registro.ventasTotales += Math.round(Number(pedido.precio_total ?? 0));

      if (pedido.estado_pedido === 'Entregado') {
        registro.pedidosEntregados += 1;
      } else {
        registro.pedidosPendientes += 1;
      }
    });

    return Array.from(statsMap.entries())
      .filter(([key, value]) => key !== unassignedKey || value.pedidosAsignados > 0)
      .map(([, value]) => value)
      .sort((a, b) => b.ventasTotales - a.ventasTotales);
  }, [empleados, pedidos]);

  const totalEmpleadosActivos = stats.filter((item) => item.id !== 'sin-asignar').length;
  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <UserCheck className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-primary-dark dark:text-dark-text mb-2">
            Sección exclusiva para administradores
          </h1>
          <p className="text-primary-dark dark:text-dark-text-secondary">
            No tenés permisos para acceder a la información de usuarios.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-screen-2xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Briefcase className="w-10 h-10 text-primary dark:text-dark-accent" />
          <div>
            <h1 className="text-4xl font-bold text-primary-dark dark:text-dark-text">Usuarios</h1>
            <p className="text-primary-dark dark:text-dark-text-secondary">
              Gestioná credenciales y roles del equipo.
            </p>
          </div>
        </div>
      </div>

      <section className="card animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <ShieldCheck className="w-6 h-6 text-primary dark:text-dark-accent" />
          <div>
            <h2 className="text-2xl font-bold text-primary-dark dark:text-dark-text">Gestión de credenciales</h2>
            <p className="text-sm text-primary-dark dark:text-dark-text-secondary">
              Creá usuarios para tu equipo. Cada usuario tendrá acceso con permisos asignados.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            className="lg:col-span-2 bg-primary-light/60 dark:bg-dark-hover rounded-xl p-6 border border-primary/30 dark:border-dark-border space-y-4"
            onSubmit={handleCreateEmpleado}
          >
            <h3 className="flex items-center gap-2 text-lg font-semibold text-primary-dark dark:text-dark-text">
              <Plus className="w-5 h-5" />
              Nuevo usuario
            </h3>

            <div>
              <label className="label-field">Nombre y Apellido</label>
              <input
                type="text"
                value={newEmpleado.nombre}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, nombre: e.target.value }))}
                className="input-field"
                placeholder="Ej: Ana García"
                required
              />
            </div>
            <div>
              <label className="label-field">Usuario</label>
              <input
                type="text"
                value={newEmpleado.usuario}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, usuario: e.target.value }))}
                className="input-field"
                placeholder="Ej: agarcia"
                required
              />
            </div>
            <div>
              <label className="label-field">Contraseña</label>
              <input
                type="password"
                value={newEmpleado.password}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, password: e.target.value }))}
                className="input-field"
                placeholder="Mínimo 6 caracteres"
                minLength={6}
                required
              />
            </div>
            <div>
              <label className="label-field">Rol</label>
              <select
                value={newEmpleado.rol}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, rol: e.target.value as EmployeeRole }))}
                className="input-field"
              >
                {EMPLOYEE_ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-primary-dark/80 dark:text-dark-text-secondary mt-1">
                {EMPLOYEE_ROLE_OPTIONS.find((option) => option.value === newEmpleado.rol)?.description}
              </p>
            </div>
            <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2">
              <Save className="w-4 h-4" />
              Crear usuario
            </button>
          </form>

          <div className="lg:col-span-3 space-y-4">
            {loadingEmpleados ? (
              <div className="rounded-xl border border-dashed border-primary/40 p-6 text-center text-primary-dark dark:text-dark-text-secondary">
                Cargando usuarios...
              </div>
            ) : empleados.length === 0 ? (
              <div className="rounded-xl border border-dashed border-primary/40 p-6 text-center text-primary-dark dark:text-dark-text-secondary">
                Todavía no hay usuarios registrados.
              </div>
            ) : (
              <div className="space-y-4">
                {empleados.map((empleado) => {
                  const isEditing = editingId === empleado.id;
                  return (
                    <div
                      key={empleado.id}
                      className="rounded-xl border border-primary/30 dark:border-dark-border bg-white/90 dark:bg-dark-card p-5 shadow-sm transition-all duration-300 hover:shadow-lg animate-fade-in"
                    >
                      {isEditing ? (
                        <form className="space-y-4" onSubmit={handleUpdateEmpleado}>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="label-field">Nombre y Apellido</label>
                              <input
                                type="text"
                                value={editForm.nombre}
                                onChange={(e) =>
                                  setEditForm((prev) => ({ ...prev, nombre: e.target.value }))
                                }
                                className="input-field"
                                required
                              />
                            </div>
                            <div>
                              <label className="label-field">Usuario</label>
                              <input
                                type="text"
                                value={editForm.usuario}
                                onChange={(e) =>
                                  setEditForm((prev) => ({ ...prev, usuario: e.target.value }))
                                }
                                className="input-field"
                                required
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="label-field">Rol</label>
                              <select
                                value={editForm.rol}
                                onChange={(e) =>
                                  setEditForm((prev) => ({ ...prev, rol: e.target.value as EmployeeRole }))
                                }
                                className="input-field"
                              >
                                {EMPLOYEE_ROLE_OPTIONS.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                              <p className="text-xs text-primary-dark/80 dark:text-dark-text-secondary mt-1">
                                {EMPLOYEE_ROLE_OPTIONS.find((option) => option.value === editForm.rol)?.description}
                              </p>
                            </div>
                          </div>
                          <div>
                            <label className="label-field">Nueva contraseña (opcional)</label>
                            <input
                              type="password"
                              value={editForm.password}
                              onChange={(e) =>
                                setEditForm((prev) => ({ ...prev, password: e.target.value }))
                              }
                              className="input-field"
                              placeholder="Completar sólo si querés cambiarla"
                              minLength={6}
                            />
                          </div>
                          <div className="flex flex-wrap gap-2 justify-end">
                            <button
                              type="button"
                              onClick={resetForms}
                              className="btn-secondary flex items-center gap-2"
                            >
                              <X className="w-4 h-4" />
                              Cancelar
                            </button>
                            <button type="submit" className="btn-primary flex items-center gap-2">
                              <Save className="w-4 h-4" />
                              Guardar cambios
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div>
                            <h3 className="text-xl font-semibold text-primary-dark dark:text-dark-text">
                              {empleado.nombre}
                            </h3>
                            <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                              Usuario: <span className="font-mono">{empleado.usuario}</span>
                            </p>
                            <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                              Rol:{' '}
                              <span className="font-semibold">
                                {ROLE_LABELS[empleado.rol as EmployeeRole] ?? 'Empleado'}
                              </span>
                            </p>
                            <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary mt-1">
                              Alta: {new Date(empleado.created_at).toLocaleDateString('es-AR')}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 justify-end">
                            <button
                              onClick={() => startEdit(empleado, empleado.rol === 'developer' && !isDeveloper)}
                              className="btn-secondary flex items-center gap-2"
                              disabled={empleado.rol === 'developer' && !isDeveloper}
                              title={empleado.rol === 'developer' && !isDeveloper ? 'Solo un desarrollador puede editar este usuario' : undefined}
                            >
                              <Pencil className="w-4 h-4" />
                              Editar
                            </button>
                            <button
                              onClick={() => handleDeleteEmpleado(empleado, empleado.rol === 'developer' && !isDeveloper)}
                              className="flex items-center gap-2 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
                              disabled={empleado.rol === 'developer' && !isDeveloper}
                              title={empleado.rol === 'developer' && !isDeveloper ? 'Solo un desarrollador puede eliminar este usuario' : undefined}
                            >
                              <Trash2 className="w-4 h-4" />
                              Eliminar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <div className="card bg-gradient-to-r from-primary-light to-primary-medium dark:from-dark-card dark:to-dark-hover animate-fade-in">
          <div className="flex items-center gap-3 mb-4">
            <TrendingUp className="w-8 h-8 text-primary dark:text-dark-accent" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
              Resumen de desempeño
            </h2>
          </div>
          {loadingPedidos ? (
            <p className="text-primary-dark dark:text-dark-text-secondary">Cargando métricas...</p>
          ) : pedidos.length === 0 ? (
            <p className="text-primary-dark dark:text-dark-text-secondary">
              Todavía no hay pedidos asociados a usuarios.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">Usuarios activos</p>
                <p className="text-3xl font-bold text-primary dark:text-dark-accent">{totalEmpleadosActivos}</p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">Pedidos entregados</p>
                <p className="text-3xl font-bold text-green-600">
                  {stats.reduce((sum, item) => sum + item.pedidosEntregados, 0)}
                </p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary">Ventas totales</p>
                <p className="text-3xl font-bold text-primary dark:text-dark-accent">
                  {formatCurrency(stats.reduce((sum, item) => sum + item.ventasTotales, 0))}
                </p>
              </div>
            </div>
          )}
        </div>

        {!loadingPedidos && stats.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {stats.map((empleado) => (
              <div
                key={empleado.id}
                className="card hover:shadow-xl transition-all duration-300 animate-fade-in"
              >
                <div className="flex items-center gap-3 mb-4">
                  <UserCheck className="w-10 h-10 text-primary dark:text-dark-accent" />
                  <div>
                    <h3 className="text-2xl font-bold text-primary-dark dark:text-dark-text">
                      {empleado.nombre}
                    </h3>
                    <p className="text-primary-dark dark:text-dark-text-secondary text-sm">
                      {empleado.pedidosAsignados} pedidos asignados
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-primary-dark dark:text-dark-text-secondary">
                  <div className="flex justify-between">
                    <span>Pedidos entregados</span>
                    <span className="font-semibold text-green-600">{empleado.pedidosEntregados}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pedidos pendientes</span>
                    <span className="font-semibold text-yellow-600">{empleado.pedidosPendientes}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Ventas totales</span>
                    <span className="font-semibold text-primary">
                      {formatCurrency(empleado.ventasTotales)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ToastContainer />
    </div>
  );
}
