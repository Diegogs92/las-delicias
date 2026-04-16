'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Guard component that restricts salon users to only accessing /tienda-virtual-config
 * Automatically redirects them if they try to access other routes
 */
export default function SalonUserGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isSalonUser, isLoading } = useAuth();

  // Routes that salon users are NOT allowed to access
  const RESTRICTED_ROUTES = [
    '/admin',
    '/pedidos',
    '/reventa',
    '/stock',
    '/empleados',
    '/fanzolato',
    '/contabilidad',
    '/reportes',
    '/configuracion',
    '/estadisticas',
    '/precios',
    '/gastos',
    '/consultas',
    '/calendario',
    '/usuarios',
  ];

  useEffect(() => {
    if (isLoading) return; // Wait for auth to load

    if (!isSalonUser) return; // Only check for salon users

    // Check if current path is restricted for salon users
    const isRestricted = RESTRICTED_ROUTES.some(
      route => pathname === route || pathname.startsWith(`${route}/`)
    );

    if (isRestricted) {
      // Redirect to tienda-virtual-config
      router.replace('/tienda-virtual-config');
    }
  }, [isSalonUser, isLoading, pathname, router]);

  return <>{children}</>;
}
