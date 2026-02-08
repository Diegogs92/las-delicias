'use client';

import { useState, useEffect, useMemo } from 'react';
import { Briefcase } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { hash } from 'bcryptjs';
import { useToast } from '@/hooks/useToast';
import EmployeeProfilePanel from './components/EmployeeProfilePanel';
import EmployeeCompactList from './components/EmployeeCompactList';
import EmpleadosDashboard from './components/EmpleadosDashboard';
import EmptyProfileState from './components/EmptyProfileState';
import ModalPortal from '@/components/ModalPortal';
import { X } from 'lucide-react';

const supabaseAny = supabase as any;

interface Empleado {
  id: string;
  nombre: string;
  apellido: string | null;
  dni: string | null;
  legajo: string | null;
  lugar_trabajo: string | null;
  foto_url: string | null;
  usuario_id: string | null;
  fecha_nacimiento: string | null;
}

function EmpleadosPageContent() {
  const { showToast, ToastContainer } = useToast();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [selectedEmpleado, setSelectedEmpleado] = useState<Empleado | null>(null);

  // Form State
  const [formOpen, setFormOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Empleado>>({});
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [dashboardRefresh, setDashboardRefresh] = useState(0);

  const triggerDashboardRefresh = () => setDashboardRefresh((n) => n + 1);

  const fetchEmpleados = async () => {
    setLoading(true);
    const { data, error } = await supabaseAny
      .from('empleados')
      .select('*')
      .order('apellido', { ascending: true, nullsFirst: false })
      .order('nombre');

    if (error) {
      console.error(error);
      showToast('Error cargando empleados', 'error');
    } else {
      setEmpleados(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchEmpleados();
  }, []);

  const filteredEmpleados = useMemo(() => {
    const s = search.toLowerCase();
    return empleados.filter(e =>
      e.nombre.toLowerCase().includes(s) ||
      e.apellido?.toLowerCase().includes(s) ||
      e.legajo?.toLowerCase().includes(s)
    );
  }, [empleados, search]);

  // Image Upload Helper
  const uploadFoto = async (id: string) => {
    if (!fotoFile) return null;
    const fileExt = fotoFile.name.split('.').pop();
    const filePath = `avatar_${id}_${Date.now()}.${fileExt}`;
    const { error } = await supabase.storage.from('empleados-fotos').upload(filePath, fotoFile);
    if (error) return null;
    const { data } = supabase.storage.from('empleados-fotos').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const buildLegajo = () => {
    const existingLegajos = new Set(empleados.map(e => e.legajo).filter(Boolean));
    for (let i = 0; i < 20; i++) {
      const code = `L${Math.floor(1000 + Math.random() * 9000)}`;
      if (!existingLegajos.has(code)) return code;
    }
    return `L${Math.floor(1000 + Math.random() * 9000)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nombre) return;

    setSaving(true);
    try {
      const isNew = !formData.id;
      const payload: Record<string, any> = {
        nombre: formData.nombre,
        apellido: formData.apellido,
        dni: formData.dni,
        legajo: isNew ? buildLegajo() : formData.legajo,
        lugar_trabajo: formData.lugar_trabajo,
        fecha_nacimiento: formData.fecha_nacimiento,
      };

      let currentId = formData.id;

      if (currentId) {
        await supabaseAny.from('empleados').update(payload).eq('id', currentId);
      } else {
        const nombre = (formData.nombre || '').trim().toLowerCase().replace(/\s+/g, '');
        const apellido = (formData.apellido || '').trim().toLowerCase().replace(/\s+/g, '');
        const usuario = apellido ? `${nombre}.${apellido}` : nombre;
        payload.usuario = usuario;
        payload.password_hash = await hash('1234', 10);
        payload.rol = 'user';

        const { data, error } = await supabaseAny.from('empleados').insert([payload]).select().single();
        if (error) throw error;
        currentId = data?.id;
      }

      if (fotoFile && currentId) {
        const url = await uploadFoto(currentId);
        if (url) {
          await supabaseAny.from('empleados').update({ foto_url: url }).eq('id', currentId);
        }
      }

      showToast('Empleado guardado', 'success');
      setFormOpen(false);
      setFotoFile(null);
      fetchEmpleados();
    } catch (error) {
      console.error(error);
      showToast('Error guardando', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('¿Eliminar empleado? Esta acción no se puede deshacer.')) return;
    const { error } = await supabaseAny.from('empleados').delete().eq('id', id);
    if (error) showToast('Error al eliminar', 'error');
    else {
      showToast('Empleado eliminado', 'success');
      fetchEmpleados();
      if (selectedEmpleado?.id === id) setSelectedEmpleado(null);
    }
  };

  const handleEdit = (emp: any) => {
    setFormData(emp);
    setFormOpen(true);
  };

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6">
      <ToastContainer />

      {/* Header */}
      <header>
        <div className="flex items-center gap-2 text-primary mb-2">
          <Briefcase className="h-6 w-6" />
          <p className="font-bold uppercase tracking-widest text-primary/80 text-xs">Recursos Humanos</p>
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Gestión de Personal</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          Administración simplificada de empleados.
        </p>
      </header>

      {/* Dashboard KPIs */}
      <EmpleadosDashboard empleadosCount={empleados.length} refreshTrigger={dashboardRefresh} />

      {/* Master-Detail Grid */}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr] items-start">
        {/* LEFT: Compact List */}
        <EmployeeCompactList
          empleados={filteredEmpleados}
          loading={loading}
          selectedId={selectedEmpleado?.id ?? null}
          onSelect={setSelectedEmpleado}
          onNewEmployee={() => { setFormData({}); setFormOpen(true); }}
          search={search}
          onSearchChange={setSearch}
        />

        {/* RIGHT: Profile or Empty State */}
        {selectedEmpleado ? (
          <EmployeeProfilePanel
            empleado={selectedEmpleado}
            onClose={() => setSelectedEmpleado(null)}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onDataChange={triggerDashboardRefresh}
          />
        ) : (
          <EmptyProfileState />
        )}
      </div>

      {/* Employee Form Modal */}
      {formOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {formData.id ? 'Editar Empleado' : 'Nuevo Empleado'}
                </h2>
                <button
                  onClick={() => { setFormOpen(false); setFotoFile(null); }}
                  className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5 text-slate-500" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Nombre</label>
                    <input
                      required
                      value={formData.nombre || ''}
                      onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                      placeholder="Ej. Juan"
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Apellido</label>
                    <input
                      value={formData.apellido || ''}
                      onChange={(e) => setFormData({ ...formData, apellido: e.target.value })}
                      placeholder="Ej. Pérez"
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Legajo</label>
                    <input
                      readOnly
                      value={formData.id ? (formData.legajo || '') : 'Se genera automáticamente'}
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm bg-slate-50 text-slate-500 cursor-not-allowed dark:bg-slate-950 dark:border-slate-700 dark:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">DNI</label>
                    <input
                      value={formData.dni || ''}
                      onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                      placeholder="Ej. 12345678"
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Puesto / Lugar</label>
                  <input
                    value={formData.lugar_trabajo || ''}
                    onChange={(e) => setFormData({ ...formData, lugar_trabajo: e.target.value })}
                    placeholder="Ej. Cocina, Caja, Salón..."
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:bg-slate-950 dark:border-slate-700 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Foto</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFotoFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => { setFormOpen(false); setFotoFile(null); }}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : 'Guardar'}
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

export default function EmpleadosPage() {
  return <EmpleadosPageContent />;
}
