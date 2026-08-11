'use client';

import { Loader2 } from 'lucide-react';

export default function LoadingOverlay() {
  return (
    <div
      className="fixed inset-0 z-200000 flex items-center justify-center bg-foreground/20 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2.5 rounded-md border border-card-border bg-card px-4 py-2.5 shadow-popover">
        <Loader2 className="size-4 animate-spin text-brand" />
        <span className="text-sm font-medium text-foreground">Cargando</span>
      </div>
    </div>
  );
}
