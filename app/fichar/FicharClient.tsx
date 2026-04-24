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

  // Cargar empleados de la sucursal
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

  // Pedir geolocalización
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

  // ── Pantalla: QR inválido ─────────────────────────────────────────────────
  if (!qrValido || cargaError) {
    return (
      <PantallaBase sucursal="">
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-500/10">
            <ShieldAlert className="h-10 w-10 text-red-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-red-300">QR inválido</h2>
            <p className="mt-2 text-sm text-slate-400">{cargaError || 'Faltan parámetros.'}</p>
          </div>
        </div>
      </PantallaBase>
    );
  }

  // ── Pantalla: Resultado ───────────────────────────────────────────────────
  if (paso === 'resultado' && resultado) {
    const esSalida = resultado.tipo === 'salida';
    const colorEstado =
      resultado.estado === 'puntual'
        ? { bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/30' }
        : resultado.estado === 'tarde'
        ? { bg: 'bg-yellow-500/15', text: 'text-yellow-300', border: 'border-yellow-500/30' }
        : { bg: 'bg-red-500/15', text: 'text-red-300', border: 'border-red-500/30' };

    return (
      <PantallaBase sucursal={resultado.sucursal}>
        <div className="flex flex-col items-center gap-6 py-4 text-center">
          {/* Icono grande animado */}
          <div className={`flex h-24 w-24 items-center justify-center rounded-full ${esSalida ? 'bg-blue-500/15' : 'bg-emerald-500/15'}`}>
            {esSalida
              ? <LogOut className="h-12 w-12 text-blue-400" />
              : <CheckCircle2 className="h-12 w-12 text-emerald-400" />
            }
          </div>

          {/* Tipo + Nombre */}
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-slate-500">
              {esSalida ? 'Salida registrada' : 'Entrada registrada'}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-white">
              {resultado.empleado}
            </h2>
          </div>

          {/* Hora grande */}
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-slate-400" />
            <span className="text-4xl font-mono font-bold text-white">{resultado.hora}</span>
          </div>

          {/* Info compacta */}
          <div className="w-full grid grid-cols-2 gap-2">
            <Chip label="Turno" value={resultado.turnoEtiqueta} />
            <Chip label="Sucursal" value={resultado.sucursal} />
          </div>

          {/* Badge estado (solo en entrada) */}
          {!esSalida && (
            <div className={`w-full rounded-xl border px-4 py-3 text-base font-bold ${colorEstado.bg} ${colorEstado.text} ${colorEstado.border}`}>
              {resultado.estadoEtiqueta}
            </div>
          )}

          <button
            type="button"
            onClick={reiniciar}
            className="w-full rounded-xl border border-slate-700 bg-slate-800/60 py-4 text-sm font-semibold text-slate-300 transition hover:bg-slate-700"
          >
            Siguiente empleado
          </button>
        </div>
      </PantallaBase>
    );
  }

  // ── Pantalla: Obteniendo ubicación ────────────────────────────────────────
  if (paso === 'ubicacion') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <div className="flex flex-col items-center gap-6 py-8 text-center">
          {coordsError ? (
            <>
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-yellow-500/10">
                <AlertTriangle className="h-10 w-10 text-yellow-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-yellow-300">Ubicación no disponible</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{coordsError}</p>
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
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#c77a1f]/10">
                <MapPin className="h-10 w-10 text-[#c77a1f] animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Verificando tu ubicación…</h2>
                <p className="mt-2 text-sm text-slate-400">
                  Asegurate de estar dentro de la sucursal y con el GPS activado.
                </p>
              </div>
              <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
            </>
          )}
        </div>
      </PantallaBase>
    );
  }

  // ── Pantalla: Elegir empleado ─────────────────────────────────────────────
  if (paso === 'empleado') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <div className="space-y-4">
          <div className="text-center">
            <h2 className="text-xl font-bold text-white">¿Quién sos?</h2>
            <p className="mt-1 text-sm text-slate-400">Seleccioná tu nombre de la lista</p>
          </div>

          {/* Buscador */}
          {empleados.length > 6 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar nombre…"
                className="w-full rounded-xl border border-slate-700 bg-slate-800 py-3 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-[#c77a1f] focus:outline-none"
              />
            </div>
          )}

          {/* Lista de empleados */}
          {loadingEmpleados ? (
            <div className="flex items-center justify-center py-8 text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Cargando…
            </div>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {empleadosFiltrados.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">Sin resultados.</p>
              ) : (
                empleadosFiltrados.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => elegirEmpleado(emp)}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-4 text-left transition hover:border-[#c77a1f]/60 hover:bg-slate-700/60 active:scale-[0.98]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/15 text-sm font-bold text-[#c77a1f]">
                      {emp.nombre.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-base font-semibold text-slate-100">{emp.nombre}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </PantallaBase>
    );
  }

  // ── Pantalla: Contraseña ──────────────────────────────────────────────────
  if (paso === 'password' || paso === 'enviando') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Volver */}
          <button
            type="button"
            onClick={() => { setPaso('empleado'); setEnviarError(null); }}
            className="flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200"
          >
            <ChevronLeft className="h-4 w-4" />
            Cambiar empleado
          </button>

          {/* Quién es */}
          <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/15 text-base font-bold text-[#c77a1f]">
              {empleadoSeleccionado?.nombre.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-xs text-slate-500">Fichando como</p>
              <p className="text-base font-bold text-white">{empleadoSeleccionado?.nombre}</p>
            </div>
          </div>

          {/* Campo contraseña */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-300">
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
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-4 text-lg text-slate-100 tracking-widest placeholder-slate-600 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f]"
            />
          </div>

          {/* Error */}
          {enviarError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-900/50 bg-red-950/40 p-4 text-sm text-red-200">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <span>{enviarError}</span>
            </div>
          )}

          {/* Botón */}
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

// ── Layout base ──────────────────────────────────────────────────────────────

function PantallaBase({ sucursal, children }: { sucursal: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex min-h-screen w-full flex-col items-center justify-start overflow-y-auto bg-slate-950 px-4 pt-10 pb-8 text-slate-100">
      <div className="w-full max-w-sm space-y-6">
        {/* Header */}
        <header className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#c77a1f]">
            Las Delicias · Fichaje
          </p>
          {sucursal && (
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">{sucursal}</h1>
          )}
        </header>

        {/* Contenido */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl backdrop-blur">
          {children}
        </div>
      </div>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-slate-200">{value}</p>
    </div>
  );
}
