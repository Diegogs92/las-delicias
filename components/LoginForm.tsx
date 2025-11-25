'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Moon, Send, Sun, User, X } from 'lucide-react';
import Image from 'next/image';
import type { Database } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/lib/supabase';

const COMENTARIOS_TABLE = 'comentarios' as const;

export default function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSendingComment, setIsSendingComment] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null);
  const { login, userName, username: authUsername } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const router = useRouter();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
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

  const showToast = (message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    setTimeout(() => setToast(null), 2500);
  };

  const openCommentForm = () => {
    setCommentError('');
    setCommentOpen(true);
  };

  const closeCommentForm = () => {
    setCommentError('');
    setCommentOpen(false);
  };

  const handleCommentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedMessage = commentText.trim();
    if (!trimmedMessage) return;

    setCommentError('');
    setIsSendingComment(true);
    const senderName = userName?.trim() || authUsername?.trim() || 'Usuario Las Delicias';
    const senderUsername = authUsername?.trim() || null;

    try {
      const payload: Database['public']['Tables'][typeof COMENTARIOS_TABLE]['Insert'] = {
        mensaje: trimmedMessage,
        autor_nombre: senderName || null,
        autor_usuario: senderUsername,
      };
      // Cast necesario porque el tipado generado de Supabase no detecta la tabla nueva en tiempo de build
      const { error } = await supabase.from(COMENTARIOS_TABLE as any).insert(payload as any);

      if (error) {
        throw error;
      }

      closeCommentForm();
      setCommentText('');
      showToast('Gracias por tu comentario', 'success');
    } catch (error) {
      console.error('Error enviando comentario:', error);
      setCommentError('No pudimos guardar tu comentario. Intenta nuevamente.');
      showToast('No pudimos guardar tu comentario', 'error');
    } finally {
      setIsSendingComment(false);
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
        <button
          type="button"
          onClick={openCommentForm}
          className="inline-flex items-center gap-2 rounded-full border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary-dark transition hover:bg-primary-light/50 dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-hover/70"
        >
          <Send className="w-4 h-4" />
          Enviar comentario
        </button>
        <p className="text-[10px] sm:text-xs text-primary-dark/60 dark:text-dark-text/60 mt-1">
          Todos los derechos reservados (c) {new Date().getFullYear()}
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

      {commentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <button
            type="button"
            aria-label="Cerrar comentario"
            onClick={closeCommentForm}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
          />
          <div className="relative w-full max-w-md rounded-2xl border border-primary/10 bg-white p-5 text-primary-dark shadow-2xl dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
            <div className="mb-3 flex items-center justify-between text-sm font-semibold">
              <span>Comparte tu comentario</span>
              <button
                onClick={closeCommentForm}
                className="rounded-full p-1 text-primary-dark/70 transition hover:bg-primary/10 hover:text-primary dark:text-dark-text/70 dark:hover:bg-dark-hover dark:hover:text-dark-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCommentSubmit} className="space-y-3">
              <textarea
                name="message"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Escribe tu comentario..."
                className="h-28 w-full resize-none rounded-lg border border-primary/15 bg-primary-light/60 px-3 py-2 text-sm text-primary-dark placeholder-primary-dark/60 focus:border-primary/40 focus:outline-none dark:border-dark-border dark:bg-dark-hover dark:text-dark-text dark:placeholder-dark-text-secondary"
                required
              />
              {commentError && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                  {commentError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeCommentForm}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-primary-dark/70 transition hover:bg-primary/10 dark:text-dark-text/80 dark:hover:bg-dark-hover"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSendingComment || !commentText.trim()}
                  className="flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70 dark:bg-primary dark:text-dark-card dark:hover:bg-primary/90"
                >
                  {isSendingComment ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Enviando
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Enviar
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div
            className={`rounded-full px-4 py-2 text-xs font-semibold text-white backdrop-blur ${
              toast.variant === 'success' ? 'bg-white/20' : 'bg-red-400/70'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
