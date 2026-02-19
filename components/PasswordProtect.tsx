'use client';

import { useState, useEffect, type FormEvent } from 'react';

const PASSWORD_KEY = 'las-delicias-auth';
const CORRECT_PASSWORD = 'las-delicias-app';
import ModalPortal from '@/components/ModalPortal';

export default function PasswordProtect({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    try {
      const storedAuth = sessionStorage.getItem(PASSWORD_KEY);
      if (storedAuth === 'true') {
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Failed to access sessionStorage:', error);
    }
  }, []);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const password = formData.get('password') as string;

    if (password === CORRECT_PASSWORD) {
      try {
        sessionStorage.setItem(PASSWORD_KEY, 'true');
        setIsAuthenticated(true);
      } catch (error) {
        console.error('Failed to set sessionStorage:', error);
        alert('Hubo un error al guardar la sesión. Por favor, intenta de nuevo.');
      }
    } else {
      alert('Contraseña incorrecta.');
    }
  };

  if (!isClient || isAuthenticated) {
    return <>{children}</>;
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 flex min-h-screen items-center justify-center bg-slate-100 p-4 z-[10000] dark:bg-dark-bg">
        <div className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-2 text-2xl font-bold text-slate-800 dark:text-white">Acceso Restringido</h2>
          <p className="mb-6 text-slate-500 dark:text-slate-400">Por favor, ingrese la contraseña para continuar.</p>
          <form onSubmit={handleSubmit}>
            <input
              type="password"
              name="password"
              className="input-field mb-4 text-center"
              placeholder="Contraseña"
              autoFocus
            />
            <button type="submit" className="btn-primary w-full">
              Ingresar
            </button>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
