'use client';

interface AlertaDesincronizacionProps {
  soloReventa?: boolean;
  soloSalon?: boolean;
  className?: string;
}

export function AlertaDesincronizacion({ soloReventa, soloSalon, className }: AlertaDesincronizacionProps) {
  if (!soloReventa && !soloSalon) return null;

  if (soloReventa) {
    return (
      <span
        className={`inline-block rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ${className ?? ''}`}
        title="Este producto solo está en Reventa, falta en Salón"
      >
        Solo Reventa
      </span>
    );
  }

  return (
    <span
      className={`inline-block rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 ${className ?? ''}`}
      title="Este producto solo está en Salón, falta en Reventa"
    >
      Solo Salón
    </span>
  );
}
