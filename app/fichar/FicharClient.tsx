'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Factory,
  HeartPulse,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  ShieldAlert,
  UserRound,
} from 'lucide-react';

type Coords = { lat: number; lng: number; accuracy: number };
type MotivoSalida = 'enfermedad' | 'particular' | 'fin_produccion';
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
  motivoSalidaTemprana?: MotivoSalida | null;
};

type Paso = 'ubicacion' | 'dni' | 'enviando' | 'motivo_salida' | 'resultado' | 'error';

export default function FicharClient() {
  const searchParams = useSearchParams();
  const codigo = (searchParams.get('s') || '').toUpperCase();
  const token = searchParams.get('t') || '';

  const [sucursalNombre, setSucursalNombre] = useState('');
  const [cargaError, setCargaError] = useState<string | null>(null);

  const [paso, setPaso] = useState<Paso>('ubicacion');
  const [dni, setDni] = useState('');
  const [coords, setCoords] = useState<Coords | null>(null);
  const [coordsError, setCoordsError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [enviarError, setEnviarError] = useState<string | null>(null);
  const [horaSalidaEsperada, setHoraSalidaEsperada] = useState<string | null>(null);

  const qrValido = Boolean(codigo && token);

  // Cargar nombre de sucursal validando el QR
  useEffect(() => {
    if (!qrValido) {
      setCargaError('QR inválido. Pedile al encargado el código actualizado.');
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
        if (!res.ok) throw new Error(json?.error || 'QR inválido.');
        if (!cancelado) setSucursalNombre(json.sucursal?.nombre || '');
      } catch (err: unknown) {
        if (!cancelado)
          setCargaError(err instanceof Error ? err.message : 'Error validando QR.');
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
        setPaso('dni');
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

  const enviarFichaje = useCallback(async (motivoSalida?: MotivoSalida) => {
    if (!dni || !coords) return;
    setPaso('enviando');
    setEnviarError(null);
    try {
      const res = await fetch('/api/fichaje', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sucursal_codigo: codigo,
          token,
          dni,
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
          ...(motivoSalida ? { motivo_salida_temprana: motivoSalida } : {}),
        }),
      });
      const json = await res.json();
      if (res.status === 422 && json?.requiere_motivo_salida) {
        setHoraSalidaEsperada(json.hora_salida_esperada || null);
        setPaso('motivo_salida');
        return;
      }
      if (!res.ok) throw new Error(json?.error || 'No se pudo registrar.');
      setResultado(json as Resultado);
      setPaso('resultado');
    } catch (err: unknown) {
      setEnviarError(err instanceof Error ? err.message : 'Error registrando fichaje.');
      setPaso('dni');
    }
  }, [dni, coords, codigo, token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await enviarFichaje();
  };

  const reiniciar = () => {
    setResultado(null);
    setDni('');
    setEnviarError(null);
    setCoords(null);
    setHoraSalidaEsperada(null);
    setPaso('ubicacion');
    pedirUbicacion();
  };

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
            <p className="mt-2 text-sm text-zinc-500">{cargaError || 'Faltan parámetros.'}</p>
          </div>
        </div>
      </PantallaBase>
    );
  }

  // ── Motivo salida temprana ────────────────────────────────────────────────
  if (paso === 'motivo_salida') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <div className="space-y-5">
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
              <AlertTriangle className="h-8 w-8 text-amber-600" />
            </div>
            <h2 className="mt-3 text-xl font-bold text-zinc-900">Salida anticipada</h2>
            <p className="mt-1 text-sm text-zinc-500">
              {horaSalidaEsperada
                ? <>Tu horario de salida es <strong>{horaSalidaEsperada}</strong>. Indicá el motivo:</>
                : <>Estás saliendo antes de tu horario habitual. Indicá el motivo:</>}
            </p>
          </div>

          <button
            type="button"
            onClick={() => enviarFichaje('enfermedad')}
            className="flex w-full items-center gap-3 rounded-xl border-2 border-rose-200 bg-rose-50 px-4 py-4 text-left transition hover:border-rose-300 hover:bg-rose-100"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-200">
              <HeartPulse className="h-6 w-6 text-rose-700" />
            </div>
            <div>
              <p className="text-base font-bold text-rose-800">Retiro por enfermedad</p>
              <p className="text-xs text-rose-600">Salida por motivos de salud</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => enviarFichaje('particular')}
            className="flex w-full items-center gap-3 rounded-xl border-2 border-sky-200 bg-sky-50 px-4 py-4 text-left transition hover:border-sky-300 hover:bg-sky-100"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-200">
              <UserRound className="h-6 w-6 text-sky-700" />
            </div>
            <div>
              <p className="text-base font-bold text-sky-800">Razones particulares</p>
              <p className="text-xs text-sky-600">Trámite, asunto personal, etc.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => enviarFichaje('fin_produccion')}
            className="flex w-full items-center gap-3 rounded-xl border-2 border-emerald-200 bg-emerald-50 px-4 py-4 text-left transition hover:border-emerald-300 hover:bg-emerald-100"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-200">
              <Factory className="h-6 w-6 text-emerald-700" />
            </div>
            <div>
              <p className="text-base font-bold text-emerald-800">Fin de producción</p>
              <p className="text-xs text-emerald-600">Se completó la producción del día.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setPaso('dni'); setHoraSalidaEsperada(null); }}
            className="w-full text-center text-sm font-semibold text-zinc-500 hover:text-zinc-700"
          >
            Cancelar
          </button>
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
            <p className="text-sm font-semibold text-zinc-400">
              {esSalida ? 'Salida registrada' : 'Entrada registrada'}
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-900">
              {resultado.empleado}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-zinc-400" />
            <span className="text-4xl font-mono font-bold text-zinc-900">{resultado.hora}</span>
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

          {esSalida && resultado.motivoSalidaTemprana && (
            <div className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center">
              <p className="text-[10px] font-semibold text-amber-600">
                Salida anticipada
              </p>
              <p className="mt-0.5 text-sm font-bold text-amber-800">
                {resultado.motivoSalidaTemprana === 'enfermedad'
                  ? 'Retiro por enfermedad'
                  : resultado.motivoSalidaTemprana === 'fin_produccion'
                  ? 'Fin de producción'
                  : 'Razones particulares'}
              </p>
            </div>
          )}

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
                <h2 className="text-lg font-bold text-zinc-800">Ubicación no disponible</h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-500">{coordsError}</p>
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
                <h2 className="text-lg font-bold text-zinc-800">Verificando tu ubicación…</h2>
                <p className="mt-2 text-sm text-zinc-500">
                  Asegurate de estar dentro de la sucursal y con el GPS activado.
                </p>
              </div>
              <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
            </>
          )}
        </div>
      </PantallaBase>
    );
  }

  // ── DNI ───────────────────────────────────────────────────────────────────
  if (paso === 'dni' || paso === 'enviando') {
    return (
      <PantallaBase sucursal={sucursalNombre}>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-bold text-zinc-900">Ingresá tu DNI</h2>
            <p className="mt-1 text-sm text-zinc-500">Sin puntos ni espacios</p>
          </div>

          <input
            type="tel"
            inputMode="numeric"
            value={dni}
            onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
            required
            autoFocus
            autoComplete="off"
            placeholder="12345678"
            className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-5 text-center text-3xl font-mono font-bold text-zinc-900 tracking-widest placeholder-zinc-300 shadow-sm focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f]"
          />

          {enviarError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <span>{enviarError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={paso === 'enviando' || !dni}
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
    <div className="fixed inset-0 flex min-h-screen w-full flex-col items-center justify-start overflow-y-auto bg-zinc-100 px-4 pt-10 pb-8 text-zinc-900">
      <div className="w-full max-w-sm space-y-6">
        <header className="text-center">
          <p className="text-xs font-bold text-[#c77a1f]">
            Las Delicias · Fichaje
          </p>
          {sucursal && (
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-zinc-900">{sucursal}</h1>
          )}
        </header>

        <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-lg">
          {children}
        </div>
      </div>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-center">
      <p className="text-[10px] font-semibold text-zinc-400">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-zinc-700">{value}</p>
    </div>
  );
}
