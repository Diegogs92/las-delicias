'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Moon, Phone, Sun, User } from 'lucide-react';
import Image from 'next/image';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { CONTACT_EMAIL, WHATSAPP_NUMBER } from '@/components/Footer';

export default function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const router = useRouter();

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    const success = await login(username, password);
    setIsSubmitting(false);

    if (!success) {
      setError('Usuario o contraseña incorrectos');
      setIsShaking(true);
      setPassword('');

      setTimeout(() => setIsShaking(false), 500);
      setTimeout(() => setError(''), 3000);
    } else {
      router.replace('/');
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-light/60 via-white to-primary/15 dark:from-dark-bg dark:via-dark-card dark:to-black px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute right-4 top-4 inline-flex items-center justify-center rounded-full border border-primary/30 bg-white text-primary shadow hover:bg-primary-light/40 dark:border-dark-border dark:bg-dark-card dark:text-yellow-200"
        aria-label="Cambiar tema"
      >
        {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>
      <div className="absolute bottom-4 left-4 text-xs sm:text-sm text-primary-dark/80 dark:text-dark-text/80 space-y-1">
        <p>
          Desarrollado con <span role="img" aria-label="corazon">&hearts;</span> por DGS Solutions.
        </p>
        <div className="flex flex-col gap-1">
          <Link href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-1 hover:underline">
            <Mail className="w-4 h-4" />
            {CONTACT_EMAIL}
          </Link>
          <Link href={`tel:+${WHATSAPP_NUMBER}`} className="flex items-center gap-1 hover:underline">
            <Phone className="w-4 h-4" />
            +{WHATSAPP_NUMBER}
          </Link>
        </div>
        <p className="text-[10px] sm:text-xs text-primary-dark/60 dark:text-dark-text/60 mt-1">
          Todos los derechos reservados © {new Date().getFullYear()}
        </p>
      </div>
      <div className="w-full max-w-md relative">
        <div
          className={`bg-white/95 dark:bg-dark-card/90 rounded-3xl shadow-2xl p-8 transition-all duration-300 border border-primary/15 dark:border-dark-border ${
            isShaking ? 'animate-shake' : 'animate-fade-in'
          }`}
        >
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-4">
              <Image
                src="/logo-las-delicias.svg"
                alt="Las Delicias Logo"
                width={120}
                height={120}
                priority
              />
            </div>
            <h1 className="text-3xl font-extrabold text-primary-dark dark:text-white mb-2">
              Las Delicias
            </h1>
            <p className="text-primary-dark/70 dark:text-dark-text">
              Ingresa tu usuario y contraseña para continuar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-semibold text-primary-dark dark:text-dark-text mb-2"
              >
                Usuario
              </label>
              <div className="relative">
                <User className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-primary/60 dark:text-dark-text/60" />
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-primary/20 bg-white/95 text-primary-dark shadow-inner focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-dark-border dark:bg-dark-bg/80 dark:text-white transition-all duration-200"
                  placeholder="Ingresa tu usuario"
                  autoFocus
                  required
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-semibold text-primary-dark dark:text-dark-text mb-2"
              >
                Contraseña
              </label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-primary/20 bg-white/95 text-primary-dark shadow-inner focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-dark-border dark:bg-dark-bg/80 dark:text-white transition-all duration-200"
                placeholder="Ingresa tu contraseña"
                required
              />
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-4 rounded-xl transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] shadow-lg flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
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
