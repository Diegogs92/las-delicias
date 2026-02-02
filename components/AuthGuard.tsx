'use client';

import { useAuth } from '@/contexts/AuthContext';
import LoginForm from './LoginForm';
import LoadingOverlay from './LoadingOverlay';
import ListaEsperaGlobal from './ListaEsperaGlobal';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingOverlay />;
  }

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  return (
    <>
      {children}
      <ListaEsperaGlobal />
    </>
  );
}
