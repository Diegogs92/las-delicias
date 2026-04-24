'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  ShieldAlert,
  Store,
  User,
} from 'lucide-react';

type Empleado = { id: string; nombre: string; usuario: string };

type Resultado = {
  tipo: 'entrada' | 'salida';
  empleado: string;
  turnoEtiqueta: string;
  estadoEtiqueta: string;
  estado: 'puntual' | 'tarde' | 'ausente';
  hora: string;
  fecha: string;
  sucursal: string;
  distanciaMetros: number;
};

type Coords = { lat: number; lng: number; accuracy: number };

export default function FicharClient() {
  const searchParams = useSearchParams();
  const codigo = (searchParams.get('s') || '').toUpperCase();
  const token = searchParams.get('t') || '';

  const [sucursalNombre, setSucursalNombre] = useState<string>('');
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);
  const [cargaError, setCargaError] = useState<string | null>(null);

  const [empleadoId, setEmpleadoId] = useState('');
  const [password, setPassword] = useState('');

  const [coords, setCoords] = useState<Coords | null>(null);
  const [coordsError, setCoordsError] = useState<string | null>(null);
  const [coordsLoading, setCoordsLoading] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [enviarError, setEnviarError] = useState<string | null>(null);

  const qrValido = Boolean(codigo && token);

  useEffect(() => {
    if (!qrValido) {
      setCargaError('QR inválido. Pedile al encargado el código actualizado.');
      setLoadingEmpleados(false);
      return;
    }

    let cancelado = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/fichaje/empleados?s=${encodeURIComponent(codigo)}&t=${encodeURIComponent(token)}`,
          { cache: 'no-store' },
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'No se pudieron cargar los empleados.');
        if (cancelado) return;
        setSucursalNombre(json.sucursal?.nombre || '');
        setEmpleados(json.empleados || []);
      } catch (err: any) {
        if (!cancelado) setCargaError(err?.message || 'Error cargando datos.');
      } finally {
        if (!cancelado) setLoadingEmpleados(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [codigo, token, qrValido]);

  const pedirUbicacion = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCoordsError('Este dispositivo no soporta geolocalización.');
      return;
    }
    setCoordsError(null);
    setCoordsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setCoordsLoading(false);
      },
      (err) => {
        setCoordsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setCoordsError('Activá la ubicación del navegador para poder fichar.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setCoordsError('No se pudo obtener tu ubicación. Salí al aire libre e intentá de nuevo.');
        } else if (err.code === err.TIMEOUT) {
          setCoordsError('Se agotó el tiempo esperando la ubicación. Probá de nuevo.');
        } else {
          setCoordsError('Error obteniendo ubicación.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    if (qrValido) pedirUbicacion();
  }, [qrValido, pedirUbicacion]);

  const empleadoSeleccionado = useMemo(
    () => empleados.find((e) => e.id === empleadoId) || null,
    [empleados, empleadoId],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!empleadoId || !password || !coords) return;
    setEnviando(true);
    setEnviarError(null);
    try {
      const res = await fetch('/api/fichaje', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sucursal_codigo: codigo,
          token,
          empleado_id: empleadoId,
          password,
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo registrar el fichaje.');
      setResultado(json as Resultado);
      setPassword('');
    } catch (err: any) {
      setEnviarError(err?.message || 'Error registrando fichaje.');
    } finally {
      setEnviando(false);
    }
  };

  const reiniciar = () => {
    setResultado(null);
    setEmpleadoId('');
    setPassword('');
    setEnviarError(null);
    pedirUbicacion();
  };

  // Render -----------------------------------------------------------------

  return (
    <div className="fixed inset-0 flex min-h-screen w-full items-start justify-center overflow-y-auto bg-slate-950 px-4 py-6 text-slate-100">
      <div className="w-full max-w-md space-y-5">
        <header className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#c77a1f]/15 text-[#c77a1f]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Fichaje Las Delicias</h1>
          <p className="mt-1 text-sm text-slate-400">
            {sucursalNombre ? `Sucursal ${sucursalNombre}` : 'Escaneá para registrar tu asistencia'}
          </p>
        </header>

        {!qrValido && (
          <ErrorCard title="QR inválido" mensaje={cargaError || 'Faltan parámetros.'} />
        )}

        {qrValido && cargaError && <ErrorCard title="No se pudo cargar" mensaje={cargaError} />}

        {qrValido && !cargaError && !resultado && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl backdrop-blur"
          >
            <GeoEstado
              coords={coords}
              error={coordsError}
              loading={coordsLoading}
              onReintentar={pedirUbicacion}
            />

            <div className="space-y-1">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <User className="h-3.5 w-3.5" />
                Empleado
              </label>
              <select
                value={empleadoId}
                onChange={(e) => setEmpleadoId(e.target.value)}
                disabled={loadingEmpleados}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f] disabled:opacity-60"
              >
                <option value="">
                  {loadingEmpleados ? 'Cargando…' : 'Seleccioná tu nombre'}
                </option>
                {empleados.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Contraseña
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Tu contraseña personal"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f]"
              />
            </div>

            {enviarError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/40 p-3 text-sm text-red-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{enviarError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={enviando || !empleadoId || !password || !coords}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#c77a1f] py-3 text-sm font-bold uppercase tracking-wider text-white transition hover:bg-[#b06a16] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Registrando…
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Fichar
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500">
              Si es tu primer escaneo del día se marca <strong>entrada</strong>. El segundo
              escaneo registra la <strong>salida</strong>.
            </p>
          </form>
        )}

        {resultado && <ResultadoCard resultado={resultado} onNuevo={reiniciar} />}
      </div>
    </div>
  );
}

// ---------- componentes auxiliares ----------

function GeoEstado({
  coords,
  error,
  loading,
  onReintentar,
}: {
  coords: Coords | null;
  error: string | null;
  loading: boolean;
  onReintentar: () => void;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Obteniendo ubicación…
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-2 rounded-lg border border-yellow-900/60 bg-yellow-950/30 px-3 py-2 text-xs text-yellow-200">
        <p>{error}</p>
        <button
          type="button"
          onClick={onReintentar}
          className="rounded bg-yellow-900/50 px-2 py-1 font-semibold hover:bg-yellow-900"
        >
          Reintentar
        </button>
      </div>
    );
  }
  if (coords) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
        <MapPin className="h-3.5 w-3.5" />
        Ubicación detectada (precisión ≈ {Math.round(coords.accuracy)}m)
      </div>
    );
  }
  return null;
}

function ErrorCard({ title, mensaje }: { title: string; mensaje: string }) {
  return (
    <div className="rounded-2xl border border-red-900/60 bg-red-950/40 p-5 text-center">
      <ShieldAlert className="mx-auto mb-2 h-7 w-7 text-red-400" />
      <h2 className="text-sm font-bold text-red-200">{title}</h2>
      <p className="mt-1 text-xs text-red-300">{mensaje}</p>
    </div>
  );
}

function ResultadoCard({
  resultado,
  onNuevo,
}: {
  resultado: Resultado;
  onNuevo: () => void;
}) {
  const esSalida = resultado.tipo === 'salida';
  const estadoColor =
    resultado.estado === 'puntual'
      ? 'text-emerald-300 bg-emerald-950/50 border-emerald-900/60'
      : resultado.estado === 'tarde'
      ? 'text-yellow-300 bg-yellow-950/50 border-yellow-900/60'
      : 'text-red-300 bg-red-950/50 border-red-900/60';

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-900/50 bg-emerald-950/20 p-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600/20 text-emerald-300">
        {esSalida ? <LogOut className="h-7 w-7" /> : <CheckCircle2 className="h-7 w-7" />}
      </div>
      <div>
        <h2 className="text-lg font-bold text-emerald-100">
          {esSalida ? 'Salida registrada' : 'Entrada registrada'}
        </h2>
        <p className="mt-0.5 text-sm text-emerald-200/80">{resultado.empleado}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <InfoItem label="Turno" value={resultado.turnoEtiqueta} />
        <InfoItem label="Hora" value={resultado.hora} />
        <InfoItem label="Sucursal" value={resultado.sucursal} />
        <InfoItem label="Distancia" value={`${resultado.distanciaMetros}m`} />
      </div>
      {!esSalida && (
        <div className={`rounded-lg border px-3 py-2 text-xs font-semibold ${estadoColor}`}>
          {resultado.estadoEtiqueta}
        </div>
      )}
      <button
        type="button"
        onClick={onNuevo}
        className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
      >
        Otro fichaje
      </button>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-left">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-slate-200">{value}</p>
    </div>
  );
}
