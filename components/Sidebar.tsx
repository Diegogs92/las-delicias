'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  BarChart3,
  Building2,
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Menu,
  Moon,
  Package,
  Repeat,
  Store,
  Circle,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { getSeasonalLogo } from '@/lib/seasonalAssets';
import ListaEsperaGlobal from './ListaEsperaGlobal';
import ListosFloatingCard from './ListosFloatingCard';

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
  const { isAuthenticated, isAdmin, isDeveloper, role, logout, userName, onlineCount, onlineUsers } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isOnlineOpen, setIsOnlineOpen] = useState(false);
  const isPublicStoreRoute = pathname === '/tienda-virtual';

  // Sync collapsed state to HTML attribute for layout CSS
  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', collapsed ? 'true' : 'false');
  }, [collapsed]);

  useEffect(() => {
    const shouldHideSidebar = !isAuthenticated || isPublicStoreRoute;
    document.documentElement.setAttribute('data-sidebar-hidden', shouldHideSidebar ? 'true' : 'false');
  }, [isAuthenticated, isPublicStoreRoute]);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) return null;
  if (isPublicStoreRoute) return null;
  if (!isAuthenticated) return null;

  const roleLabel =
    role === 'admin' ? 'Admin' : role === 'developer' ? 'Dev' : 'Empleado';
  const displayName = userName || roleLabel || 'Operador';

  const navGroups: NavGroup[] = [
    {
      items: [
        { href: '/', label: 'Inicio', icon: Home, enabled: true },
        { href: '/pedidos', label: 'Pedidos', icon: Package, enabled: true },
        { href: '/reventa', label: 'Reventa', icon: Repeat, enabled: true },
        { href: '/estadisticas', label: 'Estadísticas', icon: BarChart3, enabled: isAdmin },
        { href: '/empleados', label: 'Empleados', icon: Users, enabled: isAdmin },
        { href: '/stock', label: 'Stock', icon: Package, enabled: isDeveloper },
        { href: '/sucursales', label: 'Sucursales', icon: Building2, enabled: isDeveloper },
        { href: '/tienda-virtual-config', label: 'Tienda virtual', icon: Store, enabled: isDeveloper },
      ],
    },
    {
      items: [
        { href: '/configuracion', label: 'Configuración', icon: Settings, enabled: isAdmin },
      ],
    },
  ];

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
    setIsOnlineOpen(false);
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
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">Las Delicias</p>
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

      {!collapsed && (
        <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-700">
          <div className="space-y-2">
            <ListaEsperaGlobal />
            <ListosFloatingCard />
          </div>
        </div>
      )}
      {collapsed && (
        <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-700">
          <div className="flex justify-center">
            <ListaEsperaGlobal compact />
          </div>
        </div>
      )}

      {/* Bottom Actions */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-700">
        {/* User info */}
        {!collapsed && (
          <div className="mb-3 rounded-md bg-slate-50 px-3 py-2 dark:bg-slate-800">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{displayName}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">{roleLabel}</p>
            {isDeveloper && (
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => setIsOnlineOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Users className="h-3.5 w-3.5" />
                  Usuarios en linea: {onlineCount}
                </button>
                {isOnlineOpen && (
                  <div className="mt-2 max-h-52 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                    {onlineUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">Sin usuarios conectados.</p>
                    ) : (
                      <ul className="space-y-1">
                        {onlineUsers.map((user) => (
                          <li key={user.key} className="flex items-center justify-between rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{user.name}</p>
                              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">@{user.username}</p>
                            </div>
                            <div className="ml-2 flex items-center gap-1 text-emerald-600 dark:text-emerald-300">
                              <Circle className="h-2.5 w-2.5 fill-current" />
                              {user.connections > 1 && <span className="text-[10px] font-semibold">x{user.connections}</span>}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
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
