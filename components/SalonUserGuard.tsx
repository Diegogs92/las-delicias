'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Redirige automáticamente a usuarios con acceso restringido si intentan navegar
 * a rutas no autorizadas para su rol.
 *
 * - tienda_virtual: solo /tienda-virtual-config
 * - estudio: solo /empleados, /contabilidad, /reportes
 * - empleado: todo salvo /asistencias, /contabilidad, /estadisticas,
 *             /tienda-virtual-config, /sandbox, /usuarios, /configuracion
 */
export default function SalonUserGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isTiendaVirtual, isEstudio, isEmpleado, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (isTiendaVirtual) {
      const allowed = pathname === '/tienda-virtual-config' || pathname.startsWith('/tienda-virtual-config/');
      if (!allowed) router.replace('/tienda-virtual-config');
      return;
    }

    if (isEstudio) {
      const ESTUDIO_ALLOWED = ['/empleados', '/contabilidad', '/reportes'];
      const allowed = ESTUDIO_ALLOWED.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      );
      if (!allowed) router.replace('/empleados');
      return;
    }

    if (isEmpleado) {
      const EMPLEADO_BLOCKED = [
        '/asistencias',
        '/contabilidad',
        '/estadisticas',
        '/tienda-virtual-config',
        '/sandbox',
        '/usuarios',
        '/configuracion',
      ];
      const blocked = EMPLEADO_BLOCKED.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      );
      if (blocked) router.replace('/admin');
      return;
    }
  }, [isTiendaVirtual, isEstudio, isEmpleado, isLoading, pathname, router]);

  return <>{children}</>;
}
