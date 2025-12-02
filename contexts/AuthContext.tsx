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

type UserRole = 'admin' | 'user' | 'developer';

interface AuthSession {
  role: UserRole;
  name?: string | null;
  username?: string | null;
  employeeId?: string | null;
}

interface AuthContextType {
  isAuthenticated: boolean;
  role: UserRole | null;
  isAdmin: boolean;
  isDeveloper: boolean;
  userName: string | null;
  username: string | null;
  employeeId: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'delicias-admin';
const AUTH_STORAGE_KEY = 'lasdelicias-auth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as AuthSession;
        if (stored?.role === 'admin' || stored?.role === 'user' || stored?.role === 'developer') {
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
    async (username: string, password: string): Promise<boolean> => {
      const trimmedUsername = username.trim().toLowerCase();
      const trimmedPassword = password.trim();

      if (!trimmedUsername || !trimmedPassword) {
        return false;
      }

      if (trimmedUsername === ADMIN_USERNAME && trimmedPassword === ADMIN_PASSWORD) {
        const adminSession: AuthSession = {
          role: 'admin',
          name: 'Administrador',
          username: ADMIN_USERNAME,
        };
        setSession(adminSession);
        persistSession(adminSession);
        return true;
      }

      try {
        const { data: empleado, error } = await supabase
          .from('empleados')
          .select('id, nombre, usuario, password_hash, rol')
          .eq('usuario', trimmedUsername)
          .maybeSingle<Pick<Empleado, 'id' | 'nombre' | 'usuario' | 'password_hash' | 'rol'>>();

        if (error || !empleado) {
          return false;
        }

        const passwordOk = await compare(trimmedPassword, empleado.password_hash);
        if (!passwordOk) {
          return false;
        }

        let derivedRole: UserRole =
          empleado.rol === 'admin'
            ? 'admin'
            : empleado.rol === 'developer'
            ? 'developer'
            : 'user';

        // For now, force the special user "dgarcias" to have developer privileges
        if (empleado.usuario === 'dgarcias') {
          derivedRole = 'developer';
        }

        const employeeSession: AuthSession = {
          role: derivedRole,
          name: empleado.nombre,
          username: empleado.usuario,
          employeeId: empleado.id,
        };
        setSession(employeeSession);
        persistSession(employeeSession);
        return true;
      } catch (error) {
        console.error('Error verificando credenciales', error);
        return false;
      }
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    setSession(null);
    persistSession(null);
  }, [persistSession]);

  const contextValue = useMemo<AuthContextType>(() => {
    const rawRole = session?.role ?? null;
    const role = session?.username === 'dgarcias' ? 'developer' : rawRole;
    return {
      isAuthenticated: Boolean(session),
      role,
      isAdmin: role === 'admin' || role === 'developer',
      isDeveloper: role === 'developer',
      userName: session?.name ?? null,
      username: session?.username ?? null,
      employeeId: session?.employeeId ?? null,
      login,
      logout,
    };
  }, [session, login, logout]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-red-50 dark:from-gray-900 dark:to-gray-800">
        <div className="text-center animate-fade-in">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto" />
          <p className="mt-4 text-gray-600 dark:text-gray-400">Cargando...</p>
        </div>
      </div>
    );
  }

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
