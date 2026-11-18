'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  DollarSign,
  Home,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Pin,
  PinOff,
  Receipt,
  Repeat,
  Sandwich,
  Settings,
  Store,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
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
  subItem?: boolean;
};

type NavGroup = {
  title?: string;
  items: NavItem[];
};

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isAuthenticated, isAdmin, isDeveloper, isEstudio, isEmpleado, isTiendaVirtual, isStock, sucursal, logout: authLogout, userName, username } = useAuth();

  // collapsed = true → sidebar en modo rail (hover para expandir)
  // collapsed = false → sidebar anclada/pinned (siempre expandida)
  const { isDark, toggleTheme } = useTheme();
  const displayName = userName || username || 'Operador';
  const logout = authLogout;

  const [collapsed, setCollapsed] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sidebar visualmente expandida cuando: anclada O con hover
  const isExpanded = !collapsed || hovered;

  const isPublicStoreRoute =
    pathname === '/tienda-virtual' ||
    Boolean(pathname?.startsWith('/tienda-virtual/')) ||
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
  const veFanzolato = isAdmin || isDeveloper || isEstudio || (isEmpleado && sucursal !== 'CC');

  const navGroups: NavGroup[] = [
    {
      items: [
        { href: '/admin',               label: 'Inicio',          icon: Home,       enabled: !isEstudio && !esYB },
        { href: '/pedidos',             label: 'Sanguchitos',     icon: Sandwich,   enabled: esOperativo || esYB },
        { href: '/reventa',             label: 'Reventa',         icon: Repeat,     enabled: esOperativo },
        { href: '/fanzolato',           label: 'Fanzolato',       icon: MapPin,     enabled: veFanzolato },
        { href: '/stock',               label: 'Stock',           icon: Package,    enabled: esOperativo },
        { href: '/despacho',            label: 'Despacho',        icon: Receipt,    enabled: isAdmin || isDeveloper },
        { href: '/tienda-virtual-config', label: 'Tienda virtual', icon: Store,     enabled: isAdmin || isDeveloper },
        { href: '/asistencias',         label: 'Empleados',       icon: Users,      enabled: isAdmin || isDeveloper || isEstudio },
        { href: '/contabilidad',        label: 'Contabilidad',    icon: DollarSign, enabled: veContabilidad },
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
        className={`group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
          item.subItem && isExpanded ? 'ml-6 py-1.5 text-xs' : ''
        } ${
          // El token `brand` ya cambia solo en dark: no hacen falta variantes
          // `dark:` con ámbar hardcodeado.
          active
            ? 'bg-brand/10 font-semibold text-brand'
            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
        }`}
      >
        <Icon
          className={`size-4.5 shrink-0 ${active ? 'text-brand' : 'text-muted-foreground'}`}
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
      <div className="flex h-14 items-center gap-3 border-b border-border px-4">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <Image src={getSeasonalLogo()} alt="Las Delicias" width={28} height={28} className="h-7 w-7 shrink-0" />
          {isExpanded && (
            <p className="truncate text-sm font-bold text-foreground">Las Delicias</p>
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
                <p className="mb-2 px-3 text-[10px] font-semibold text-muted-foreground">
                  {group.title}
                </p>
              )}
              {gi > 0 && !isExpanded && <div className="mb-3 border-t border-border" />}
              <div className="space-y-0.5">{visibleItems.map(renderNavItem)}</div>
            </div>
          );
        })}
      </nav>

      {/* Widgets lista de espera / listos */}
      {!isEstudio && isExpanded && (
        <div className="border-t border-border px-3 py-3">
          <div className="space-y-2">
            <ListaEsperaGlobal />
            <ListosFloatingCard />
          </div>
        </div>
      )}
      {!isEstudio && !isExpanded && (
        <div className="border-t border-border px-2 py-3">
          <div className="flex justify-center">
            <ListaEsperaGlobal compact />
          </div>
        </div>
      )}

      {/* Usuario */}
      <div className="border-t border-border">
        {isExpanded ? (
          <div className="flex items-center gap-2 px-3 py-2.5">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <span className="flex-1 truncate text-sm font-medium text-foreground">{displayName}</span>
            {/* Sin morph: Sun tiene 9 subpaths y Moon 1 — incongruentes.
                Ver la regla 2 en `morph-icon.tsx`. Cambio directo. */}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDark ? <Sun /> : <Moon />}
            </Button>
            {/* Cerrar sesión es destructivo: hover rojo, igual que borrar. */}
            <Button
              type="button"
              variant="ghost-destructive"
              size="icon-sm"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 py-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDark ? <Sun /> : <Moon />}
            </Button>
            <Button
              type="button"
              variant="ghost-destructive"
              size="icon-sm"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut />
            </Button>
          </div>
        )}
      </div>

      {/* Botón pin — solo en desktop, visible cuando expandida */}
      <div className="border-t border-border p-2">
        {isExpanded ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden w-full text-muted-foreground lg:inline-flex"
            aria-label={collapsed ? 'Anclar menú' : 'Desanclar menú'}
          >
            {collapsed ? <Pin /> : <PinOff />}
            <span>{collapsed ? 'Anclar' : 'Desanclar'}</span>
          </Button>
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
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => setMobileOpen(true)}
        className="fixed left-3 z-50 shadow-card lg:hidden"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        aria-label="Abrir menu"
      >
        <Menu />
      </Button>

      {/* Overlay mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-foreground/40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-65 transform border-r border-border bg-card transition-transform lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setMobileOpen(false)}
          className="absolute right-3"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
          aria-label="Cerrar menu"
        >
          <X />
        </Button>
        {sidebarContent}
      </aside>

      {/* Sidebar desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-card transition-[width] lg:block ${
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
