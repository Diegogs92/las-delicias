'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  UserPlus,
  Pencil,
  Trash2,
  Briefcase
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { hash } from 'bcryptjs';
import { useToast } from '@/hooks/useToast';
import { getInitials, formatNombreCompleto } from './utils';
import EmployeeProfilePanel from './components/EmployeeProfilePanel';
import ModalPortal from '@/components/ModalPortal';
import { X } from 'lucide-react';
import { useEmployeePanel } from '@/contexts/EmployeePanelContext';

const supabaseAny = supabase as any;

// Reusing existing types or defining minimal local types if needed.
// Ideally usage of shared types, but for now assuming EmpleadoExtra structure match.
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
  const { setIsPanelOpen } = useEmployeePanel();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [selectedEmpleado, setSelectedEmpleado] = useState<Empleado | null>(null);

  // Form State
  const [formOpen, setFormOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Empleado>>({});
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  // Update context when panel opens/closes
  useEffect(() => {
    setIsPanelOpen(!!selectedEmpleado);
  }, [selectedEmpleado, setIsPanelOpen]);

  const fetchEmpleados = async () => {
    setLoading(true);
    const { data, error } = await supabaseAny
      .from('empleados')
      .select('*')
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
        // Generate default auth fields for new employee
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

  return (
    <div className="flex bg-slate-50 dark:bg-slate-950 min-h-screen">
      <ToastContainer />

      {/* Main Content */}
      <div className={`flex-1 p-6 transition-all duration-300 ${selectedEmpleado ? 'mr-[450px]' : ''}`}>
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <Briefcase className="h-6 w-6" />
            <p className="font-bold uppercase tracking-widest text-primary/80 text-xs">Recursos Humanos</p>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Gestión de Personal</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Administración simplificada de empleados.
          </p>
        </header>

        {/* Toolbar */}
        <div className="flex flex-col md:flex-row gap-4 justify-between items-center mb-6 bg-white dark:bg-state-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nombre, legajo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <button
            onClick={() => {
              setFormData({});
              setFormOpen(true);
            }}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-primary/20 hover:bg-primary-dark transition-all hover:scale-105 active:scale-95"
          >
            <UserPlus className="h-4 w-4" />
            <span>Nuevo Empleado</span>
          </button>
        </div>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Empleado</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Legajo</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Puesto</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEmpleados.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                      No se encontraron empleados.
                    </td>
                  </tr>
                ) : (
                  filteredEmpleados.map((empleado) => (
                    <tr
                      key={empleado.id}
                      onClick={() => setSelectedEmpleado(empleado)}
                      className={`
                        cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50
                        ${selectedEmpleado?.id === empleado.id ? 'bg-primary/5 dark:bg-primary/10' : ''}
                      `}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden text-sm font-bold text-slate-500 border border-slate-200 dark:border-slate-700">
                            {empleado.foto_url ? (
                              <img src={empleado.foto_url} alt="Avatar" className="h-full w-full object-cover" />
                            ) : (
                              getInitials(formatNombreCompleto(empleado as any))
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{formatNombreCompleto(empleado as any)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400 font-mono">
                        {empleado.legajo || '-'}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {empleado.lugar_trabajo || 'Sin Asignar'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setFormData(empleado);
                              setFormOpen(true);
                            }}
                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(empleado.id)}
                            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Panel */}
      {selectedEmpleado && (
        <EmployeeProfilePanel
          empleado={selectedEmpleado}
          onClose={() => setSelectedEmpleado(null)}
        />
      )}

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
                  onClick={() => setFormOpen(false)}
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
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm dark:bg-slate-950 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Apellido</label>
                    <input
                      value={formData.apellido || ''}
                      onChange={(e) => setFormData({ ...formData, apellido: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm dark:bg-slate-950 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Legajo</label>
                    <input
                      readOnly
                      value={formData.id ? (formData.legajo || '') : 'Se genera automáticamente'}
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm bg-slate-50 text-slate-500 cursor-not-allowed dark:bg-slate-950 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">DNI</label>
                    <input
                      value={formData.dni || ''}
                      onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-sm dark:bg-slate-950 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Puesto / Lugar</label>
                  <input
                    value={formData.lugar_trabajo || ''}
                    onChange={(e) => setFormData({ ...formData, lugar_trabajo: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-sm dark:bg-slate-950 dark:border-slate-700"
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
                    onClick={() => setFormOpen(false)}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
                  >
                    Guardar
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
