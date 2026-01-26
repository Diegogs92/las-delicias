'use client';

interface MargenIndicadorProps {
  porcentaje: number | null;
  className?: string;
}

export function MargenIndicador({ porcentaje, className }: MargenIndicadorProps) {
  if (porcentaje === null || porcentaje === undefined) {
    return <span className={`text-xs text-primary-dark/40 dark:text-dark-text-secondary ${className ?? ''}`}>-</span>;
  }

  const clampedPorcentaje = Math.min(Math.max(porcentaje, -50), 100);
  const normalizado = ((clampedPorcentaje + 50) / 150) * 100;

  let colorBarra: string;
  let colorTexto: string;

  if (porcentaje < 0) {
    colorBarra = 'bg-red-500 dark:bg-red-400';
    colorTexto = 'text-red-600 dark:text-red-400';
  } else if (porcentaje < 10) {
    colorBarra = 'bg-yellow-500 dark:bg-yellow-400';
    colorTexto = 'text-yellow-600 dark:text-yellow-400';
  } else if (porcentaje < 20) {
    colorBarra = 'bg-lime-500 dark:bg-lime-400';
    colorTexto = 'text-lime-600 dark:text-lime-400';
  } else {
    colorBarra = 'bg-green-500 dark:bg-green-400';
    colorTexto = 'text-green-600 dark:text-green-400';
  }

  return (
    <div className={`flex items-center gap-2 ${className ?? ''}`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-primary/10 dark:bg-dark-border">
        <div
          className={`h-full rounded-full transition-all ${colorBarra}`}
          style={{ width: `${normalizado}%` }}
        />
      </div>
      <span className={`text-xs font-medium tabular-nums ${colorTexto}`}>
        {porcentaje > 0 ? '+' : ''}
        {porcentaje}%
      </span>
    </div>
  );
}
