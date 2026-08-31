'use client';

import { useState, useEffect, useMemo } from 'react';
import { Users } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { hash } from 'bcryptjs';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/contexts/AuthContext';
import EmployeeProfilePanel from './EmployeeProfilePanel';
import EmployeeCompactList from './EmployeeCompactList';
import EmpleadosDashboard from './EmpleadosDashboard';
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
  /** Cupo anual de vacaciones. null = todavia sin definir. */
  vacaciones_dias_disponibles: number | null;
}

// Gestión de empleados: dashboard de liquidaciones, lista, alta/edición y ficha.
// Se renderiza tanto en /empleados como dentro de la sección Asistencias (pestaña
// "Empleados"). Con `embedded` se omite el hero y el contenedor externo para que
// el layout lo provea quien lo embebe.
export default function EmpleadosManager({ embedded = false }: { embedded?: boolean }) {
  const { isEstudio, isAdmin, isDeveloper } = useAuth();
  const canManage = !isEstudio;
  const canConfigurePeriods = isAdmin || isDeveloper;
  const { showToast, ToastContainer } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const autoOpenPrintReportToken = searchParams.get('openPrintReport');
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

  useEffect(() => {
    const selectedId = searchParams.get('empleado');
    if (!selectedId) {
      setSelectedEmpleado(null);
      return;
    }
    const match = empleados.find((e) => e.id === selectedId) ?? null;
    setSelectedEmpleado(match);
  }, [empleados, searchParams]);

  useEffect(() => {
    if (!selectedEmpleado) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleSelectEmpleado(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEmpleado]);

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
    if (!canManage) {
      showToast('Tu perfil es de solo lectura.', 'info');
      return;
    }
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
        vacaciones_dias_disponibles: formData.vacaciones_dias_disponibles ?? null,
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
    if (!canManage) {
      showToast('Tu perfil es de solo lectura.', 'info');
      return;
    }
    if (!confirm('¿Eliminar empleado? Esta acción no se puede deshacer.')) return;
    const { error } = await supabaseAny.from('empleados').delete().eq('id', id);
    if (error) showToast('Error al eliminar', 'error');
    else {
      showToast('Empleado eliminado', 'success');
      fetchEmpleados();
      if (selectedEmpleado?.id === id) handleSelectEmpleado(null);
    }
  };

  const handleEdit = (emp: any) => {
    if (!canManage) {
      showToast('Tu perfil es de solo lectura.', 'info');
      return;
    }
    setFormData(emp);
    setFormOpen(true);
  };

  const handleSelectEmpleado = (emp: Empleado | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (emp?.id) params.set('empleado', emp.id);
    else params.delete('empleado');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const content = (
    <>
      <ToastContainer />

      {!embedded && (
        <header className="module-hero">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-brand dark:text-dark-accent" />
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">Empleados</h1>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Liquidación, descuentos e incidencias del personal.
          </p>
        </header>
      )}

      <div className="w-full xl:w-[calc(100%-6rem)] 2xl:w-[calc(100%-7rem)] xl:mx-auto">
        <EmpleadosDashboard
          empleadosCount={empleados.length}
          refreshTrigger={dashboardRefresh}
          autoOpenPrintReportToken={autoOpenPrintReportToken}
          canConfigurePeriods={canConfigurePeriods}
        />
      </div>

      <EmployeeCompactList
        empleados={filteredEmpleados}
        loading={loading}
        selectedId={selectedEmpleado?.id ?? null}
        onSelect={handleSelectEmpleado}
        onNewEmployee={() => { setFormData({}); setFormOpen(true); }}
        search={search}
        onSearchChange={setSearch}
        readOnly={!canManage}
      />

      {selectedEmpleado && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
            onClick={() => handleSelectEmpleado(null)}
          >
            <div
              className="h-[90vh] w-full max-w-[92vw] xl:max-w-[1500px] max-h-[90vh] overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <EmployeeProfilePanel
                empleado={selectedEmpleado}
                onClose={() => handleSelectEmpleado(null)}
                onEdit={canManage ? handleEdit : undefined}
                onDelete={canManage ? handleDelete : undefined}
                onDataChange={triggerDashboardRefresh}
                onShowToast={showToast}
                canLiquidarVacaciones={isAdmin || isDeveloper}
              />
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Employee Form Modal */}
      {canManage && formOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-xl dark:bg-zinc-900">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-white">
                  {formData.id ? 'Editar Empleado' : 'Nuevo Empleado'}
                </h2>
                <button
                  aria-label="Cerrar formulario de empleado"
                  onClick={() => { setFormOpen(false); setFotoFile(null); }}
                  className="btn-secondary rounded-full p-2"
                >
                  <X className="h-5 w-5 text-zinc-500" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Nombre</label>
                    <input
                      name="nombre"
                      autoComplete="given-name"
                      required
                      value={formData.nombre || ''}
                      onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                      placeholder="Ej. Juan"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Apellido</label>
                    <input
                      name="apellido"
                      autoComplete="family-name"
                      value={formData.apellido || ''}
                      onChange={(e) => setFormData({ ...formData, apellido: e.target.value })}
                      placeholder="Ej. Pérez"
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Legajo</label>
                    <input
                      name="legajo"
                      autoComplete="off"
                      readOnly
                      value={formData.id ? (formData.legajo || '') : 'Se genera automáticamente'}
                      className="input-field cursor-not-allowed bg-zinc-50 text-zinc-500 dark:text-zinc-400"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">DNI</label>
                    <input
                      name="dni"
                      autoComplete="off"
                      value={formData.dni || ''}
                      onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                      placeholder="Ej. 12345678"
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Puesto / Lugar</label>
                    <input
                      name="lugar_trabajo"
                      autoComplete="organization-title"
                      value={formData.lugar_trabajo || ''}
                      onChange={(e) => setFormData({ ...formData, lugar_trabajo: e.target.value })}
                      placeholder="Ej. Cocina, Caja, Salón..."
                      className="input-field"
                    />
                  </div>
                  {canConfigurePeriods && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Vacaciones (cupo en días)
                      </label>
                      <input
                        name="vacaciones_dias_disponibles"
                        type="number"
                        min={0}
                        autoComplete="off"
                        value={
                          formData.vacaciones_dias_disponibles === null ||
                          formData.vacaciones_dias_disponibles === undefined
                            ? ''
                            : String(formData.vacaciones_dias_disponibles)
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          const parsed = Number(raw);
                          setFormData({
                            ...formData,
                            vacaciones_dias_disponibles:
                              raw === '' || !Number.isFinite(parsed) || parsed < 0
                                ? null
                                : Math.floor(parsed),
                          });
                        }}
                        placeholder="Ej. 14"
                        className="input-field"
                      />
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Vacío = sin cupo definido.
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Foto</label>
                  <input
                    name="foto_empleado"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFotoFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand/10 file:text-brand hover:file:bg-brand/20"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => { setFormOpen(false); setFotoFile(null); }}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );

  if (embedded) return content;

  return (
    <div className="app-module module-empleados max-w-screen-2xl mx-auto space-y-6">
      {content}
    </div>
  );
}
