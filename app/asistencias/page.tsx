'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Loader2, MapPin, Printer, ShieldAlert, Trash2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { etiquetaEstado, etiquetaTurno, TZ } from '@/lib/fichaje/turnos';
import type { EmpleadoFichaje, FichajeEstado, FichajeTurno, Sucursal } from '@/types/database';

type FichajeConRelaciones = EmpleadoFichaje & {
  empleado?: { nombre: string | null; apellido: string | null; usuario: string | null } | null;
  sucursal?: { codigo: string; nombre: string } | null;
};

function hoyIsoLocal(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return fmt;
}

function formatearHora(iso?: string | null) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function colorEstado(estado: FichajeEstado) {
  if (estado === 'puntual')
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
  if (estado === 'tarde')
    return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300';
  return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
}

export default function AsistenciasPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, isAdmin, isDeveloper } = useAuth();
  const autorizado = isAdmin || isDeveloper;

  const [fecha, setFecha] = useState<string>(hoyIsoLocal());
  const [fichajes, setFichajes] = useState<FichajeConRelaciones[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace('/');
      return;
    }
  }, [isAuthenticated, isLoading, router]);

  // Cargar sucursales para el panel de geo (solo developer)
  useEffect(() => {
    if (!isDeveloper) return;
    supabase
      .from('sucursales')
      .select('id, codigo, nombre, activo, geo_habilitado, qr_token, radio_metros, latitud, longitud, created_at, updated_at')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => { if (data) setSucursales(data as unknown as Sucursal[]); });
  }, [isDeveloper]);

  const eliminarFichaje = async (id: string) => {
    if (!confirm('¿Eliminar este registro de fichaje?')) return;
    setEliminandoId(id);
    const { error: err } = await supabase.from('empleados_fichajes').delete().eq('id', id);
    if (!err) setFichajes((prev) => prev.filter((f) => f.id !== id));
    setEliminandoId(null);
  };

  const toggleGeo = async (sucursal: Sucursal) => {
    setTogglingId(sucursal.id);
    try {
      const res = await fetch('/api/fichaje/sucursales', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sucursal_id: sucursal.id, geo_habilitado: !sucursal.geo_habilitado }),
      });
      if (res.ok) {
        setSucursales((prev) =>
          prev.map((s) => s.id === sucursal.id ? { ...s, geo_habilitado: !s.geo_habilitado } : s),
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  useEffect(() => {
    if (!autorizado) return;

    let cancelado = false;
    setCargando(true);
    setError(null);
    (async () => {
      const { data, error: err } = await supabase
        .from('empleados_fichajes')
        .select(
          'id, empleado_id, sucursal_id, fecha, turno, estado, hora_entrada, hora_salida, distancia_entrada_m, distancia_salida_m, observaciones, created_at, updated_at, empleado:empleados(nombre, apellido, usuario), sucursal:sucursales(codigo, nombre)'
        )
        .eq('fecha', fecha)
        .order('hora_entrada', { ascending: true });

      if (cancelado) return;

      if (err) {
        setError(err.message);
      } else {
        setFichajes((data as unknown as FichajeConRelaciones[]) || []);
      }
      setCargando(false);
    })();
    return () => {
      cancelado = true;
    };
  }, [fecha, autorizado]);

  const resumen = useMemo(() => {
    let puntuales = 0;
    let tarde = 0;
    let ausentes = 0;
    for (const f of fichajes) {
      if (f.estado === 'puntual') puntuales++;
      else if (f.estado === 'tarde') tarde++;
      else ausentes++;
    }
    return { total: fichajes.length, puntuales, tarde, ausentes };
  }, [fichajes]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Cargando…
      </div>
    );
  }

  if (!autorizado) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-red-300 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
        <ShieldAlert className="mb-2 h-5 w-5" />
        No tenés permisos para ver esta página.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Clock className="h-6 w-6 text-[#c77a1f]" />
            Fichajes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Asistencias registradas vía QR con geolocalización.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <Link
            href="/asistencias/qr"
            className="inline-flex items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16]"
          >
            <Printer className="h-4 w-4" />
            Imprimir QR
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <TarjetaResumen label="Registros" valor={resumen.total} icon={<Users className="h-4 w-4" />} />
        <TarjetaResumen label="Puntuales" valor={resumen.puntuales} color="emerald" />
        <TarjetaResumen label="Tarde" valor={resumen.tarde} color="yellow" />
        <TarjetaResumen label="Ausentes" valor={resumen.ausentes} color="red" />
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Panel geo — solo developer */}
      {isDeveloper && sucursales.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Restricción geolocalización
            </h2>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Cuando está desactivada, cualquier ubicación puede fichar (solo para pruebas).
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sucursales.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{s.nombre}</p>
                  <p className="text-xs text-slate-400">Código {s.codigo} · Radio {s.radio_metros}m</p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === s.id}
                  onClick={() => toggleGeo(s)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                    s.geo_habilitado ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  title={s.geo_habilitado ? 'Geolocalización activa — click para desactivar' : 'Geolocalización desactivada — click para activar'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      s.geo_habilitado ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {cargando ? (
          <div className="flex items-center justify-center py-12 text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Cargando fichajes…
          </div>
        ) : fichajes.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Sin fichajes registrados para {fecha}.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left">Empleado</th>
                <th className="px-3 py-2 text-left">Turno</th>
                <th className="px-3 py-2 text-left">Estado</th>
                <th className="px-3 py-2 text-left">Entrada</th>
                <th className="px-3 py-2 text-left">Salida</th>
                <th className="px-3 py-2 text-left">Sucursal</th>
                <th className="px-3 py-2 text-left">Distancia</th>
                {isDeveloper && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {fichajes.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                    {[f.empleado?.nombre, f.empleado?.apellido].filter(Boolean).join(' ') ||
                      f.empleado?.usuario ||
                      '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                    {etiquetaTurno(f.turno as FichajeTurno)}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${colorEstado(f.estado as FichajeEstado)}`}
                    >
                      {etiquetaEstado(f.estado as FichajeEstado)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                    {formatearHora(f.hora_entrada)}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                    {formatearHora(f.hora_salida)}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                    {f.sucursal?.nombre || '—'}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-500">
                    <MapPin className="mr-0.5 inline h-3 w-3" />
                    {f.distancia_entrada_m != null
                      ? `${Math.round(Number(f.distancia_entrada_m))}m`
                      : '—'}
                  </td>
                  {isDeveloper && (
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => eliminarFichaje(f.id)}
                        disabled={eliminandoId === f.id}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        title="Eliminar registro"
                      >
                        {eliminandoId === f.id
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : <Trash2 className="h-4 w-4" />}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function TarjetaResumen({
  label,
  valor,
  color,
  icon,
}: {
  label: string;
  valor: number;
  color?: 'emerald' | 'yellow' | 'red';
  icon?: React.ReactNode;
}) {
  const accent =
    color === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : color === 'yellow'
      ? 'text-yellow-600 dark:text-yellow-400'
      : color === 'red'
      ? 'text-red-600 dark:text-red-400'
      : 'text-slate-700 dark:text-slate-200';
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className={`mt-1 text-2xl font-bold ${accent}`}>{valor}</p>
    </div>
  );
}
