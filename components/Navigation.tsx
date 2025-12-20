'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Home,
  Package,
  Users,
  Sun,
  Moon,
  Menu,
  X,
  PlusCircle,
  UserCheck,
  LogOut,
  Clock8,
  ChefHat,
  Repeat,
  BadgeDollarSign,
  Download,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { getSeasonalLogo } from '@/lib/seasonalAssets';

const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

export default function Navigation() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, isDeveloper, role, logout, userName } = useAuth();
  const roleLabel =
    role === 'admin' ? 'Administrador' : role === 'user' ? 'Empleado' : role === 'developer' ? 'Desarrollador' : null;
  const displayName = userName || roleLabel;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [counts, setCounts] = useState<{ espera: number | null; cocina: number | null }>({
    espera: null,
    cocina: null,
  });
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const hideChrome = vistaActual ? VISTAS_SIN_CHROME.has(vistaActual) : false;

  const isActive = (path: string) => pathname === path;
  const closeMenu = () => setIsMenuOpen(false);

  const fetchCounts = useCallback(async () => {
    try {
      const [esperaRes, cocinaRes] = await Promise.all([
        supabase
          .from('pedidos')
          .select('id', { count: 'exact', head: true })
          .eq('en_espera', true)
          .neq('estado_pedido', 'Entregado'),
        supabase
          .from('pedidos')
          .select('id', { count: 'exact', head: true })
          .in('estado_pedido', ['En preparación', 'Listo para entregar']),
      ]);

      return {
        espera: esperaRes.count ?? 0,
        cocina: cocinaRes.count ?? 0,
      };
    } catch (error) {
      console.error('Error obteniendo contadores de navegación:', error);
      return null;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const refreshCounts = async () => {
      const next = await fetchCounts();
      if (next && isMounted) {
        setCounts(next);
      }
    };

    void refreshCounts();

    const affectsCounters = (pedido: Partial<Pedido> | null | undefined) => {
      if (!pedido) return false;
      const estado = pedido.estado_pedido ?? '';
      return (
        Boolean(pedido.en_espera) ||
        estado === 'En preparación' ||
        estado === 'Listo para entregar'
      );
    };

    const channel = supabase
      .channel('nav-pedidos-counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, (payload) => {
        if (affectsCounters(payload.new as Pedido | null) || affectsCounters(payload.old as Pedido | null)) {
          void refreshCounts();
        }
      })
      .subscribe();

    const interval = setInterval(() => {
      void refreshCounts();
    }, 8000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [fetchCounts]);

  const badgeByRoute: Record<string, number | null> = {
    '/pedidos-en-espera': counts.espera,
    '/cocina': counts.cocina,
  };

  const renderBadge = (value: number | null) => {
    const isVisible = typeof value === 'number';
    const text = isVisible ? (value > 99 ? '99+' : value.toString()) : '00';

    return (
      <span
        className={`inline-flex h-5 w-9 items-center justify-center rounded-full bg-primary/15 px-2 text-[11px] font-bold tabular-nums text-primary transition-opacity dark:bg-white/20 dark:text-white ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!isVisible}
      >
        {text}
      </span>
    );
  };

  const renderLabel = (label: string, badgeValue: number | null, variant: 'desktop' | 'mobile') => (
    <span className={`flex items-center gap-1 ${variant === 'mobile' ? 'text-base' : 'text-sm'}`}>
      <span>{label}</span>
      {renderBadge(badgeValue)}
    </span>
  );

  const navLinks: Array<{ href: string; label: string; icon: LucideIcon }> = [
    { href: '/', label: 'Inicio', icon: Home },
    { href: '/pedidos', label: 'Pedidos', icon: Package },
    { href: '/nuevos-pedidos', label: 'Nuevo pedido', icon: PlusCircle },
    ...(isAdmin ? [{ href: '/clientes', label: 'Clientes', icon: Users }] : []),
    { href: '/pedidos-en-espera', label: 'Pedidos en espera', icon: Clock8 },
    { href: '/cocina', label: 'Cocina', icon: ChefHat },
    ...(isAdmin ? [{ href: '/precios', label: 'Precios', icon: BadgeDollarSign }] : []),
    ...(isDeveloper ? [{ href: '/reventa', label: 'Reventa', icon: Repeat }] : []),
    ...(isAdmin ? [{ href: '/reportes', label: 'Reportes', icon: Download }] : []),
    ...(isAdmin ? [{ href: '/empleados', label: 'Usuarios', icon: UserCheck }] : []),
  ];

  const sessionLabel = displayName || roleLabel;

  if (hideChrome) {
    return null;
  }

  return (
    <nav className="sticky top-0 z-40 bg-transparent">
      <div className="px-3 sm:px-4 py-3">
        <div className="mx-auto w-full max-w-screen-2xl">
        <div className="rounded-[32px] border border-white/45 bg-white/70 shadow-[0_20px_45px_rgba(23,12,4,0.15)] backdrop-blur-xl backdrop-saturate-200 transition-colors duration-300 dark:border-white/10 dark:bg-dark-card/60 dark:shadow-[0_20px_45px_rgba(0,0,0,0.55)]">
          <div className="flex min-h-16 items-center gap-4 px-5 py-3">
            <Link
              href="/"
              className="flex items-center gap-2 md:gap-3 transition-transform duration-300 hover:scale-105"
              onClick={closeMenu}
            >
              <Image
                src={getSeasonalLogo()}
                alt="Las Delicias Logo"
                width={100}
                height={100}
                className="h-[100px] w-[100px] rounded-full bg-white p-1 transition-all duration-300 dark:bg-dark-bg"
              />
            </Link>

            <div className="hidden flex-1 items-center gap-4 lg:flex">
              <div className="flex flex-1 flex-wrap items-center gap-1 rounded-[26px] border border-white/40 bg-white/50 px-2 py-1.5 text-sm font-semibold text-primary-dark shadow-inner backdrop-blur dark:border-white/5 dark:bg-dark-card/60 dark:text-white/80">
                {navLinks.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition-all whitespace-nowrap ${
                      isActive(href)
                        ? 'bg-primary/15 text-primary shadow-sm dark:bg-primary/20 dark:text-white'
                        : 'text-primary-dark/70 hover:bg-white hover:text-primary-dark dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    {renderLabel(label, badgeByRoute[href] ?? null, 'desktop')}
                  </Link>
                ))}
              </div>

              <div className="flex items-center gap-3 rounded-[26px] border border-white/35 bg-white/70 px-4 py-2 text-primary-dark shadow-lg backdrop-blur backdrop-saturate-150 dark:border-white/10 dark:bg-dark-card/60 dark:text-white">
                {sessionLabel && (
                  <div className="leading-tight">
                    <p className="text-[10px] uppercase tracking-[0.35em] text-primary-dark/60 dark:text-white/50">Sesion</p>
                    <p className="text-sm font-semibold">{displayName || roleLabel}</p>
                  </div>
                )}
                {sessionLabel && (
                  <button
                    onClick={logout}
                    className="flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-rose-600 px-3 py-1.5 text-sm font-semibold text-white shadow-md transition hover:shadow-lg"
                  >
                    <LogOut className="h-4 w-4" />
                    Salir
                  </button>
                )}
                <button
                  onClick={toggleTheme}
                  className="rounded-full border border-primary/30 p-2 text-primary-dark transition hover:bg-primary/10 dark:border-white/30 dark:text-white"
                  title={isDark ? 'Modo claro' : 'Modo oscuro'}
                >
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-end gap-2 lg:hidden">
              {sessionLabel && (
                <span className="rounded-full border border-white/50 bg-white/60 px-3 py-1 text-xs font-semibold text-primary-dark shadow-sm backdrop-blur dark:border-white/10 dark:bg-dark-card/60 dark:text-white">
                  {displayName || roleLabel}
                </span>
              )}
              <button
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className="rounded-full border border-white/50 bg-white/60 p-2 text-primary-dark shadow-sm transition hover:shadow-md backdrop-blur dark:border-white/10 dark:bg-dark-card/60 dark:text-white"
              >
                {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {isMenuOpen && (
            <div className="border-t border-white/30 bg-white/70 px-4 pb-6 pt-5 text-primary-dark shadow-lg backdrop-blur dark:border-dark-border/50 dark:bg-dark-card/70 dark:text-white lg:hidden">
              <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3">
                {navLinks.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={closeMenu}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3 transition ${
                      isActive(href)
                        ? 'bg-primary/10 text-primary-dark shadow-sm dark:bg-primary/20 dark:text-white'
                        : 'text-primary-dark/70 hover:bg-white hover:text-primary-dark dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {renderLabel(label, badgeByRoute[href] ?? null, 'mobile')}
                  </Link>
                ))}

                {sessionLabel && (
                  <div className="rounded-2xl border border-white/40 bg-white/75 p-4 text-primary-dark shadow-inner backdrop-blur dark:border-white/10 dark:bg-dark-card/60 dark:text-white">
                    <p className="text-[11px] uppercase tracking-[0.35em] text-primary-dark/60 dark:text-white/60">Sesion</p>
                    <p className="text-base font-semibold">{displayName || roleLabel}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => {
                          closeMenu();
                          logout();
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-rose-600 px-3 py-2 text-sm font-semibold text-white shadow-md transition hover:shadow-lg"
                      >
                        <LogOut className="h-4 w-4" />
                        Cerrar sesion
                      </button>
                      <button
                        onClick={toggleTheme}
                        className="rounded-full border border-primary/30 p-2 text-primary-dark transition hover:bg-primary/10 dark:border-white/30 dark:text-white"
                        title={isDark ? 'Modo claro' : 'Modo oscuro'}
                      >
                        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  </nav>
  );
}
