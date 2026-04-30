'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import { compare } from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type UserRole = 'admin' | 'developer' | 'empleado' | 'estudio' | 'tienda_virtual' | 'stock';
export type Sucursal = 'CC' | 'YB' | 'ambas' | null;

interface AuthSession {
  role: UserRole;
  name?: string | null;
  username?: string | null;
  employeeId?: string | null;
  sucursal?: Sucursal;
}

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

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'delicias-admin';
const AUTH_STORAGE_KEY = 'lasdelicias-auth';

const VALID_ROLES: UserRole[] = ['admin', 'developer', 'empleado', 'estudio', 'tienda_virtual', 'stock'];

/** Convierte roles viejos (almacenados en localStorage) al nuevo sistema */
function migrateRole(raw: string): UserRole {
  switch (raw) {
    case 'user':      return 'empleado';
    case 'lector':    return 'estudio';
    case 'salon':     return 'tienda_virtual';
    case 'fanzolato': return 'empleado';
    default:
      return VALID_ROLES.includes(raw as UserRole) ? (raw as UserRole) : 'empleado';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as AuthSession & { role: string };
        if (stored?.role) {
          stored.role = stored.username === 'dgarcias' ? 'developer' : migrateRole(stored.role);
          setSession(stored as AuthSession);
        }
      }
    } catch (error) {
      console.warn('No se pudo restaurar la sesión guardada', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const persistSession = useCallback((value: AuthSession | null) => {
    if (value) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<{ role: UserRole; sucursal?: Sucursal } | null> => {
      const trimmedUsername = username.trim().toLowerCase();
      const trimmedPassword = password.trim();

      if (!trimmedUsername || !trimmedPassword) return null;

      if (trimmedUsername === ADMIN_USERNAME && trimmedPassword === ADMIN_PASSWORD) {
        const adminSession: AuthSession = { role: 'admin', name: 'Administrador', username: ADMIN_USERNAME };
        setSession(adminSession);
        persistSession(adminSession);
        return { role: 'admin' };
      }

      try {
        const { data: empleado, error } = await (supabase as any)
          .from('empleados')
          .select('id, nombre, usuario, password_hash, rol, sucursal')
          .eq('usuario', trimmedUsername)
          .maybeSingle();

        if (error || !empleado) return null;

        const passwordOk = await compare(trimmedPassword, empleado.password_hash);
        if (!passwordOk) return null;

        let derivedRole: UserRole = trimmedUsername === 'dgarcias'
          ? 'developer'
          : migrateRole(empleado.rol as string ?? '');

        const sucursal = (empleado.sucursal as Sucursal) ?? null;
        const employeeSession: AuthSession = {
          role: derivedRole,
          name: empleado.nombre,
          username: empleado.usuario,
          employeeId: empleado.id,
          sucursal,
        };
        setSession(employeeSession);
        persistSession(employeeSession);
        return { role: derivedRole, sucursal };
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
  }, [persistSession]);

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
