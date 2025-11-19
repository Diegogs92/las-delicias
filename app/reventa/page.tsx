'use client';

import { useAuth } from '@/contexts/AuthContext';

export default function ReventaPage() {
  const { isAdmin } = useAuth();

  if (!isAdmin) {
    return (
      <div className="card max-w-3xl mx-auto text-center space-y-4">
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Acceso restringido</h1>
        <p className="text-primary-dark/70 dark:text-dark-text-secondary">
          Solo los administradores pueden ver esta sección.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 rounded-[32px] border border-dashed border-primary/30 bg-white/70 p-6 text-primary-dark shadow-lg backdrop-blur dark:border-primary/50 dark:bg-dark-card/60 dark:text-white lg:p-10">
      <header className="space-y-3">
        <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/50">Administrador</p>
        <h1 className="text-3xl font-semibold">Reventa</h1>
        <p className="text-base text-primary-dark/70 dark:text-dark-text-secondary">
          Sección pendiente de contenido. Aquí podrá administrar acciones de reventa cuando esté disponible.
        </p>
      </header>

      <div className="rounded-3xl border border-primary/20 bg-primary/5 p-8 text-center text-sm font-semibold text-primary-dark/80 dark:border-primary/30 dark:bg-primary/10 dark:text-white/80">
        Actualmente no hay elementos para mostrar. Vuelva más tarde o contacte con el equipo técnico para avanzar con esta sección.
      </div>
    </div>
  );
}
