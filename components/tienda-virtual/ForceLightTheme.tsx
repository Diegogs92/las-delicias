'use client';

import { useEffect } from 'react';

// La tienda virtual la ven los clientes: siempre tema claro,
// sin importar la preferencia de tema guardada por el operador.
export default function ForceLightTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains('dark');
    root.classList.remove('dark');
    return () => {
      if (wasDark) root.classList.add('dark');
    };
  }, []);

  return null;
}
