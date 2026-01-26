'use client';

import { useMemo } from 'react';
import { Clock } from 'lucide-react';

interface IndicadorCambioProps {
  updatedAt?: string | null;
  diasRecientes?: number;
  className?: string;
}

export function IndicadorCambio({ updatedAt, diasRecientes = 7, className }: IndicadorCambioProps) {
  const info = useMemo(() => {
    if (!updatedAt) return null;

    const fecha = new Date(updatedAt);
    if (Number.isNaN(fecha.getTime())) return null;

    const ahora = new Date();
    const diferencia = ahora.getTime() - fecha.getTime();
    const dias = Math.floor(diferencia / (1000 * 60 * 60 * 24));
    const horas = Math.floor(diferencia / (1000 * 60 * 60));

    if (dias > diasRecientes) return null;

    let texto: string;
    let color: 'green' | 'yellow' | 'gray';

    if (horas < 1) {
      texto = 'Hace menos de 1h';
      color = 'green';
    } else if (horas < 24) {
      texto = `Hace ${horas}h`;
      color = 'green';
    } else if (dias === 1) {
      texto = 'Ayer';
      color = 'green';
    } else if (dias <= 3) {
      texto = `Hace ${dias} días`;
      color = 'green';
    } else {
      texto = `Hace ${dias} días`;
      color = 'yellow';
    }

    return { texto, color };
  }, [updatedAt, diasRecientes]);

  if (!info) return null;

  const colorClasses = {
    green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    yellow: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${colorClasses[info.color]} ${className ?? ''}`}
      title={updatedAt ? new Date(updatedAt).toLocaleString('es-AR') : undefined}
    >
      <Clock className="h-3 w-3" />
      {info.texto}
    </span>
  );
}
