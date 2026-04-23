'use client';

import { useEffect, useState, useCallback } from 'react';
import { hash } from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import type { Database, Empleado } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { toTitleCase } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { UserCheck, ShieldCheck, Plus, Pencil, Trash2, Save, X } from 'lucide-react';

type EmployeeRole = 'admin' | 'user' | 'developer' | 'lector' | 'salon' | 'fanzolato';

const ROLE_LABELS: Record<EmployeeRole, string> = {
  admin: 'Administrador',
  user: 'Empleado',
  developer: 'Desarrollador',
  lector: 'Lector',
  salon: 'Salón',
  fanzolato: 'Fanzolato',
};

interface EmpleadoFormState {
  nombre: string;
  apellido: string;
  usuario: string;
  password: string;
  rol: EmployeeRole;
}

const EMPLOYEE_ROLE_OPTIONS: Array<{ value: EmployeeRole; label: string; description: string }> = [
  { value: 'user', label: 'Empleado', description: 'Puede gestionar pedidos y clientes.' },
  { value: 'admin', label: 'Administrador', description: 'Acceso completo, incluye gestión de usuarios.' },
  { value: 'developer', label: 'Desarrollador', description: 'Acceso total para mantenimiento y soporte.' },
  { value: 'fanzolato', label: 'Fanzolato', description: 'Solo accede a Fanzolato y Sanguchitos.' },
  { value: 'salon', label: 'Salón', description: 'Solo administración de tienda virtual.' },
  { value: 'lector', label: 'Lector', description: 'Solo lectura: puede ver todo y descargar reportes.' },
];

const EMPTY_EMPLOYEE: EmpleadoFormState = {
  nombre: '',
  apellido: '',
  usuario: '',
  password: '',
  rol: 'user',
};

const EMPLEADOS_TABLE = 'empleados' as const;
type EmpleadoInsert = Database['public']['Tables'][typeof EMPLEADOS_TABLE]['Insert'];
type EmpleadoUpdate = Database['public']['Tables'][typeof EMPLEADOS_TABLE]['Update'];

export default function UsuariosPage() {
  const { isAdmin, isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);

  const [newEmpleado, setNewEmpleado] = useState<EmpleadoFormState>({ ...EMPTY_EMPLOYEE });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EmpleadoFormState>({ ...EMPTY_EMPLOYEE });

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
      setLoadingEmpleados(false);
      return;
    }

    void fetchEmpleados();
  }, [isAdmin, fetchEmpleados]);

  const resetForms = () => {
    setNewEmpleado({ ...EMPTY_EMPLOYEE });
    setEditingId(null);
    setEditForm({ ...EMPTY_EMPLOYEE });
  };

  const handleCreateEmpleado = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedNombre = newEmpleado.nombre.trim();
    const trimmedApellido = newEmpleado.apellido.trim();
    const trimmedUser = newEmpleado.usuario.trim().toLowerCase();
    const trimmedPassword = newEmpleado.password.trim();
    const selectedRole: EmployeeRole =
      newEmpleado.rol === 'admin' || newEmpleado.rol === 'developer' || newEmpleado.rol === 'lector' || newEmpleado.rol === 'salon'
        ? newEmpleado.rol
        : 'user';

    if (!trimmedNombre || !trimmedApellido || !trimmedUser || !trimmedPassword) {
      showToast('Completa todos los campos para crear un usuario', 'error');
      return;
    }

    try {
      const passwordHash = await hash(trimmedPassword, 10);
      const nuevoEmpleado: EmpleadoInsert = {
        nombre: toTitleCase(trimmedNombre),
        apellido: toTitleCase(trimmedApellido),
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
      const message = error instanceof Error ? error.message : '';
      if (message) {
        showToast(`No se pudo crear el usuario: ${message}`, 'error');
      } else {
        showToast('No se pudo crear el usuario. Verificá que el nombre de usuario no exista.', 'error');
      }
    }
  };

  const startEdit = (empleado: Empleado, isProtectedDev: boolean) => {
    if (isProtectedDev) {
      showToast('No podés editar un usuario Desarrollador.', 'info');
      return;
    }
    const nombreFallback = empleado.nombre?.trim() || '';
    const apellidoFallback = empleado.apellido?.trim() || '';
    const nombreParts = apellidoFallback
      ? { nombre: nombreFallback, apellido: apellidoFallback }
      : (() => {
          const parts = nombreFallback.split(/\s+/).filter(Boolean);
          if (parts.length <= 1) return { nombre: nombreFallback, apellido: '' };
          return { nombre: parts[0], apellido: parts.slice(1).join(' ') };
        })();
    setEditingId(empleado.id);
    setEditForm({
      nombre: nombreParts.nombre,
      apellido: nombreParts.apellido,
      usuario: empleado.usuario,
      password: '',
      rol: (empleado.rol as EmployeeRole) ?? 'user',
    });
  };

  const handleUpdateEmpleado = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) return;

    const trimmedNombre = editForm.nombre.trim();
    const trimmedApellido = editForm.apellido.trim();
    const trimmedUser = editForm.usuario.trim().toLowerCase();

    if (!trimmedNombre || !trimmedApellido || !trimmedUser) {
      showToast('El nombre, apellido y usuario son obligatorios', 'error');
      return;
    }

    const selectedRole: EmployeeRole =
      editForm.rol === 'admin' || editForm.rol === 'developer' || editForm.rol === 'lector' || editForm.rol === 'salon'
        ? editForm.rol
        : 'user';

    const updatePayload: EmpleadoUpdate = {
      nombre: toTitleCase(trimmedNombre),
      apellido: toTitleCase(trimmedApellido),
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
      const message = error instanceof Error ? error.message : '';
      if (message) {
        showToast(`No se pudo actualizar el usuario: ${message}`, 'error');
      } else {
        showToast('No se pudo actualizar el usuario. Probá con otro nombre de usuario.', 'error');
      }
    }
  };

  const handleDeleteEmpleado = async (empleado: Empleado, isProtectedDev: boolean) => {
    if (isProtectedDev) {
      showToast('No podés eliminar un usuario Desarrollador.', 'info');
      return;
    }
    const nombreCompleto = empleado.apellido ? `${empleado.apellido} ${empleado.nombre}` : empleado.nombre;
    const confirmDelete = window.confirm(`¿Eliminar a "${nombreCompleto}"? Esta acción no se puede deshacer.`);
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

  if (!isAdmin) {
    return (
      <div className="app-module module-usuarios max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <UserCheck className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Acceso restringido
          </h1>
          <p className="text-slate-900 dark:text-dark-text-secondary">
            No tenés permisos para acceder a la información de usuarios.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module module-usuarios max-w-screen-2xl mx-auto space-y-6">
      <div className="module-hero flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Usuarios</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Credenciales y roles del equipo.
          </p>
        </div>
      </div>

      <section className="card animate-fade-in">
        <div className="flex items-center gap-3 mb-6">
          <UserCheck className="w-6 h-6 text-primary dark:text-dark-accent" />
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-dark-text">Gestión de credenciales</h2>
            <p className="text-sm text-slate-900 dark:text-dark-text-secondary">
              Creá usuarios para tu equipo. Cada usuario tendrá acceso con permisos asignados.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            className="lg:col-span-2 bg-primary-light/60 dark:bg-dark-hover rounded-xl p-6 border border-primary/30 dark:border-dark-border space-y-4"
            onSubmit={handleCreateEmpleado}
          >
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-dark-text">
              <Plus className="w-5 h-5" />
              Nuevo usuario
            </h3>

            <div>
              <label className="label-field">Nombre</label>
              <input
                type="text"
                value={newEmpleado.nombre}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, nombre: e.target.value }))}
                className="input-field"
                placeholder="Ej: Ana"
                required
              />
            </div>
            <div>
              <label className="label-field">Apellido</label>
              <input
                type="text"
                value={newEmpleado.apellido}
                onChange={(e) => setNewEmpleado((prev) => ({ ...prev, apellido: e.target.value }))}
                className="input-field"
                placeholder="Ej: García"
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
              <p className="text-xs text-slate-700 dark:text-dark-text-secondary mt-1">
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
              <div className="rounded-xl border border-dashed border-primary/40 p-6 text-center text-slate-900 dark:text-dark-text-secondary">
                Cargando usuarios...
              </div>
            ) : empleados.length === 0 ? (
              <div className="rounded-xl border border-dashed border-primary/40 p-6 text-center text-slate-900 dark:text-dark-text-secondary">
                Todavía no hay usuarios registrados.
              </div>
            ) : (
              <div className="space-y-4">
                {empleados.map((empleado) => {
                  const isEditing = editingId === empleado.id;
                  const nombreCompleto = empleado.apellido ? `${empleado.apellido} ${empleado.nombre}` : empleado.nombre;
                  return (
                    <div
                      key={empleado.id}
                      className="rounded-xl border border-primary/30 dark:border-dark-border bg-white/90 dark:bg-dark-card p-5 shadow-sm transition-all duration-300 hover:shadow-lg animate-fade-in"
                    >
                      {isEditing ? (
                        <form className="space-y-4" onSubmit={handleUpdateEmpleado}>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="label-field">Nombre</label>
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
                              <label className="label-field">Apellido</label>
                              <input
                                type="text"
                                value={editForm.apellido}
                                onChange={(e) =>
                                  setEditForm((prev) => ({ ...prev, apellido: e.target.value }))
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
                              <p className="text-xs text-slate-700 dark:text-dark-text-secondary mt-1">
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
                            <h3 className="text-xl font-semibold text-slate-900 dark:text-dark-text">
                              {nombreCompleto}
                            </h3>
                            <p className="text-sm text-slate-700 dark:text-dark-text-secondary">
                              Usuario: <span className="font-mono">{empleado.usuario}</span>
                            </p>
                            <p className="text-sm text-slate-700 dark:text-dark-text-secondary">
                              Rol:{' '}
                              <span className="font-semibold">
                                {ROLE_LABELS[empleado.rol as EmployeeRole] ?? 'Empleado'}
                              </span>
                            </p>
                            <p className="text-xs text-slate-500 dark:text-dark-text-secondary mt-1">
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

      <ToastContainer />
    </div>
  );
}
