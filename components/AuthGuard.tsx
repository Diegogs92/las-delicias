'use client';

import { useAuth } from '@/contexts/AuthContext';
import { usePathname } from 'next/navigation';
import LoginForm from './LoginForm';
import LoadingOverlay from './LoadingOverlay';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const pathname = usePathname();
  const isPublicStoreRoute =
    pathname === '/tienda-virtual' ||
    pathname?.startsWith('/tienda-virtual/') ||
    pathname === '/tienda' ||
    pathname === '/fichar';

  if (isLoading) {
    return <LoadingOverlay />;
  }

  if (!isAuthenticated && !isPublicStoreRoute) {
    return <LoginForm />;
  }

  return (
    <>
      {children}
    </>
  );
}
