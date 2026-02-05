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
  BarChart3,
  CalendarDays,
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
    ...(isAdmin ? [{ href: '/calendario', label: 'Calendario', icon: CalendarDays }] : []),
  ];
  const configLinks: Array<{ href: string; label: string; icon: LucideIcon }> = [
    ...(isAdmin ? [{ href: '/precios', label: 'Precios', icon: BadgeDollarSign }] : []),
    ...(isAdmin ? [{ href: '/clientes', label: 'Clientes', icon: Users }] : []),
    ...(isAdmin ? [{ href: '/empleados', label: 'Empleados', icon: Users }] : []),
    ...(isAdmin ? [{ href: '/usuarios', label: 'Usuarios', icon: UserCheck }] : []),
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
    <nav className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200 dark:bg-slate-900/80 dark:border-slate-800 transition-colors">
      <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/"
            className="group flex items-center gap-2 md:gap-3"
            onClick={closeMenu}
          >
            <div className="relative">
              <Image
                src={getSeasonalLogo()}
                alt="Las Delicias Logo"
                width={40}
                height={40}
                className="h-10 w-10 transition-transform duration-200 group-hover:scale-105"
              />
            </div>
            <span className="hidden font-bold text-slate-900 dark:text-white sm:block">Las Delicias</span>
          </Link>

          <div className="hidden flex-1 items-center justify-center gap-1 lg:flex">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive(href)
                  ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-light'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
            {(isAdmin || isDeveloper) && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsConfigOpen((prev) => !prev)}
                  className={`flex items-center gap-1.5 rounded-xl px-2 py-1 transition-all whitespace-nowrap hover:bg-primary/10 hover:text-primary-dark hover:shadow-sm ${isConfigRoute
                    ? 'border-b-2 border-primary bg-primary/10 text-primary-dark shadow-sm ring-1 ring-primary/15 dark:bg-primary/20 dark:text-white dark:ring-primary/30'
                    : 'text-slate-600 hover:text-slate-900 dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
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
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive(href)
                          ? 'bg-primary/10 text-primary-dark dark:bg-primary/20 dark:text-white'
                          : 'text-slate-600 hover:bg-primary/10 hover:text-primary-dark dark:text-white/70 dark:hover:bg-dark-hover dark:hover:text-white'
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
            <div className="relative rounded-xl border border-site-200 bg-white px-3 py-1.5 text-slate-700 shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white">
              {sessionLabel && (
                <button
                  type="button"
                  onClick={() => setIsSessionOpen((prev) => !prev)}
                  className="flex items-center gap-3 rounded-lg px-2 py-1 transition hover:bg-primary/10 dark:hover:bg-dark-hover"
                >
                  <div className="leading-tight text-left">
                    <p className="text-[10px] uppercase tracking-[0.35em] text-slate-500 dark:text-white/50">Sesion</p>
                    <p className="text-sm font-semibold">{displayName || roleLabel}</p>
                  </div>
                  <ChevronDown className="h-4 w-4 text-primary-dark/60 dark:text-white/60" />
                </button>
              )}
              {isSessionOpen && (
                <div className="absolute right-2 top-full z-50 mt-2 w-48 rounded-xl border border-primary-darker/70 bg-white p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                  <a
                    href={manualPath}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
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
            className="rounded-full border border-primary/30 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-white"
          >
            Nuevo
          </Link>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white">
            {displayName || roleLabel}
          </span>
          <button
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="rounded-full border border-primary-darker/70 bg-white p-2 text-primary-dark shadow-sm transition hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white"
          >
            {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-6 pt-4 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          <div className="flex flex-col gap-2">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={closeMenu}
                className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors ${isActive(href)
                  ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-light'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
              >
                <Icon className="h-5 w-5" />
                {renderLabel(label, 'mobile')}
              </Link>
            ))}

            <hr className="my-2 border-slate-200 dark:border-slate-800" />

            {(isAdmin || isDeveloper) && configLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={closeMenu}
                className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors ${isActive(href)
                  ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-light'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
              >
                <Icon className="h-5 w-5" />
                {renderLabel(label, 'mobile')}
              </Link>
            ))}

            <Link
              href="/nuevos-pedidos"
              onClick={closeMenu}
              className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-base font-semibold text-white shadow-sm transition-opacity hover:opacity-90 active:scale-98"
            >
              <PlusCircle className="h-5 w-5" />
              Nuevo pedido
            </Link>

            {sessionLabel && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
                <div className="flex items-center gap-3 mb-3">
                  <div className="h-10 w-10 rounded-full bg-white dark:bg-slate-700 flex items-center justify-center text-primary font-bold shadow-sm">
                    {displayName?.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{displayName}</p>
                    <p className="text-xs text-slate-500 capitalize">{roleLabel}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={manualPath}
                    className="flex items-center justify-center gap-2 rounded-lg bg-white p-2 text-sm font-medium text-slate-600 shadow-sm dark:bg-slate-700 dark:text-slate-300"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BookOpen className="h-4 w-4" />
                    Manual
                  </a>
                  <button
                    onClick={toggleTheme}
                    className="flex items-center justify-center gap-2 rounded-lg bg-white p-2 text-sm font-medium text-slate-600 shadow-sm dark:bg-slate-700 dark:text-slate-300"
                  >
                    {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    Tema
                  </button>
                </div>
                <button
                  onClick={() => {
                    closeMenu();
                    logout();
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white p-2 text-sm font-medium text-red-600 shadow-sm dark:border-red-900/30 dark:bg-slate-700 dark:text-red-400"
                >
                  <LogOut className="h-4 w-4" />
                  Cerrar Sesión
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
