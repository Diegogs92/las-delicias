'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  LogOut,
  Menu,
  Moon,
  Package,
  Repeat,
  Sun,
  Users,
  UserCog,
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

type NavGroup = {
  title?: string;
  items: NavItem[];
};

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, isDeveloper, role, logout, userName } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sync collapsed state to HTML attribute for layout CSS
  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', collapsed ? 'true' : 'false');
  }, [collapsed]);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) return null;

  const roleLabel =
    role === 'admin' ? 'Admin' : role === 'developer' ? 'Dev' : 'Empleado';
  const displayName = userName || roleLabel || 'Operador';
  const manualPath =
    role === 'admin'
      ? '/manuales/manual-administrador.pdf'
      : role === 'developer'
        ? '/manuales/manual-desarrollador.pdf'
        : role === 'user'
          ? '/manuales/manual-empleado.pdf'
          : '/manuales/manual-general.pdf';

  const navGroups: NavGroup[] = [
    {
      items: [
        { href: '/pedidos', label: 'Pedidos', icon: Package, enabled: true },
        { href: '/reventa', label: 'Reventa', icon: Repeat, enabled: isAdmin || isDeveloper },
        { href: '/estadisticas', label: 'Estadísticas', icon: BarChart3, enabled: isAdmin },
        { href: '/empleados', label: 'Empleados', icon: Users, enabled: isAdmin },
        { href: '/stock', label: 'Stock', icon: Package, enabled: isDeveloper },
      ],
    },
    {
      title: 'Configuración',
      items: [
        { href: '/precios', label: 'Precios', icon: DollarSign, enabled: isAdmin },
        { href: '/clientes', label: 'Clientes', icon: Users, enabled: isAdmin },
        { href: '/usuarios', label: 'Usuarios', icon: UserCog, enabled: isAdmin },
      ],
    },
  ];

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  const renderNavItem = (item: NavItem) => {
    if (!item.enabled) return null;
    const active = isActive(item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        title={collapsed ? item.label : undefined}
        className={`group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
          active
            ? 'bg-primary/10 text-primary font-semibold dark:bg-amber-950/40 dark:text-amber-300'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
        }`}
      >
        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-primary dark:text-amber-400' : 'text-slate-500 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-300'}`} />
        {!collapsed && <span>{item.label}</span>}
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-14 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-700">
        <Link href="/" className="flex items-center gap-3">
          <Image src={getSeasonalLogo()} alt="Las Delicias" width={28} height={28} className="h-7 w-7 shrink-0" />
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">Las Delicias</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Panel Operativo</p>
            </div>
          )}
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navGroups.map((group, gi) => {
          const visibleItems = group.items.filter((item) => item.enabled);
          if (visibleItems.length === 0) return null;

          return (
            <div key={gi} className={gi > 0 ? 'mt-6' : ''}>
              {group.title && !collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
              )}
              {gi > 0 && collapsed && (
                <div className="mb-3 border-t border-slate-200 dark:border-slate-700" />
              )}
              <div className="space-y-0.5">
                {visibleItems.map(renderNavItem)}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-700">
        {/* User info */}
        {!collapsed && (
          <div className="mb-3 rounded-md bg-slate-50 px-3 py-2 dark:bg-slate-800">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{displayName}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">{roleLabel}</p>
          </div>
        )}

        <div className="space-y-0.5">
          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={collapsed ? (isDark ? 'Modo claro' : 'Modo oscuro') : undefined}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {isDark ? <Sun className="h-[18px] w-[18px] shrink-0" /> : <Moon className="h-[18px] w-[18px] shrink-0" />}
            {!collapsed && <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span>}
          </button>

          {/* Manual */}
          <a
            href={manualPath}
            target="_blank"
            rel="noreferrer"
            title={collapsed ? 'Manual' : undefined}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <BookOpen className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span>Manual</span>}
          </a>

          {/* Logout */}
          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Cerrar sesión' : undefined}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-red-600 transition-colors duration-150 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>

        {/* Collapse toggle (desktop only) */}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="mt-2 hidden w-full items-center justify-center rounded-md border border-slate-200 py-1.5 text-slate-400 transition-colors duration-150 hover:bg-slate-50 hover:text-slate-600 lg:flex dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed left-3 top-3 z-50 rounded-md border border-slate-200 bg-white p-2 text-slate-600 shadow-sm lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        aria-label="Abrir menú"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] transform border-r border-slate-200 bg-white transition-transform duration-200 lg:hidden dark:border-slate-700 dark:bg-slate-900 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="absolute right-3 top-3 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          aria-label="Cerrar menÃº"
        >
          <X className="h-5 w-5" />
        </button>
        {sidebarContent}
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-slate-700 dark:bg-slate-900 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
