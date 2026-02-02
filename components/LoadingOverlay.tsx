'use client';

export default function LoadingOverlay() {
  return (
    <div className="fixed inset-0 z-[200000] flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="flex items-center gap-3 rounded-full border border-white/20 bg-white/90 px-4 py-2 shadow-lg dark:bg-dark-card/90">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/40 border-t-primary" />
        <span className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-700 dark:text-dark-text-secondary">
          Cargando
        </span>
      </div>
    </div>
  );
}
