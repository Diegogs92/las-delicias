'use client';

import Link from 'next/link';
import { Building2, DollarSign, UserCog, Users } from 'lucide-react';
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
    href: '/gastos',
    label: 'Gastos',
    description: 'Registrar y resumir gastos mensuales.',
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
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Acceso restringido</h1>
          <p className="text-slate-600 dark:text-slate-400">Solo administradores pueden acceder a Configuracion.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module max-w-screen-2xl mx-auto space-y-6">
      <header className="module-hero space-y-1">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Configuracion</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Selecciona una subseccion para administrar.</p>
      </header>

      <div className="inline-flex max-w-full rounded-xl border border-slate-200 bg-white/80 p-2 dark:border-slate-700 dark:bg-slate-900/70">
        <div className="module-subnav">
          {secciones.map((item) => (
            <Link key={item.href} href={item.href} className="module-tab">
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {secciones.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="card rounded-lg border border-slate-200 bg-white p-4 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <div className="flex items-center gap-2">
                <Icon className="h-5 w-5 text-primary" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{item.label}</h2>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{item.description}</p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
