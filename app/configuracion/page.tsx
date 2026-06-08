'use client';

import Link from 'next/link';
import { Building2, DollarSign, Settings, UserCog, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const SECCIONES_BASE = [
  {
    href: '/precios',
    label: 'Precios',
    description: 'Administrar precios y promociones.',
    icon: DollarSign,
  },
  {
    href: '/clientes',
    label: 'Clientes',
    description: 'Gestionar base de clientes y telefonos.',
    icon: Users,
  },
  {
    href: '/usuarios',
    label: 'Usuarios',
    description: 'Gestionar usuarios y permisos.',
    icon: UserCog,
  },
  {
    href: '/contabilidad',
    label: 'Contabilidad',
    description: 'Registrar gastos diarios y resumir por mes.',
    icon: DollarSign,
  },
];

export default function ConfiguracionPage() {
  const { isAdmin, isDeveloper } = useAuth();

  const secciones = isDeveloper
    ? [
        ...SECCIONES_BASE,
        {
          href: '/sucursales',
          label: 'Sucursales',
          description: 'Gestionar sucursales y estados.',
          icon: Building2,
        },
      ]
    : SECCIONES_BASE;

  if (!isAdmin) {
    return (
      <div className="app-module max-w-3xl mx-auto py-12">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white mb-2">Acceso restringido</h1>
          <p className="text-zinc-600 dark:text-zinc-400">Solo administradores pueden acceder a Configuración.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module max-w-screen-2xl mx-auto space-y-6">
      <header className="module-hero space-y-1">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-primary dark:text-dark-accent" />
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">Configuración</h1>
        </div>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Selecciona una subseccion para administrar.</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {secciones.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-lg border border-zinc-200 bg-white p-4 transition-all hover:border-primary hover:bg-primary hover:shadow-md hover:-translate-y-0.5 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-primary dark:hover:bg-primary"
            >
              <div className="flex items-center gap-2">
                <Icon className="h-5 w-5 text-primary group-hover:text-white" />
                <h2 className="text-base font-semibold text-zinc-900 group-hover:text-white dark:text-white">{item.label}</h2>
              </div>
              <p className="mt-2 text-sm text-zinc-600 group-hover:text-orange-100 dark:text-zinc-400 dark:group-hover:text-orange-100">{item.description}</p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
