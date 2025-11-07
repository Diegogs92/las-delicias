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
    <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-red-50 to-pink-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 px-4">
      <div className="absolute bottom-4 left-4 text-xs sm:text-sm text-primary-dark/90 dark:text-dark-text/80 space-y-1">
        <p>
          Desarrollado con <span role="img" aria-label="corazón">❤️</span> por DGS Solutions.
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
      </div>
      <div className="w-full max-w-md relative">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute right-4 top-4 inline-flex items-center justify-center rounded-full border border-orange-200 bg-white text-orange-600 shadow hover:bg-orange-50 dark:border-gray-600 dark:bg-gray-700 dark:text-yellow-300"
          aria-label="Cambiar tema"
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
        <div
          className={`bg-white/95 dark:bg-gray-800/90 backdrop-blur-lg rounded-2xl shadow-2xl p-8 transition-all duration-300 border border-orange-100 dark:border-gray-700 ${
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
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
              Las Delicias
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Ingresá tu usuario y contraseña para continuar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
              >
                Usuario
              </label>
              <div className="relative">
                <User className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent dark:bg-gray-700 dark:text-white transition-all duration-200"
                  placeholder="Ej: admin o usuario"
                  autoFocus
                  required
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
              >
                Contraseña
              </label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent dark:bg-gray-700 dark:text-white transition-all duración-200"
                placeholder="Ingresá tu contraseña"
                required
              />
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold py-3 px-4 rounded-lg transition-all duración-200 transform hover:scale-[1.02] active:scale-[0.98] shadow-lg flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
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
