'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Building2, DollarSign, MapPin, Settings, UserCog, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Sucursal } from '@/types/database';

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

  // Restricción de geolocalización por sucursal (solo developer).
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isDeveloper) return;
    supabase
      .from('sucursales')
      .select('id, codigo, nombre, activo, geo_habilitado, qr_token, radio_metros, latitud, longitud, created_at, updated_at')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => { if (data) setSucursales(data as unknown as Sucursal[]); });
  }, [isDeveloper]);

  const toggleGeo = async (s: Sucursal) => {
    setTogglingId(s.id);
    const res = await fetch('/api/fichaje/sucursales', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sucursal_id: s.id, geo_habilitado: !s.geo_habilitado }),
    });
    if (res.ok) setSucursales((prev) => prev.map((x) => x.id === s.id ? { ...x, geo_habilitado: !x.geo_habilitado } : x));
    setTogglingId(null);
  };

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

      {/* Restricción geolocalización — solo developer */}
      {isDeveloper && sucursales.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
              <MapPin className="h-4 w-4 text-primary dark:text-dark-accent" />
              Restricción geolocalización
            </h2>
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Cuando está desactivada, cualquier ubicación puede fichar (solo para pruebas).
            </p>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sucursales.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{s.nombre}</p>
                  <p className="text-xs text-zinc-400">Código {s.codigo} · Radio {s.radio_metros}m</p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === s.id}
                  onClick={() => toggleGeo(s)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                    s.geo_habilitado ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
                  }`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${s.geo_habilitado ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
