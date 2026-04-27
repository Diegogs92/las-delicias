'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Printer, QrCode, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

type SucursalQR = {
  id: string;
  codigo: string;
  nombre: string;
  direccion: string | null;
  latitud: number | null;
  longitud: number | null;
  radio_metros: number;
  url: string;
  qr_data_url: string;
};

export default function AsistenciasQRPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, isAdmin, isDeveloper } = useAuth();
  const autorizado = isAdmin || isDeveloper;

  const [sucursales, setSucursales] = useState<SucursalQR[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace('/');
      return;
    }
    if (!autorizado) {
      setError('No tenés permisos para ver esta página.');
      setCargando(false);
      return;
    }

    let cancelado = false;
    (async () => {
      try {
        const res = await fetch('/api/fichaje/qrs', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'No se pudieron obtener los QR.');
        if (!cancelado) setSucursales(json.sucursales || []);
      } catch (err: any) {
        if (!cancelado) setError(err?.message || 'Error cargando QRs.');
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [isAuthenticated, isLoading, autorizado, router]);

  if (isLoading || cargando) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Cargando QR…
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-red-300 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
        <ShieldAlert className="mb-2 h-5 w-5" />
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <QrCode className="h-6 w-6 text-[#c77a1f]" />
            QR de Fichaje
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Imprimí estos códigos y pegalos en la entrada de cada sucursal. Cada QR incluye un
            token secreto; si se ve comprometido, regenerá desde la base.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16]"
        >
          <Printer className="h-4 w-4" />
          Imprimir
        </button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-1 print:gap-8">
        {sucursales.map((s) => (
          <section
            key={s.id}
            className="flex break-inside-avoid flex-col items-center gap-3 rounded-2xl border-2 border-slate-300 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900 print:shadow-none print:rounded-xl print:border-slate-300"
          >
            <div className="text-xs font-semibold uppercase tracking-widest text-[#c77a1f]">
              Las Delicias · Fichaje
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {s.nombre}
            </h2>
            {s.direccion && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{s.direccion}</p>
            )}
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.qr_data_url} alt={`QR ${s.nombre}`} className="h-56 w-56 print:h-[320px] print:w-[320px]" />
            </div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Escaneá con la cámara para fichar
            </p>
            <p className="text-[10px] text-slate-400">
              Código {s.codigo} · Radio {s.radio_metros}m
            </p>
          </section>
        ))}
      </div>

      <style>{`
        @media print {
          @page { margin: 15mm; size: A4 portrait; }
          body { background: #fff !important; }
          aside,
          button[aria-label="Abrir menu"],
          .sidebar-offset > div:first-child,
          footer { display: none !important; }
          .sidebar-offset { padding-left: 0 !important; }
          /* Ocultar todos los floating/fixed elements (tienda virtual, etc.) */
          body > div[style*="position: fixed"],
          [class*="fixed"][class*="bottom"],
          [class*="fixed"][class*="right"] { display: none !important; }
        }
      `}</style>
    </div>
  );
}
