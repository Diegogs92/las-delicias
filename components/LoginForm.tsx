'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Moon, Sun, User } from 'lucide-react';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { getSeasonalLogo } from '@/lib/seasonalAssets';
import { CLAVE_AVISO_SESION_VENCIDA, MENSAJE_SESION_VENCIDA } from '@/lib/auth/sesionCliente';

export default function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [sesionVencida, setSesionVencida] = useState(false);
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const router = useRouter();

  // Lo deja el AuthContext cuando el servidor rechaza la sesion (vencida o
  // anterior al login en servidor). Se lee al montar para no romper la hidratacion.
  useEffect(() => {
    if (sessionStorage.getItem(CLAVE_AVISO_SESION_VENCIDA)) {
      sessionStorage.removeItem(CLAVE_AVISO_SESION_VENCIDA);
      setSesionVencida(true);
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setSesionVencida(false);
    const result = await login(username, password);
    setIsSubmitting(false);

    if (!result) {
      setError('Usuario o contraseña incorrectos');
      setIsShaking(true);
      setPassword('');
      setTimeout(() => setIsShaking(false), 500);
      setTimeout(() => setError(''), 3000);
    } else {
      const { role, sucursal } = result;
      router.replace(
        role === 'tienda_virtual' ? '/tienda-virtual-config' :
        role === 'stock'          ? '/stock' :
        role === 'sanguchitos'    ? '/pedidos' :
        role === 'estudio'        ? '/contabilidad' :
        sucursal === 'YB'         ? '/fanzolato' :
        '/admin'
      );
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-transparent px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute right-4 top-4 inline-flex items-center justify-center rounded-full border border-brand/30 bg-white text-brand shadow hover:bg-brand-light/40 dark:border-dark-border dark:bg-dark-card dark:text-yellow-200"
        aria-label="Cambiar tema"
      >
        {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>
      <div className="absolute bottom-4 left-4 text-xs sm:text-sm text-brand-dark/80 dark:text-dark-text/80 space-y-1">
        <p className="text-inherit">
          Desarrollado por DGS Solutions.
        </p>
        <p className="text-[10px] sm:text-xs text-brand-dark/60 dark:text-dark-text/60 mt-1">
          Todos los derechos reservados (c) {new Date().getFullYear()}
        </p>
      </div>
      <div className="w-full max-w-md relative">
        <div
          className={`bg-white/95 dark:bg-dark-card/90 rounded-lg shadow-xl p-8 transition-all duration-300 border border-brand/15 dark:border-dark-border ${
            isShaking ? 'animate-shake' : 'animate-fade-in'
          }`}
        >
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-4">
              <Image
                src={getSeasonalLogo()}
                alt="Logo"
                width={120}
                height={120}
                priority
              />
            </div>
            <p className="text-black dark:text-dark-text">
              Ingresa tu usuario y contraseña para continuar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-semibold text-black dark:text-dark-text mb-2"
              >
                Usuario
              </label>
              <div className="relative">
                <User className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-black/70 dark:text-dark-text/60" />
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-brand/20 bg-white/95 text-black placeholder:text-black/60 shadow-inner focus:border-brand focus:ring-2 focus:ring-brand/40 dark:border-dark-border dark:bg-dark-bg/80 dark:text-white dark:placeholder:text-zinc-400 transition-all duration-200"
                  placeholder="Ingresa tu usuario"
                  autoFocus
                  required
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-semibold text-black dark:text-dark-text mb-2"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full px-4 pr-12 py-3 rounded-xl border border-brand/20 bg-white/95 text-black placeholder:text-black/60 shadow-inner focus:border-brand focus:ring-2 focus:ring-brand/40 dark:border-dark-border dark:bg-dark-bg/80 dark:text-white dark:placeholder:text-zinc-400 transition-all duration-200"
                  placeholder="Ingresa tu contraseña"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition-colors hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {sesionVencida && !error && (
              <div role="status" className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 px-4 py-3 rounded-xl text-sm">
                {MENSAJE_SESION_VENCIDA}
              </div>
            )}

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary btn-lg w-full flex items-center justify-center gap-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 border-2 border-white/60 border-t-transparent rounded-full animate-spin" />
                  Ingresando...
                </>
              ) : (
                'Ingresar'
              )}
            </button>
          </form>
        </div>
      </div>

      <style jsx>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-10px); }
          20%, 40%, 60%, 80% { transform: translateX(10px); }
        }
        .animate-shake {
          animation: shake 0.5s;
        }
      `}</style>
    </div>
  );
}

