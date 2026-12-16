'use client';

import { useEffect, useState, useCallback } from 'react';
import { hash } from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import type { UserRole } from '@/contexts/AuthContext';
import { useAuth } from '@/contexts/AuthContext';
import { toTitleCase } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { Plus, Pencil, Trash2, X, KeyRound, Search, CreditCard, Eye, EyeOff, MapPin } from 'lucide-react';

type Sucursal = 'CC' | 'YB' | 'ambas';

const ROLE_META: Record<UserRole, { label: string; description: string; color: string }> = {
  admin:          { label: 'Administrador',  description: 'Acceso completo salvo funciones de desarrollo.',        color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  developer:      { label: 'Desarrollador',  description: 'Acceso total, herramientas de prueba y geolocalización.', color: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300' },
  empleado:       { label: 'Empleado',       description: 'Acceso operativo. Sin asistencias, contabilidad ni tienda.', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  tienda_virtual: { label: 'Tienda virtual', description: 'Solo administración de tienda virtual.',                color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  stock:          { label: 'Stock',          description: 'Solo acceso a la sección Stock.',                       color: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' },
  sanguchitos:    { label: 'Sanguchitos',    description: 'Solo acceso a la sección Sanguchitos.',                 color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' },
  estudio:        { label: 'Estudio',        description: 'Solo lectura: empleados, contabilidad y reportes.',     color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

const SUCURSAL_META: Record<Sucursal, string> = {
  CC:    'CC — Don Bosco',
  YB:    'YB — Yerba Buena',
  ambas: 'Ambas sucursales',
};

const ROLE_OPTIONS = (Object.keys(ROLE_META) as UserRole[]).filter((v) => v !== 'developer');


interface RawEmpleado {
  id: string;
  nombre: string | null;
  apellido: string | null;
  usuario: string | null;
  password_hash: string;
  password_text: string | null;
  rol: string | null;
  dni: string | null;
  sucursal: string | null;
  lugar_trabajo: string | null;
  requiere_fichaje: boolean | null;
}

interface FormState {
  nombre: string;
  apellido: string;
  usuario: string;
  password: string;
  dni: string;
  rol: UserRole;
  sucursal: Sucursal | '';
  lugar_trabajo: string;
  requiere_fichaje: boolean;
}

const EMPTY: FormState = {
  nombre: '', apellido: '', usuario: '', password: '', dni: '',
  rol: 'empleado', sucursal: '', lugar_trabajo: '', requiere_fichaje: true,
};

function initials(nombre: string, apellido: string) {
  return `${nombre[0] ?? ''}${apellido[0] ?? ''}`.toUpperCase() || '?';
}

export default function UsuariosPage() {
  const { isAdmin, isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [empleados, setEmpleados] = useState<RawEmpleado[]>([]);
  const [loading, setLoading]     = useState(true);
  const [puestos, setPuestos]     = useState<string[]>([]);

  const [modalOpen, setModalOpen]   = useState(false);
  const [editTarget, setEditTarget] = useState<RawEmpleado | null>(null);
  const [form, setForm]             = useState<FormState>({ ...EMPTY });
  const [saving, setSaving]         = useState(false);
  const [showPass, setShowPass]     = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RawEmpleado | null>(null);
  const [busqueda, setBusqueda]         = useState('');

  // Contraseñas visibles en la lista (solo developer)
  const [visiblePassIds, setVisiblePassIds] = useState<Set<string>>(new Set());
  const togglePassVisible = (id: string) =>
    setVisiblePassIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const fetchEmpleados = useCallback(async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('empleados')
      .select('id, nombre, apellido, usuario, password_hash, password_text, rol, dni, sucursal, lugar_trabajo, requiere_fichaje')
      .order('apellido')
      .order('nombre');
    if (!error) setEmpleados((data as RawEmpleado[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) void fetchEmpleados();
    else setLoading(false);
  }, [isAdmin, fetchEmpleados]);

  useEffect(() => {
    supabase.from('empleados_puestos' as any).select('nombre').order('nombre').then(({ data }) => {
      if (data) setPuestos((data as { nombre: string }[]).map((p) => p.nombre));
    });
  }, []);

  const openCreate = () => {
    setEditTarget(null);
    setForm({ ...EMPTY });
    setShowPass(false);
    setModalOpen(true);
  };

  const openEdit = (emp: RawEmpleado) => {
    if (emp.rol === 'developer' && !isDeveloper) {
      showToast('No podés editar un usuario Desarrollador.', 'info');
      return;
    }
    setEditTarget(emp);
    setForm({
      nombre:   emp.nombre?.trim() ?? '',
      apellido: emp.apellido?.trim() ?? '',
      usuario:  emp.usuario ?? '',
      password: '',
      dni:      emp.dni?.trim() ?? '',
      rol:           (emp.rol as UserRole) ?? 'empleado',
      sucursal:      (emp.sucursal as Sucursal) ?? '',
      lugar_trabajo: emp.lugar_trabajo ?? '',
      requiere_fichaje: emp.requiere_fichaje ?? true,
    });
    setShowPass(false);
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditTarget(null); };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nombre   = form.nombre.trim();
    const apellido = form.apellido.trim();
    const usuario  = form.usuario.trim().toLowerCase();
    const rol      = form.rol;

    if (!nombre || !apellido || !usuario || (!editTarget && !form.password.trim())) {
      showToast('Completá todos los campos.', 'error');
      return;
    }

    setSaving(true);
    try {
      const dniGuardar = form.dni.trim().replace(/\D/g, '') || null;
      const sucursalGuardar = (rol === 'empleado' && form.sucursal) ? form.sucursal : null;
      const puestoGuardar = (rol === 'empleado' && form.lugar_trabajo) ? form.lugar_trabajo : null;

      if (editTarget) {
        const payload: Record<string, unknown> = {
          nombre: toTitleCase(nombre),
          apellido: toTitleCase(apellido),
          usuario,
          rol,
          dni: dniGuardar,
          sucursal: sucursalGuardar,
          lugar_trabajo: puestoGuardar,
          requiere_fichaje: form.requiere_fichaje,
        };
        if (form.password.trim()) {
          payload.password_hash = await hash(form.password.trim(), 10);
          payload.password_text = form.password.trim();
        }
        const { error } = await (supabase as any).from('empleados').update(payload).eq('id', editTarget.id);
        if (error) throw error;
        showToast('Usuario actualizado.', 'success');
      } else {
        const payload: Record<string, unknown> = {
          nombre: toTitleCase(nombre),
          apellido: toTitleCase(apellido),
          usuario,
          rol,
          password_hash: await hash(form.password.trim(), 10),
          password_text: form.password.trim(),
          dni: dniGuardar,
          sucursal: sucursalGuardar,
          lugar_trabajo: puestoGuardar,
          requiere_fichaje: form.requiere_fichaje,
        };
        const { error } = await (supabase as any).from('empleados').insert([payload]);
        if (error) throw error;
        showToast('Usuario creado.', 'success');
      }
      closeModal();
      await fetchEmpleados();
    } catch (err: any) {
      showToast(err?.message ?? 'No se pudo guardar el usuario.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await (supabase as any).from('empleados').delete().eq('id', deleteTarget.id);
    if (error) showToast('No se pudo eliminar el usuario.', 'error');
    else { showToast('Usuario eliminado.', 'success'); await fetchEmpleados(); }
    setDeleteTarget(null);
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-zinc-500 dark:text-zinc-400">Sin acceso.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <ToastContainer />

      {/* Header */}
      <div className="border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-700 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-4">
          <div className="shrink-0">
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Usuarios</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Credenciales y roles del equipo</p>
          </div>
          <div className="relative flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar usuario..."
              className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 pl-9 pr-4 text-sm text-zinc-700 focus:border-brand focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="flex shrink-0 items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition hover:bg-orange-700 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      {/* Lista */}
      <div className="p-6">
        {loading ? (
          <p className="py-16 text-center text-zinc-400">Cargando...</p>
        ) : empleados.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-zinc-300 py-20 dark:border-zinc-700">
            <p className="text-sm text-zinc-400">No hay usuarios registrados.</p>
            <button type="button" onClick={openCreate} className="mt-4 rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white hover:bg-orange-700">
              Crear el primero
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {empleados
              .filter((emp) => {
                if (!busqueda.trim()) return true;
                const q = busqueda.toLowerCase();
                return (
                  emp.nombre?.toLowerCase().includes(q) ||
                  emp.apellido?.toLowerCase().includes(q) ||
                  emp.usuario?.toLowerCase().includes(q)
                );
              })
              .map((emp) => {
                const rol = (emp.rol as UserRole) ?? 'empleado';
                const meta = ROLE_META[rol] ?? ROLE_META.empleado;
                const isProtected = rol === 'developer' && !isDeveloper;
                const nombreCompleto = [emp.nombre, emp.apellido].filter(Boolean).join(' ');
                const passVisible = visiblePassIds.has(emp.id);
                return (
                  <div key={emp.id} className="flex items-start gap-4 rounded-md border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-800">
                    {/* Avatar */}
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand/10 text-base font-bold text-brand dark:bg-brand/20">
                      {initials(emp.nombre ?? '', emp.apellido ?? '')}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-zinc-900 dark:text-zinc-100">{nombreCompleto}</p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400 font-mono">@{emp.usuario}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.color}`}>
                          {meta.label}
                        </span>
                        {emp.sucursal && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                            <MapPin className="h-2.5 w-2.5" />
                            {SUCURSAL_META[emp.sucursal as Sucursal] ?? emp.sucursal}
                          </span>
                        )}
                        {emp.dni ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-500 dark:bg-zinc-700 dark:text-zinc-400">
                            <CreditCard className="h-2.5 w-2.5" />
                            {emp.dni}
                          </span>
                        ) : (
                          <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                            Sin DNI
                          </span>
                        )}
                        {emp.requiere_fichaje === false && (
                          <span className="inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-500 dark:bg-zinc-700 dark:text-zinc-400">
                            No ficha
                          </span>
                        )}
                      </div>

                      {/* Contraseña visible solo para developer */}
                      {isDeveloper && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <KeyRound className="h-3 w-3 shrink-0 text-zinc-400" />
                          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            {passVisible
                              ? (emp.password_text ?? '(sin registro)')
                              : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePassVisible(emp.id)}
                            className="ml-0.5 rounded p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                            title={passVisible ? 'Ocultar contraseña' : 'Ver contraseña'}
                          >
                            {passVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Acciones */}
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(emp)}
                        disabled={isProtected}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => !isProtected && setDeleteTarget(emp)}
                        disabled={isProtected}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        title="Eliminar"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Modal crear/editar */}
      {modalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={closeModal}>
            <div className="w-full max-w-xl rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>

              <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-700">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {editTarget ? 'Editar usuario' : 'Nuevo usuario'}
                </h2>
                <button type="button" onClick={closeModal} className="rounded-full p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-3 px-6 py-5">
                {/* Fila 1: Nombre + Apellido */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-zinc-400">Nombre</label>
                    <input
                      type="text" required placeholder="Ana"
                      value={form.nombre}
                      onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))}
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-zinc-400">Apellido</label>
                    <input
                      type="text" required placeholder="García"
                      value={form.apellido}
                      onChange={(e) => setForm((p) => ({ ...p, apellido: e.target.value }))}
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* Fila 2: Usuario + DNI */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-zinc-400">Usuario</label>
                    <input
                      type="text" required placeholder="agarcia"
                      value={form.usuario}
                      onChange={(e) => setForm((p) => ({ ...p, usuario: e.target.value }))}
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-zinc-400">
                      <CreditCard className="h-3 w-3" />
                      DNI <span className="normal-case font-normal text-zinc-300">(fichaje)</span>
                    </label>
                    <input
                      type="tel" inputMode="numeric" placeholder="12345678"
                      value={form.dni}
                      onChange={(e) => setForm((p) => ({ ...p, dni: e.target.value.replace(/\D/g, '') }))}
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* Fila 3: Contraseña */}
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-zinc-400">
                    <KeyRound className="h-3 w-3" />
                    {editTarget ? 'Nueva contraseña (opcional)' : 'Contraseña'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required={!editTarget}
                      placeholder={editTarget ? 'Dejar vacío para no cambiar' : 'Mínimo 6 caracteres'}
                      minLength={6}
                      value={form.password}
                      onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                      className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 pr-10 text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                      tabIndex={-1}
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Fila 4: Rol — 3 columnas */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-400">Rol</label>
                  <div className="grid grid-cols-3 gap-2">
                    {ROLE_OPTIONS.map((rol) => {
                      const meta = ROLE_META[rol];
                      return (
                        <button
                          key={rol}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, rol, sucursal: '' }))}
                          className={`rounded-xl border-2 px-3 py-2 text-left transition ${
                            form.rol === rol
                              ? 'border-brand bg-brand/5 dark:border-brand dark:bg-brand/10'
                              : 'border-zinc-200 bg-zinc-50 hover:bg-white dark:border-zinc-700 dark:bg-zinc-800/50'
                          }`}
                        >
                          <p className={`text-sm font-bold ${form.rol === rol ? 'text-brand' : 'text-zinc-700 dark:text-zinc-200'}`}>{meta.label}</p>
                          <p className="mt-0.5 text-[10px] leading-tight text-zinc-400">{meta.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sucursal — solo para empleados */}
                {form.rol === 'empleado' && (
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-zinc-400">
                      <MapPin className="h-3 w-3" />
                      Sucursal
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(SUCURSAL_META) as Sucursal[]).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, sucursal: s }))}
                          className={`rounded-xl border-2 px-2 py-2 text-center text-sm font-bold transition ${
                            form.sucursal === s
                              ? 'border-brand bg-brand/5 text-brand dark:border-brand dark:bg-brand/10'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-white dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-200'
                          }`}
                        >
                          {s === 'ambas' ? 'Ambas' : s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Puesto — todos los roles */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-400">Puesto</label>
                  <select
                    value={form.lugar_trabajo}
                    onChange={(e) => setForm((p) => ({ ...p, lugar_trabajo: e.target.value }))}
                    className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <option value="">— Sin asignar —</option>
                    {puestos.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                {/* Requiere fichaje */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border-2 border-zinc-200 px-3 py-2.5 dark:border-zinc-700">
                  <input
                    type="checkbox"
                    checked={!form.requiere_fichaje}
                    onChange={(e) => setForm((p) => ({ ...p, requiere_fichaje: !e.target.checked }))}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 text-brand focus:ring-brand"
                  />
                  <span>
                    <span className="block text-sm font-bold text-zinc-700 dark:text-zinc-200">No debe marcar asistencia</span>
                    <span className="block text-[11px] leading-tight text-zinc-400">No aparece en el panel de Asistencias y no puede fichar entrada/salida.</span>
                  </span>
                </label>

                <div className="flex gap-3 pt-1">
                  <button type="button" onClick={closeModal} className="flex-1 rounded-xl border-2 border-zinc-200 py-2.5 text-sm font-bold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-brand py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : editTarget ? 'Guardar cambios' : 'Crear usuario'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal eliminar */}
      {deleteTarget && (
        <ConfirmationModal
          isOpen
          title="Eliminar usuario"
          message={`¿Eliminar a ${deleteTarget.nombre} ${deleteTarget.apellido ?? ''}? Esta acción no se puede deshacer.`}
          confirmText="Eliminar"
          isDangerous
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
