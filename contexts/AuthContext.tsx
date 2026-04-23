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
import type { Empleado } from '@/types/database';
import type { RealtimeChannel } from '@supabase/supabase-js';

type UserRole = 'admin' | 'user' | 'developer' | 'lector' | 'salon' | 'fanzolato';

interface AuthSession {
  role: UserRole;
  name?: string | null;
  username?: string | null;
  employeeId?: string | null;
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
  isAdmin: boolean;
  isDeveloper: boolean;
  isReader: boolean;
  isSalonUser: boolean;
  isFanzolato: boolean;
  userName: string | null;
  username: string | null;
  employeeId: string | null;
  onlineUsers: OnlineUserPresence[];
  onlineCount: number;
  login: (username: string, password: string) => Promise<UserRole | 'turno_cerrado' | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'delicias-admin';
const AUTH_STORAGE_KEY = 'lasdelicias-auth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as AuthSession;
        if (
          stored?.role === 'admin' ||
          stored?.role === 'user' ||
          stored?.role === 'developer' ||
          stored?.role === 'lector' ||
          stored?.role === 'salon' ||
          stored?.role === 'fanzolato'
        ) {
          if (stored.username === 'dgarcias') {
            stored.role = 'developer';
          }
          setSession(stored);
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
    async (username: string, password: string): Promise<UserRole | 'turno_cerrado' | null> => {
      const trimmedUsername = username.trim().toLowerCase();
      const trimmedPassword = password.trim();

      if (!trimmedUsername || !trimmedPassword) return null;

      if (trimmedUsername === ADMIN_USERNAME && trimmedPassword === ADMIN_PASSWORD) {
        const adminSession: AuthSession = { role: 'admin', name: 'Administrador', username: ADMIN_USERNAME };
        setSession(adminSession);
        persistSession(adminSession);
        return 'admin';
      }

      try {
        const { data: empleado, error } = await supabase
          .from('empleados')
          .select('id, nombre, usuario, password_hash, rol')
          .eq('usuario', trimmedUsername)
          .maybeSingle<Pick<Empleado, 'id' | 'nombre' | 'usuario' | 'password_hash' | 'rol'>>();

        if (error || !empleado) return null;

        const passwordOk = await compare(trimmedPassword, empleado.password_hash);
        if (!passwordOk) return null;

        const rolRaw = empleado.rol as string;
        let derivedRole: UserRole =
          rolRaw === 'admin'     ? 'admin'
          : rolRaw === 'developer' ? 'developer'
          : rolRaw === 'lector'    ? 'lector'
          : rolRaw === 'salon'     ? 'salon'
          : rolRaw === 'fanzolato' ? 'fanzolato'
          : 'user';

        if (empleado.usuario === 'dgarcias') derivedRole = 'developer';

        if (derivedRole === 'fanzolato') {
          try {
            const cierreRaw = localStorage.getItem('fanzolato_cierre');
            if (cierreRaw) {
              const cierre = JSON.parse(cierreRaw) as { username: string; fecha: string };
              const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
              if (cierre.username === trimmedUsername && cierre.fecha === hoy) {
                return 'turno_cerrado';
              }
            }
          } catch { /* ignore */ }
        }

        const employeeSession: AuthSession = {
          role: derivedRole,
          name: empleado.nombre,
          username: empleado.usuario,
          employeeId: empleado.id,
        };
        setSession(employeeSession);
        persistSession(employeeSession);
        return derivedRole;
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
        Array<{ username?: string; name?: string; role?: UserRole; online_at?: string }>
      >;

      const users: OnlineUserPresence[] = Object.entries(state).map(([key, metas]) => {
        const latest = metas
          .slice()
          .sort((a, b) => (b.online_at || '').localeCompare(a.online_at || ''))[0] || {};
        return {
          key,
          username: latest.username || key,
          name: latest.name || latest.username || key,
          role:
            latest.role === 'admin' ||
            latest.role === 'developer' ||
            latest.role === 'user' ||
            latest.role === 'lector' ||
            latest.role === 'salon' ||
            latest.role === 'fanzolato'
              ? latest.role
              : 'user',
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

  const isSalonUser  = useMemo(() => session?.role === 'salon',    [session?.role]);
  const isFanzolato  = useMemo(() => session?.role === 'fanzolato', [session?.role]);

  const contextValue = useMemo<AuthContextType>(() => {
    const rawRole = session?.role ?? null;
    const role = session?.username === 'dgarcias' ? 'developer' : rawRole;
    return {
      isAuthenticated: Boolean(session),
      isLoading,
      role,
      isAdmin: role === 'admin' || role === 'developer',
      isDeveloper: role === 'developer',
      isReader: role === 'lector',
      userName: session?.name ?? null,
      username: session?.username ?? null,
      employeeId: session?.employeeId ?? null,
      onlineUsers,
      onlineCount: onlineUsers.length,
      login,
      logout,
      isSalonUser,
      isFanzolato,
    };
  }, [session, isLoading, onlineUsers, login, logout, isFanzolato]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
