'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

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
  const items = PEDIDOS_SUBSECCIONES;

  return (
    <nav className={`module-subnav ${className}`.trim()}>
      {items.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`module-tab ${isActive ? 'module-tab-active' : ''}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
