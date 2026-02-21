'use client';

import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

export default function GlobalBackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if ((vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) || pathname === '/') return null;

  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      aria-label="Volver atrás"
    >
      <ArrowLeft className="h-4 w-4" />
      <span className="hidden sm:inline">Volver</span>
    </button>
  );
}
