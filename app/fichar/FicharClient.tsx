'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Search,
  ShieldAlert,
} from 'lucide-react';

type Empleado = { id: string; nombre: string; usuario: string };
type Coords = { lat: number; lng: number; accuracy: number };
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

type Paso = 'ubicacion' | 'empleado' | 'password' | 'enviando' | 'resultado' | 'error';

export default function FicharClient() {
  const searchParams = useSearchParams();
  const codigo = (searchParams.get('s') || '').toUpperCase();
  const token = searchParams.get('t') || '';

  const [sucursalNombre, setSucursalNombre] = useState('');
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);
  const [cargaError, setCargaError] = useState<string | null>(null);

  const [paso, setPaso] = useState<Paso>('ubicacion');
  const [empleadoSeleccionado, setEmpleadoSeleccionado] = useState<Empleado | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [password, setPassword] = useState('');
  const [coords, setCoords] = useState<Coords | null>(null);
  const [coordsError, setCoordsError] = useState<string | null>(null);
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
      } catch (err: unknown) {
        if (!cancelado)
          setCargaError(err instanceof Error ? err.message : 'Error cargando datos.');
      } finally {
        if (!cancelado) setLoadingEmpleados(false);
      }
    })();
    return () => { cancelado = true; };
  }, [codigo, token, qrValido]);

  const pedirUbicacion = useCallback(() => {
    if (!navigator?.geolocation) {
      setCoordsError('Este dispositivo no soporta geolocalización.');
      return;
    }
    setCoordsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setPaso('empleado');
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Necesitás permitir el acceso a tu ubicación para poder fichar. Activala en la configuración del navegador.'
            : err.code === err.POSITION_UNAVAILABLE
            ? 'No se pudo obtener tu ubicación. Salí al aire libre e intentá de nuevo.'
            : 'Se agotó el tiempo esperando la ubicación. Intentá de nuevo.';
        setCoordsError(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    if (qrValido) pedirUbicacion();
  }, [qrValido, pedirUbicacion]);

  const elegirEmpleado = (emp: Empleado) => {
    setEmpleadoSeleccionado(emp);
    setPassword('');
    setEnviarError(null);
    setBusqueda('');
    setPaso('password');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!empleadoSeleccionado || !password || !coords) return;
    setPaso('enviando');
    setEnviarError(null);
    try {
      const res = await fetch('/api/fichaje', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sucursal_codigo: codigo,
          token,
          empleado_id: empleadoSeleccionado.id,
          password,
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo registrar.');
      setResultado(json as Resultado);
      setPaso('resultado');
    } catch (err: unknown) {
      setEnviarError(err instanceof Error ? err.message : 'Error registrando fichaje.');
      setPaso('password');
    }
  };

  const reiniciar = () => {
    setResultado(null);
    setEmpleadoSeleccionado(null);
    setPassword('');
    setEnviarError(null);
    setBusqueda('');
    setCoords(null);
    setPaso('ubicacion');
    pedirUbicacion();
  };

  const empleadosFiltrados = empleados.filter((e) =>
    e.nombre.toLowerCase().includes(busqueda.toLowerCase()),
  );

  // ── QR inválido ───────────────────────────────────────────────────────────
  if (!qrValido || cargaError) {
    return (
      <PantallaBase sucursal="">
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100">
            <ShieldAlert className="h-10 w-10 text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-red-600">QR inválido</h2>
            <p className="mt-2 text-sm text-slate-500">{cargaError || 'Faltan parámetros.'}</p>
          </div>
        </div>
      </PantallaBase>
    );
  }

  // ── Resultado ─────────────────────────────────────────────────────────────
  if (paso === 'resultado' && resultado) {
    const esSalida = resultado.tipo === 'salida';
    const colorEstado =
      resultado.estado === 'puntual'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : resultado.estado === 'tarde'
        ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
        : 'bg-red-50 text-red-700 border-red-200';

    return (
      <PantallaBase sucursal={resultado.sucursal}>
        <div className="flex flex-col items-center gap-6 py-4 text-center">
          <div className={`flex h-24 w-24 items-center justify-center rounded-full ${esSalida ? 'bg-blue-100' : 'bg-emerald-100'}`}>
            {esSalida
              ? <LogOut className="h-12 w-12 text-blue-500" />
              : <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            }
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-slate-400">
              {esSalida ? 'Salida registrada' : 'Entrada registrada'}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
              {resultado.empleado}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-slate-400" />
            <span className="text-4xl font-mono font-bold text-slate-900">{resultado.hora}</span>
          </div>

          <div className="w-full grid grid-cols-2 gap-2">
            <Chip label="Turno" value={resultado.turnoEtiqueta} />
            <Chip label="Sucursal" value={resultado.sucursal} />
          </div>

          {!esSalida && (
            <div className={`w-full rounded-xl border px-4 py-3 text-base font-bold ${colorEstado}`}>
              {resultado.estadoEtiqueta}
            </div>
          )}

          <button
            type="button"
            onClick={reiniciar}
            className="w-full rounded-xl border border-slate-200 bg-white py-4 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
          >
            Siguiente empleado
          </button>
        </div>
      </PantallaBase>
    );
  }

  // ── Obteniendo ubicación ──────────────────────────────────────────────────
  if (paso === 'ubicacion') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <div className="flex flex-col items-center gap-6 py-8 text-center">
          {coordsError ? (
            <>
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-yellow-100">
                <AlertTriangle className="h-10 w-10 text-yellow-500" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Ubicación no disponible</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{coordsError}</p>
              </div>
              <button
                type="button"
                onClick={pedirUbicacion}
                className="w-full rounded-xl bg-[#c77a1f] py-4 text-base font-bold text-white transition hover:bg-[#b06a16]"
              >
                Reintentar
              </button>
            </>
          ) : (
            <>
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-50">
                <MapPin className="h-10 w-10 text-[#c77a1f] animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Verificando tu ubicación…</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Asegurate de estar dentro de la sucursal y con el GPS activado.
                </p>
              </div>
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </>
          )}
        </div>
      </PantallaBase>
    );
  }

  // ── Elegir empleado ───────────────────────────────────────────────────────
  if (paso === 'empleado') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <div className="space-y-4">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-900">¿Quién sos?</h2>
            <p className="mt-1 text-sm text-slate-500">Seleccioná tu nombre de la lista</p>
          </div>

          {empleados.length > 6 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar nombre…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f]"
              />
            </div>
          )}

          {loadingEmpleados ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Cargando…
            </div>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {empleadosFiltrados.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">Sin resultados.</p>
              ) : (
                empleadosFiltrados.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => elegirEmpleado(emp)}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 text-left shadow-sm transition hover:border-[#c77a1f]/50 hover:bg-amber-50 active:scale-[0.98]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/10 text-sm font-bold text-[#c77a1f]">
                      {emp.nombre.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-base font-semibold text-slate-800">{emp.nombre}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </PantallaBase>
    );
  }

  // ── Contraseña ────────────────────────────────────────────────────────────
  if (paso === 'password' || paso === 'enviando') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <form onSubmit={handleSubmit} className="space-y-6">
          <button
            type="button"
            onClick={() => { setPaso('empleado'); setEnviarError(null); }}
            className="flex items-center gap-1 text-sm text-slate-400 hover:text-slate-700"
          >
            <ChevronLeft className="h-4 w-4" />
            Cambiar empleado
          </button>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/10 text-base font-bold text-[#c77a1f]">
              {empleadoSeleccionado?.nombre.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-xs text-slate-400">Fichando como</p>
              <p className="text-base font-bold text-slate-900">{empleadoSeleccionado?.nombre}</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Ingresá tu contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
              autoComplete="current-password"
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-4 text-lg text-slate-900 tracking-widest placeholder-slate-300 shadow-sm focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f]"
            />
          </div>

          {enviarError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <span>{enviarError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={paso === 'enviando' || !password}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c77a1f] py-4 text-base font-bold text-white transition hover:bg-[#b06a16] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {paso === 'enviando' ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Registrando…
              </>
            ) : (
              <>
                <LogIn className="h-5 w-5" />
                Confirmar fichaje
              </>
            )}
          </button>
        </form>
      </PantallaBase>
    );
  }

  return null;
}

// ── Layout base (tema claro) ─────────────────────────────────────────────────

function PantallaBase({ sucursal, children }: { sucursal: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex min-h-screen w-full flex-col items-center justify-start overflow-y-auto bg-slate-100 px-4 pt-10 pb-8 text-slate-900">
      <div className="w-full max-w-sm space-y-6">
        <header className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#c77a1f]">
            Las Delicias · Fichaje
          </p>
          {sucursal && (
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{sucursal}</h1>
          )}
        </header>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg">
          {children}
        </div>
      </div>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-slate-700">{value}</p>
    </div>
  );
}
