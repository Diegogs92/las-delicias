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
      <div className="fixed inset-0 bg-gray-100 flex min-h-screen items-center justify-center z-[10000] p-4">
        <div className="bg-white p-8 rounded-lg shadow-md text-center w-full max-w-sm max-h-[85vh] overflow-y-auto">
          <h2 className="text-2xl font-bold mb-2 text-gray-800">Acceso Restringido</h2>
          <p className="mb-6 text-gray-600">Por favor, ingrese la contraseña para continuar.</p>
          <form onSubmit={handleSubmit}>
            <input
              type="password"
              name="password"
              className="border p-2 rounded w-full mb-4 text-center"
              placeholder="Contraseña"
              autoFocus
            />
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded w-full transition duration-300">
              Ingresar
            </button>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
