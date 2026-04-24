import { Suspense } from 'react';
import FicharClient from './FicharClient';

export const dynamic = 'force-dynamic';

export default function FicharPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
          <p className="text-sm">Cargando…</p>
        </div>
      }
    >
      <FicharClient />
    </Suspense>
  );
}
