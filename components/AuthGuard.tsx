'use client';

import { useAuth } from '@/contexts/AuthContext';
import LoginForm from './LoginForm';
import ListaEsperaGlobal from './ListaEsperaGlobal';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();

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
