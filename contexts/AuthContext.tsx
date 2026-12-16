'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { migrateRole, type SesionUsuario, type Sucursal, type UserRole } from '@/lib/auth/roles';
import { CLAVE_AVISO_SESION_VENCIDA, EVENTO_SESION_VENCIDA } from '@/lib/auth/sesionCliente';

export type { Sucursal, UserRole } from '@/lib/auth/roles';

type AuthSession = SesionUsuario;

export interface OnlineUserPresence {
  key: string;
  username: string;
  name: string;
  role: UserRole;
  onlineAt: string;
  connections: number;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  role: UserRole | null;
  /** admin o developer */
  isAdmin: boolean;
  isDeveloper: boolean;
  /** rol estudio: solo lectura en empleados, contabilidad y reportes */
  isEstudio: boolean;
  /** rol empleado: acceso operativo general (sin asistencias/contabilidad/estadísticas/tienda virtual) */
  isEmpleado: boolean;
  /** rol tienda_virtual: solo accede a /tienda-virtual-config */
  isTiendaVirtual: boolean;
  /** rol stock: solo accede a /stock */
  isStock: boolean;
  /** rol sanguchitos: solo accede a /pedidos (Sanguchitos) */
  isSanguchitos: boolean;
  sucursal: Sucursal;
  userName: string | null;
  username: string | null;
  employeeId: string | null;
  onlineUsers: OnlineUserPresence[];
  onlineCount: number;
  login: (username: string, password: string) => Promise<{ role: UserRole; sucursal?: Sucursal } | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// La sesion real es una cookie httpOnly firmada por el servidor (/api/auth/*).
// localStorage solo guarda una copia para pintar la UI sin esperar la red.
const AUTH_STORAGE_KEY = 'lasdelicias-auth';

function normalizarSesion(stored: AuthSession & { role: string }): AuthSession {
  return { ...stored, role: stored.username === 'dgarcias' ? 'developer' : migrateRole(stored.role) };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);

  const persistSession = useCallback((value: AuthSession | null) => {
    if (value) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    let stored: AuthSession | null = null;
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession & { role: string };
        if (parsed?.role) {
          stored = normalizarSesion(parsed);
          setSession(stored);
        }
      }
    } catch (error) {
      console.warn('No se pudo restaurar la sesión guardada', error);
    } finally {
      setIsLoading(false);
    }

    if (!stored) return;
    // La copia local no alcanza: se confirma contra la cookie del servidor. Si
    // no hay cookie (sesiones previas al login en servidor) o vencio, se pide
    // ingresar de nuevo. Un error de red no cierra la sesion.
    let cancelado = false;
    void (async () => {
      try {
        const res = await fetch('/api/auth/sesion', { cache: 'no-store', credentials: 'same-origin' });
        if (cancelado) return;
        if (res.status === 401) {
          sessionStorage.setItem(CLAVE_AVISO_SESION_VENCIDA, '1');
          setSession(null);
          persistSession(null);
          return;
        }
        const json = await res.json().catch(() => null);
        if (res.ok && json?.ok && json.session?.role && !cancelado) {
          const servidor = normalizarSesion(json.session);
          setSession(servidor);
          persistSession(servidor);
        }
      } catch {
        /* sin red: se conserva la sesion local */
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [persistSession]);

  const login = useCallback(
    async (username: string, password: string): Promise<{ role: UserRole; sucursal?: Sucursal } | null> => {
      if (!username.trim() || !password.trim()) return null;

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username, password }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok || !json.session?.role) return null;

        const nueva = normalizarSesion(json.session);
        sessionStorage.removeItem(CLAVE_AVISO_SESION_VENCIDA);
        setSession(nueva);
        persistSession(nueva);
        return { role: nueva.role, sucursal: nueva.sucursal ?? null };
      } catch (error) {
        console.error('Error verificando credenciales', error);
        return null;
      }
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    setSession(null);
    persistSession(null);
    void fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
  }, [persistSession]);

  // Una ruta protegida respondio 401: la cookie vencio. Se cierra la sesion
  // local y el login muestra el aviso.
  useEffect(() => {
    const alVencer = () => {
      if (!localStorage.getItem(AUTH_STORAGE_KEY)) return;
      sessionStorage.setItem(CLAVE_AVISO_SESION_VENCIDA, '1');
      logout();
    };
    window.addEventListener(EVENTO_SESION_VENCIDA, alVencer);
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, alVencer);
  }, [logout]);

  useEffect(() => {
    if (!session) {
      setOnlineUsers([]);
      return;
    }

    const presenceKey = session.employeeId || session.username || `anon-${Date.now()}`;
    const channel: RealtimeChannel = supabase.channel('lasdelicias-online-users', {
      config: { presence: { key: presenceKey } },
    });

    const syncPresence = () => {
      const state = channel.presenceState() as Record<
        string,
        Array<{ username?: string; name?: string; role?: string; online_at?: string }>
      >;

      const users: OnlineUserPresence[] = Object.entries(state).map(([key, metas]) => {
        const latest = metas
          .slice()
          .sort((a, b) => (b.online_at || '').localeCompare(a.online_at || ''))[0] || {};
        return {
          key,
          username: latest.username || key,
          name: latest.name || latest.username || key,
          role: migrateRole(latest.role ?? ''),
          onlineAt: latest.online_at || '',
          connections: metas.length,
        };
      });

      users.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      setOnlineUsers(users);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            username: session.username || presenceKey,
            name: session.name || session.username || 'Usuario',
            role: session.role,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      void channel.untrack();
      void supabase.removeChannel(channel);
    };
  }, [session]);

  const contextValue = useMemo<AuthContextType>(() => {
    const rawRole = session?.role ?? null;
    const role = session?.username === 'dgarcias' ? 'developer' : rawRole;
    return {
      isAuthenticated: Boolean(session),
      isLoading,
      role,
      isAdmin: role === 'admin' || role === 'developer',
      isDeveloper: role === 'developer',
      isEstudio: role === 'estudio',
      isEmpleado: role === 'empleado',
      isTiendaVirtual: role === 'tienda_virtual',
      isStock: role === 'stock',
      isSanguchitos: role === 'sanguchitos',
      sucursal: session?.sucursal ?? null,
      userName: session?.name ?? null,
      username: session?.username ?? null,
      employeeId: session?.employeeId ?? null,
      onlineUsers,
      onlineCount: onlineUsers.length,
      login,
      logout,
    };
  }, [session, isLoading, onlineUsers, login, logout]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
