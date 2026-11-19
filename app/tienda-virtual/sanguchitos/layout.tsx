import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';

// Sección en desarrollo: con el interruptor apagado la ruta no existe.
export default function SanguchitosLayout({ children }: { children: ReactNode }) {
  if (!SANGUCHITOS_HABILITADO) notFound();
  return <>{children}</>;
}
