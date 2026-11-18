'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { LogOut, Moon, Sun, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';

const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

export default function TopRightUserActions() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const { isAuthenticated, isDeveloper, logout, userName, username, onlineCount, onlineUsers } = useAuth();
  const [showOnline, setShowOnline] = useState(false);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const isPublicStoreRoute =
    pathname === '/tienda-virtual' || Boolean(pathname?.startsWith('/tienda-virtual/')) || pathname === '/tienda';
  const isFichajeRoute = pathname === '/fichar';
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) return null;
  if (isPublicStoreRoute) return null;
  if (isFichajeRoute) return null;
  const showUserControls = isAuthenticated && !isPublicStoreRoute;

  const displayName = userName || username || 'Operador';

  return (
    <div className={isPublicStoreRoute ? 'fixed right-4 top-4 z-[120] flex items-center gap-2' : 'flex items-center justify-end gap-2'}>
      {showUserControls && (
        <div className="hidden max-w-[220px] rounded-lg border border-zinc-200 bg-white/95 px-2.5 py-1.5 text-right shadow-sm backdrop-blur md:block dark:border-zinc-700 dark:bg-zinc-900/95">
          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{displayName}</p>
        </div>
      )}

      {showUserControls && isDeveloper && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowOnline((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            title="Usuarios en linea"
          >
            <Users className="h-4 w-4" />
            <span>{onlineCount}</span>
          </button>
          {showOnline && (
            <div className="absolute right-0 mt-1.5 w-64 max-h-56 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
              {onlineUsers.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Sin usuarios conectados.</p>
              ) : (
                <ul className="space-y-1">
                  {onlineUsers.map((user) => (
                    <li key={user.key} className="rounded px-2 py-1 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800">
                      <p className="truncate font-semibold text-zinc-800 dark:text-zinc-200">{user.name}</p>
                      <p className="truncate text-zinc-500 dark:text-zinc-400">@{user.username}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={toggleTheme}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        title={isDark ? 'Modo claro' : 'Modo oscuro'}
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {showUserControls && (
        <button
          type="button"
          onClick={logout}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-sm font-semibold text-red-600 shadow-sm hover:bg-red-50 dark:border-red-900/40 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/30"
          title="Cerrar sesion"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Salir</span>
        </button>
      )}
    </div>
  );
}
