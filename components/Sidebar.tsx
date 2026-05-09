'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Clock,
  DollarSign,
  FileText,
  Home,
  MapPin,
  Menu,
  Package,
  Pin,
  PinOff,
  Repeat,
  Sandwich,
  Settings,
  Store,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getSeasonalLogo } from '@/lib/seasonalAssets';
import ListaEsperaGlobal from './ListaEsperaGlobal';
import ListosFloatingCard from './ListosFloatingCard';

const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  enabled: boolean;
  subItem?: boolean;
};

type NavGroup = {
  title?: string;
  items: NavItem[];
};

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isAuthenticated, isAdmin, isDeveloper, isEstudio, isEmpleado, isTiendaVirtual, isStock, sucursal } = useAuth();

  // collapsed = true → sidebar en modo rail (hover para expandir)
  // collapsed = false → sidebar anclada/pinned (siempre expandida)
  const [collapsed, setCollapsed] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sidebar visualmente expandida cuando: anclada O con hover
  const isExpanded = !collapsed || hovered;

  const isPublicStoreRoute =
    pathname === '/tienda-virtual' ||
    pathname === '/tienda' ||
    pathname === '/fichar';

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', collapsed ? 'true' : 'false');
  }, [collapsed]);

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-hovered', hovered ? 'true' : 'false');
  }, [hovered]);

  useEffect(() => {
    const shouldHideSidebar = !isAuthenticated || isPublicStoreRoute || isTiendaVirtual || isStock;
    document.documentElement.setAttribute('data-sidebar-hidden', shouldHideSidebar ? 'true' : 'false');
  }, [isAuthenticated, isPublicStoreRoute, isTiendaVirtual, isStock]);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) return null;
  if (isPublicStoreRoute) return null;
  if (!isAuthenticated) return null;
  if (isTiendaVirtual || isStock) return null;

  // Accesos por rol
  const esYB = isEmpleado && sucursal === 'YB';
  const esOperativo = !esYB && (isAdmin || isDeveloper || isEmpleado);
  const veContabilidad = isAdmin || isDeveloper || isEstudio;
  const veEmpleados = isAdmin || isDeveloper || isEstudio;
  const veFanzolato = isAdmin || isDeveloper || isEstudio || (isEmpleado && sucursal !== 'CC');

  const navGroups: NavGroup[] = [
    {
      items: [
        { href: '/admin',               label: 'Inicio',          icon: Home,       enabled: !isEstudio && !esYB },
        { href: '/pedidos',             label: 'Sanguchitos',     icon: Sandwich,   enabled: esOperativo || esYB },
        { href: '/reventa',             label: 'Reventa',         icon: Repeat,     enabled: esOperativo },
        { href: '/fanzolato',           label: 'Fanzolato',       icon: MapPin,     enabled: veFanzolato },
        { href: '/stock',               label: 'Stock',           icon: Package,    enabled: esOperativo },
        { href: '/tienda-virtual-config', label: 'Tienda virtual', icon: Store,     enabled: isAdmin || isDeveloper },
        { href: '/empleados',           label: 'Empleados',       icon: Users,      enabled: veEmpleados },
        { href: '/asistencias',         label: 'Asistencias',     icon: Clock,      enabled: isAdmin || isDeveloper, subItem: true },
        { href: '/contabilidad',        label: 'Contabilidad',    icon: DollarSign, enabled: veContabilidad },
        { href: '/reportes',            label: 'Reportes',        icon: FileText,   enabled: veContabilidad },
      ],
    },
    {
      items: [{ href: '/configuracion', label: 'Configuración', icon: Settings, enabled: isAdmin }],
    },
  ];

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const renderNavItem = (item: NavItem) => {
    if (!item.enabled) return null;
    const active = isActive(item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        title={!isExpanded ? item.label : undefined}
        className={`group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
          item.subItem && isExpanded ? 'ml-6 py-1.5 text-xs' : ''
        } ${
          active
            ? 'bg-primary/10 text-primary font-semibold dark:bg-amber-950/40 dark:text-amber-300'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
        }`}
      >
        <Icon
          className={`h-[18px] w-[18px] shrink-0 ${
            active
              ? 'text-primary dark:text-amber-400'
              : 'text-slate-500 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-300'
          }`}
        />
        {isExpanded && (
          <span className="truncate transition-opacity duration-150">{item.label}</span>
        )}
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-14 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-700">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <Image src={getSeasonalLogo()} alt="Las Delicias" width={28} height={28} className="h-7 w-7 shrink-0" />
          {isExpanded && (
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">Las Delicias</p>
          )}
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-4">
        {navGroups.map((group, gi) => {
          const visibleItems = group.items.filter((item) => item.enabled);
          if (visibleItems.length === 0) return null;

          return (
            <div key={gi} className={gi > 0 ? 'mt-6' : ''}>
              {group.title && isExpanded && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
              )}
              {gi > 0 && !isExpanded && <div className="mb-3 border-t border-slate-200 dark:border-slate-700" />}
              <div className="space-y-0.5">{visibleItems.map(renderNavItem)}</div>
            </div>
          );
        })}
      </nav>

      {/* Widgets lista de espera / listos */}
      {!isEstudio && isExpanded && (
        <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-700">
          <div className="space-y-2">
            <ListaEsperaGlobal />
            <ListosFloatingCard />
          </div>
        </div>
      )}
      {!isEstudio && !isExpanded && (
        <div className="border-t border-slate-200 px-2 py-3 dark:border-slate-700">
          <div className="flex justify-center">
            <ListaEsperaGlobal compact />
          </div>
        </div>
      )}

      {/* Botón pin — solo en desktop, visible cuando expandida */}
      <div className="border-t border-slate-200 p-2 dark:border-slate-700">
        {isExpanded ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden w-full items-center justify-center gap-2 rounded-md border border-slate-200 py-1.5 text-xs text-slate-400 transition-colors duration-150 hover:bg-slate-50 hover:text-slate-600 lg:flex dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300"
            aria-label={collapsed ? 'Anclar menú' : 'Desanclar menú'}
          >
            {collapsed ? (
              <>
                <Pin className="h-3.5 w-3.5" />
                <span>Anclar</span>
              </>
            ) : (
              <>
                <PinOff className="h-3.5 w-3.5" />
                <span>Desanclar</span>
              </>
            )}
          </button>
        ) : (
          /* Placeholder para mantener altura consistente cuando está colapsada */
          <div className="hidden h-8 lg:block" />
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Botón hamburguesa — solo mobile */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed left-3 z-50 rounded-md border border-slate-200 bg-white p-2 text-slate-600 shadow-sm lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        aria-label="Abrir menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Overlay mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] transform border-r border-slate-200 bg-white transition-transform duration-200 lg:hidden dark:border-slate-700 dark:bg-slate-900 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="absolute right-3 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
          aria-label="Cerrar menu"
        >
          <X className="h-5 w-5" />
        </button>
        {sidebarContent}
      </aside>

      {/* Sidebar desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200 bg-white transition-[width] duration-150 ease-out lg:block dark:border-slate-700 dark:bg-slate-900 ${
          isExpanded ? 'w-60' : 'w-16'
        }`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
