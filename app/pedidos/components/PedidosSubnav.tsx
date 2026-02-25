'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

interface PedidosSubnavProps {
  className?: string;
}

const PEDIDOS_SUBSECCIONES = [
  { href: '/pedidos', label: 'Lista de pedidos' },
  { href: '/cocina', label: 'Cocina' },
  { href: '/pedidos-en-espera', label: 'Pedidos en espera' },
  { href: '/produccion', label: 'Produccion' },
];

export default function PedidosSubnav({ className = '' }: PedidosSubnavProps) {
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const items = isAdmin
    ? [...PEDIDOS_SUBSECCIONES, { href: '/estadisticas', label: 'Estadisticas' }]
    : PEDIDOS_SUBSECCIONES;
  const columnsClass = items.length > 4 ? 'sm:grid-cols-5' : 'sm:grid-cols-4';

  return (
    <nav className={`mx-auto w-full max-w-6xl rounded-xl border border-slate-200 bg-white/80 p-1.5 dark:border-slate-700 dark:bg-slate-900/70 ${className}`.trim()}>
      <div className={`grid grid-cols-2 gap-1.5 ${columnsClass}`}>
        {items.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`module-tab block rounded-lg px-3 py-2 text-center ${isActive ? 'module-tab-active' : ''}`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
