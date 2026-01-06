'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Package,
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
  Users,
  Settings,
  BookOpen,
  ChevronDown,
  Mail,
  BarChart3,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';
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
  const manualPath =
    role === 'admin'
      ? '/manuales/manual-administrador.pdf'
      : role === 'developer'
        ? '/manuales/manual-desarrollador.pdf'
        : role === 'user'
          ? '/manuales/manual-empleado.pdf'
          : '/manuales/manual-general.pdf';
  const manualLabel =
    role === 'admin'
      ? 'Manual Administrador'
      : role === 'developer'
        ? 'Manual Desarrollador'
        : role === 'user'
          ? 'Manual Empleado'
          : 'Manual General';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isSessionOpen, setIsSessionOpen] = useState(false);
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const hideChrome = vistaActual ? VISTAS_SIN_CHROME.has(vistaActual) : false;
  const closeMenu = () => {
    setIsMenuOpen(false);
    setIsConfigOpen(false);
    setIsSessionOpen(false);
  };

  const renderLabel = (label: string, variant: 'desktop' | 'mobile') => (
    <span className={`flex items-center gap-1 ${variant === 'mobile' ? 'text-base' : 'text-sm'}`}>
      <span>{label}</span>
    </span>
  );

  const navLinks: Array<{ href: string; label: string; icon: LucideIcon }> = [
    { href: '/pedidos', label: 'Pedidos', icon: Package },
    { href: '/pedidos-en-espera', label: 'Pedidos en espera', icon: Clock8 },
    { href: '/cocina', label: 'Cocina', icon: ChefHat },
    ...((isAdmin || isDeveloper) ? [{ href: '/reventa', label: 'Reventa', icon: Repeat }] : []),
    ...(isAdmin ? [{ href: '/estadisticas', label: 'Estadísticas', icon: BarChart3 }] : []),
  ];
  const configLinks: Array<{ href: string; label: string; icon: LucideIcon }> = [
    ...(isAdmin ? [{ href: '/precios', label: 'Precios', icon: BadgeDollarSign }] : []),
    ...(isAdmin ? [{ href: '/clientes', label: 'Clientes', icon: Users }] : []),
    ...(isAdmin ? [{ href: '/empleados', label: 'Usuarios', icon: UserCheck }] : []),
    ...((isAdmin || isDeveloper) ? [{ href: '/reventa?tab=cadetes', label: 'Cadetes', icon: Mail }] : []),
  ];
  const tabParam = searchParams.get('tab') ?? '';
  const isConfigRoute = configLinks.some((link) => {
    if (link.href === pathname) return true;
    if (link.href.startsWith('/reventa?tab=')) {
      const tabValue = link.href.split('tab=')[1] ?? '';
      return pathname === '/reventa' && tabValue === tabParam;
    }
    return false;
  });
  const isActive = (path: string) => pathname === path && !isConfigRoute;

  const sessionLabel = displayName || roleLabel;

  if (hideChrome) {
    return null;
  }

  return (
    <nav className="sticky top-0 z-40 bg-transparent">
      <div className="px-3 sm:px-4 py-2">
        <div className="mx-auto w-full max-w-screen-2xl">
        <div className="rounded-2xl border border-primary-darker/70 bg-white/90 shadow-sm transition-colors duration-300 dark:border-dark-border dark:bg-dark-card/85">
          <div className="flex min-h-14 items-center gap-3 px-4 py-2 sm:gap-4 sm:px-5">
            <Link
              href="/"
              className="group flex items-center gap-2 md:gap-3"
              onClick={closeMenu}
            >
              <div className="relative">
                <Image
                  src={getSeasonalLogo()}
                  alt="Las Delicias Logo"
                  width={100}
                  height={100}
                  className="h-14 w-14 rounded-full bg-white p-1 transition-all duration-300 dark:bg-dark-bg group-hover:shadow-primary group-hover:scale-[1.02] group-active:scale-[0.99] sm:h-16 sm:w-16 lg:h-[72px] lg:w-[72px]"
                />
                <div className="absolute inset-0 rounded-full bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
              </div>
            </Link>

            <div className="hidden flex-1 items-center gap-4 lg:flex">
              <div className="flex flex-1 flex-nowrap items-center gap-1 rounded-xl border border-primary-darker/70 bg-white px-2 py-1.5 text-sm font-semibold text-primary-dark dark:border-dark-border dark:bg-dark-card dark:text-white/90">
                {navLinks.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-1.5 rounded-xl px-2 py-1 transition-all whitespace-nowrap hover:bg-primary/10 hover:text-primary-dark hover:shadow-sm ${
                      isActive(href)
                        ? 'border-b-2 border-primary bg-primary/10 text-primary-dark shadow-sm ring-1 ring-primary/15 dark:bg-primary/20 dark:text-white dark:ring-primary/30'
                        : 'border-b-2 border-transparent text-primary-dark/70 hover:border-primary/30 hover:text-primary-dark dark:text-white/70 dark:hover:border-primary/40 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                    {renderLabel(label, 'desktop')}
                  </Link>
                ))}
                {(isAdmin || isDeveloper) && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsConfigOpen((prev) => !prev)}
                      className={`flex items-center gap-1.5 rounded-xl px-2 py-1 transition-all whitespace-nowrap hover:bg-primary/10 hover:text-primary-dark hover:shadow-sm ${
                        isConfigRoute
                          ? 'border-b-2 border-primary bg-primary/10 text-primary-dark shadow-sm ring-1 ring-primary/15 dark:bg-primary/20 dark:text-white dark:ring-primary/30'
                          : 'text-primary-dark/70 dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
                      }`}
                    >
                      <Settings className="h-3.5 w-3.5 flex-shrink-0" />
                      {renderLabel('Configuración', 'desktop')}
                    </button>
                    {isConfigOpen && (
                      <div className="absolute left-0 top-full z-50 mt-2 w-48 rounded-xl border border-primary-darker/70 bg-white p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                        {configLinks.map(({ href, label, icon: Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            onClick={() => setIsConfigOpen(false)}
                            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                              isActive(href)
                                ? 'bg-primary/10 text-primary-dark dark:bg-primary/20 dark:text-white'
                                : 'text-primary-dark/70 hover:bg-primary/10 hover:text-primary-dark dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Link
                  href="/nuevos-pedidos"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark hover:shadow-md"
                >
                  <PlusCircle className="h-4 w-4" />
                  Nuevo pedido
                </Link>
                <div className="relative rounded-xl border border-primary-darker/70 bg-white px-3 py-1.5 text-primary-dark shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white">
                {sessionLabel && (
                  <button
                    type="button"
                    onClick={() => setIsSessionOpen((prev) => !prev)}
                    className="flex items-center gap-3 rounded-lg px-2 py-1 transition hover:bg-primary/10 dark:hover:bg-dark-hover"
                  >
                    <div className="leading-tight text-left">
                      <p className="text-[10px] uppercase tracking-[0.35em] text-primary-dark/60 dark:text-white/50">Sesion</p>
                      <p className="text-sm font-semibold">{displayName || roleLabel}</p>
                    </div>
                    <ChevronDown className="h-4 w-4 text-primary-dark/60 dark:text-white/60" />
                  </button>
                )}
                {isSessionOpen && (
                  <div className="absolute right-2 top-full z-50 mt-2 w-48 rounded-xl border border-primary-darker/70 bg-white p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                    <a
                      href={manualPath}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-primary-dark transition hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <BookOpen className="h-4 w-4" />
                      {manualLabel}
                    </a>
                    {sessionLabel && (
                      <button
                        onClick={logout}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                      >
                        <LogOut className="h-4 w-4" />
                        Salir
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={toggleTheme}
                className="rounded-full border border-primary-darker/70 bg-white p-2 text-primary-dark shadow-sm transition hover:bg-primary/10 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white dark:hover:bg-dark-hover"
                title={isDark ? 'Modo claro' : 'Modo oscuro'}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-end gap-2 lg:hidden">
              <Link
                href="/nuevos-pedidos"
                className="rounded-full border border-primary/30 bg-white px-3 py-1 text-xs font-semibold text-primary-dark shadow-sm transition hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                Nuevo
              </Link>
              {sessionLabel && (
                <span className="rounded-full border border-primary-darker/70 bg-white px-3 py-1 text-xs font-semibold text-primary-dark shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white">
                  {displayName || roleLabel}
                </span>
              )}
              <button
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className="rounded-full border border-primary-darker/70 bg-white p-2 text-primary-dark shadow-sm transition hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {isMenuOpen && (
            <div className="border-t border-primary-darker/60 bg-white px-4 pb-6 pt-5 text-primary-dark shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white lg:hidden">
              <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3">
                {navLinks.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={closeMenu}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3 transition hover:bg-primary/10 ${
                      isActive(href)
                        ? 'bg-primary/10 text-primary-dark shadow-sm dark:bg-primary/20 dark:text-white'
                        : 'text-primary-dark/70 dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {renderLabel(label, 'mobile')}
                  </Link>
                ))}
                <Link
                  href="/nuevos-pedidos"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-primary-dark hover:shadow-md"
                >
                  <PlusCircle className="h-5 w-5" />
                  Nuevo pedido
                </Link>
                {(isAdmin || isDeveloper) && (
                  <div className="rounded-2xl border border-primary-darker/70 bg-white px-3 py-3 dark:border-dark-border dark:bg-dark-card">
                    <button
                      type="button"
                      onClick={() => setIsConfigOpen((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-base font-semibold text-primary-dark transition hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
                    >
                      <span className="flex items-center gap-3">
                        <Settings className="h-5 w-5" />
                        Configuración
                      </span>
                      <span className="text-xs text-primary-dark/50 dark:text-white/60">
                        {isConfigOpen ? 'Cerrar' : 'Abrir'}
                      </span>
                    </button>
                    {isConfigOpen && (
                      <div className="mt-2 space-y-1">
                        {configLinks.map(({ href, label, icon: Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            onClick={closeMenu}
                            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                              isActive(href)
                                ? 'bg-primary/10 text-primary-dark dark:bg-primary/20 dark:text-white'
                                : 'text-primary-dark/70 hover:bg-primary/10 hover:text-primary-dark dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {sessionLabel && (
                  <div className="rounded-2xl border border-primary-darker/70 bg-white p-4 text-primary-dark shadow-inner dark:border-dark-border dark:bg-dark-card dark:text-white">
                    <p className="text-[11px] uppercase tracking-[0.35em] text-primary-dark/60 dark:text-white/60">Sesion</p>
                    <p className="text-base font-semibold">{displayName || roleLabel}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => {
                          closeMenu();
                          logout();
                        }}
                        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-red-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
                      >
                        <LogOut className="h-4 w-4" />
                        Cerrar sesion
                      </button>
                      <a
                        href={manualPath}
                        className="rounded-full border border-primary/30 p-2 text-primary-dark transition hover:bg-primary/10 dark:border-white/30 dark:text-white"
                        title={manualLabel}
                        aria-label={manualLabel}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <BookOpen className="h-4 w-4" />
                      </a>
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
