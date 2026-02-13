'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Package,
  ChevronDown,
  Circle,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { getSeasonalLogo } from '@/lib/seasonalAssets';

const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  enabled: boolean;
};

export default function Navigation() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, isDeveloper, role, logout, userName, onlineUsers, onlineCount } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSessionOpen, setIsSessionOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isOnlineOpen, setIsOnlineOpen] = useState(false);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) return null;

  const roleLabel =
    role === 'admin' ? 'Administrador' : role === 'developer' ? 'Desarrollador' : role === 'user' ? 'Empleado' : '';
  const displayName = userName || roleLabel || 'Operador';
  const manualPath =
    role === 'admin'
      ? '/manuales/manual-administrador.pdf'
      : role === 'developer'
        ? '/manuales/manual-desarrollador.pdf'
        : role === 'user'
          ? '/manuales/manual-empleado.pdf'
          : '/manuales/manual-general.pdf';

  const navItems: NavItem[] = [
    { href: '/pedidos', label: 'Pedidos', icon: Package, enabled: true },
    { href: '/reventa', label: 'Reventa', icon: Repeat, enabled: isAdmin || isDeveloper },
    { href: '/stock', label: 'Stock', icon: Package, enabled: isDeveloper },
    { href: '/empleados', label: 'Empleados', icon: Users, enabled: isAdmin },
    { href: '/estadisticas', label: 'Estadísticas', icon: BarChart3, enabled: isAdmin },
  ];

  const configItems = [
    { href: '/precios', label: 'Precios', enabled: isAdmin },
    { href: '/clientes', label: 'Clientes', enabled: isAdmin },
    { href: '/usuarios', label: 'Usuarios', enabled: isAdmin },
  ].filter((item) => item.enabled);

  const visibleNav = navItems.filter((item) => item.enabled);

  const closeMenus = () => {
    setIsMenuOpen(false);
    setIsSessionOpen(false);
    setIsConfigOpen(false);
    setIsOnlineOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)]/80 bg-[var(--color-surface)]/90 backdrop-blur-xl dark:border-dark-border dark:bg-dark-bg/95">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col px-3 sm:px-5 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <Link href="/" className="flex items-center gap-3" onClick={closeMenus}>
            <Image src={getSeasonalLogo()} alt="Las Delicias" width={34} height={34} className="h-8 w-8" />
            <div className="hidden sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.34em] text-[var(--color-text-secondary)] dark:text-dark-text-secondary">
                Las Delicias
              </p>
              <p className="text-sm font-bold text-[var(--color-text)] dark:text-dark-text">Panel Operativo</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {visibleNav.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[var(--color-text-secondary)] transition hover:-translate-y-0.5 hover:text-[var(--color-text)] dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-dark-text"
              aria-label={isDark ? 'Modo claro' : 'Modo oscuro'}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {configItems.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsConfigOpen((prev) => !prev)}
                  className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[var(--color-text-secondary)] transition hover:-translate-y-0.5 hover:text-[var(--color-text)] dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-dark-text"
                  aria-label="Configuracion"
                >
                  <Settings className="h-4 w-4" />
                </button>
                {isConfigOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                    {configItems.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeMenus}
                        className="block rounded-lg px-3 py-2 text-sm font-semibold text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isDeveloper && (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setIsOnlineOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] transition hover:-translate-y-0.5 hover:text-[var(--color-text)] dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-dark-text"
                  aria-label="Usuarios en línea"
                  title="Usuarios en línea"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{onlineCount}</span>
                </button>
                {isOnlineOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                    <div className="mb-2 flex items-center justify-between px-2 py-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-secondary)] dark:text-dark-text-secondary">
                        En línea
                      </p>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        {onlineCount}
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {onlineUsers.length === 0 ? (
                        <p className="px-2 py-2 text-sm text-[var(--color-text-secondary)] dark:text-dark-text-secondary">
                          Sin usuarios conectados.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {onlineUsers.map((user) => (
                            <li key={user.key} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-[var(--color-surface-muted)] dark:hover:bg-dark-hover">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--color-text)] dark:text-dark-text">
                                  {user.name}
                                </p>
                                <p className="truncate text-[11px] text-[var(--color-text-secondary)] dark:text-dark-text-secondary">
                                  @{user.username}
                                </p>
                              </div>
                              <div className="ml-2 flex items-center gap-1 text-emerald-600 dark:text-emerald-300">
                                <Circle className="h-2.5 w-2.5 fill-current" />
                                {user.connections > 1 && (
                                  <span className="text-[10px] font-semibold">x{user.connections}</span>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setIsSessionOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-semibold text-[var(--color-text)] transition hover:-translate-y-0.5 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
              >
                {displayName}
                <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-secondary)] dark:text-dark-text-secondary" />
              </button>
              {isSessionOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-lg dark:border-dark-border dark:bg-dark-card">
                  <a
                    href={manualPath}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BookOpen className="h-4 w-4" />
                    Manual
                  </a>
                  <button
                    type="button"
                    onClick={logout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/20"
                  >
                    <LogOut className="h-4 w-4" />
                    Cerrar sesion
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[var(--color-text-secondary)] transition lg:hidden dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary"
              aria-label="Menu"
            >
              {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <div className="space-y-2 border-t border-[var(--color-border)] py-3 lg:hidden dark:border-dark-border">
            {visibleNav.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMenus}
                  className={`inline-flex w-full items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-primary text-white'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <a
              href={manualPath}
              target="_blank"
              rel="noreferrer"
              className="block rounded-xl border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)] dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text"
            >
              Manual
            </a>
            <button
              type="button"
              onClick={logout}
              className="block w-full rounded-xl border border-red-200 px-4 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/40 dark:text-red-300 dark:hover:bg-red-900/20"
            >
              Cerrar sesion
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
