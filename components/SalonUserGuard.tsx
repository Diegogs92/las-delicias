'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { rutaPermitidaSanguchitos } from '@/lib/auth/rutasSanguchitos';

/**
 * Redirige automáticamente a usuarios con acceso restringido si intentan navegar
 * a rutas no autorizadas para su rol.
 *
 * - tienda_virtual: /tienda-virtual-config, /pedidos (Sanguchitos) y /tienda-virtual (tienda pública)
 * - sanguchitos: Sanguchitos y sus subsecciones (cocina, en espera, producción)
 * - estudio: solo /asistencias, /empleados, /contabilidad
 * - empleado: todo salvo /asistencias, /contabilidad,
 *             /tienda-virtual-config, /sandbox, /usuarios, /configuracion
 */
export default function SalonUserGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isTiendaVirtual, isStock, isSanguchitos, isEstudio, isEmpleado, isLoading, sucursal } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (isTiendaVirtual) {
      const TIENDA_ALLOWED = ['/tienda-virtual-config', '/pedidos', '/tienda-virtual'];
      const allowed = TIENDA_ALLOWED.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      );
      if (!allowed) router.replace('/tienda-virtual-config');
      return;
    }

    if (isStock) {
      const allowed = pathname === '/stock' || pathname.startsWith('/stock/');
      if (!allowed) router.replace('/stock');
      return;
    }

    if (isSanguchitos) {
      if (!rutaPermitidaSanguchitos(pathname)) router.replace('/pedidos');
      return;
    }

    if (isEstudio) {
      const ESTUDIO_ALLOWED = ['/asistencias', '/empleados', '/contabilidad'];
      const allowed = ESTUDIO_ALLOWED.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      );
      if (!allowed) router.replace('/contabilidad');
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
        '/despacho',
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
  }, [isTiendaVirtual, isStock, isSanguchitos, isEstudio, isEmpleado, isLoading, pathname, router, sucursal]);

  return <>{children}</>;
}
