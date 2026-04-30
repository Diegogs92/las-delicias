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
  const { isTiendaVirtual, isStock, isEstudio, isEmpleado, isLoading, sucursal } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (isTiendaVirtual) {
      const allowed = pathname === '/tienda-virtual-config' || pathname.startsWith('/tienda-virtual-config/');
      if (!allowed) router.replace('/tienda-virtual-config');
      return;
    }

    if (isStock) {
      const allowed = pathname === '/stock' || pathname.startsWith('/stock/');
      if (!allowed) router.replace('/stock');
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
      // Empleados YB solo acceden a Fanzolato y Sanguchitos
      if (sucursal === 'YB') {
        const YB_ALLOWED = ['/fanzolato', '/pedidos'];
        const allowed = YB_ALLOWED.some(
          (route) => pathname === route || pathname.startsWith(`${route}/`)
        );
        if (!allowed) router.replace('/fanzolato');
        return;
      }

      const EMPLEADO_BLOCKED = [
        '/asistencias',
        '/contabilidad',
        '/estadisticas',
        '/tienda-virtual-config',
        '/sandbox',
        '/usuarios',
        '/configuracion',
        '/empleados',
      ];
      const blocked = EMPLEADO_BLOCKED.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      );
      if (blocked) { router.replace('/admin'); return; }

      // Empleados de sucursal CC no acceden a Fanzolato
      if (sucursal === 'CC' && (pathname === '/fanzolato' || pathname.startsWith('/fanzolato/'))) {
        router.replace('/admin');
      }
      return;
    }
  }, [isTiendaVirtual, isEstudio, isEmpleado, isLoading, pathname, router, sucursal]);

  return <>{children}</>;
}
