'use client';

import { FormEvent, useState } from 'react';
import { Heart, Loader2, Send, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { Database } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

export const CONTACT_EMAIL = 'dgarciasantillan@gmail.com';
export const WHATSAPP_NUMBER = '543815151163';
const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);
const COMENTARIOS_TABLE = 'comentarios' as const;

export default function Footer() {
  const searchParams = useSearchParams();
  const { userName, username } = useAuth();
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) {
    return null;
  }

  const showToast = (message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    setTimeout(() => setToast(null), 2500);
  };

  const openCommentForm = () => {
    setErrorMessage('');
    setCommentOpen(true);
  };

  const closeCommentForm = () => {
    setErrorMessage('');
    setCommentOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedMessage = commentText.trim();
    if (!trimmedMessage) return;

    setErrorMessage('');
    setIsSending(true);
    const senderName = userName?.trim() || username?.trim() || 'Usuario Las Delicias';
    const senderUsername = username?.trim() || null;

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
      setErrorMessage('No pudimos guardar tu comentario. Intenta nuevamente o contactanos por mail/WhatsApp.');
      showToast('No pudimos guardar tu comentario', 'error');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <footer className="mt-10 border-t border-primary-darker/70 bg-white text-primary-dark dark:border-dark-border dark:bg-dark-card dark:text-white">
      <div className="container relative mx-auto flex max-w-screen-2xl flex-col gap-4 px-4 py-5 text-base sm:px-6 lg:px-8">
        <div className="grid gap-3 text-center sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <div className="flex justify-center sm:justify-start">
            <button
              onClick={openCommentForm}
              className="w-full max-w-xs rounded-full border border-primary/30 px-4 py-2 text-sm font-semibold text-primary-dark transition-colors hover:border-primary hover:bg-primary/10 dark:border-white/30 dark:text-white dark:hover:border-white sm:w-auto"
            >
              Deja tu comentario
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 text-base text-primary-dark dark:text-white">
            <span>Creado con</span>
            <Heart className="h-4 w-4 text-red-500" />
            <span>por</span>
            <span className="font-semibold">DGS Solutions</span>
          </div>

          <div className="hidden sm:block" />
        </div>

        <div className="text-center text-sm text-primary-dark/70 dark:text-white/70">
          <p>Todos los derechos reservados (c) {new Date().getFullYear()}</p>
        </div>

        {commentOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <button
              type="button"
              aria-label="Cerrar comentario"
              onClick={closeCommentForm}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
            />
            <div className="relative w-full max-w-md rounded-2xl border border-primary/10 bg-white p-6 text-primary-dark shadow-xl dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
              <div className="mb-3 flex items-center justify-between text-base font-semibold">
                <span>Comparte tu comentario</span>
                <button
                  onClick={closeCommentForm}
                  className="rounded-full p-1 text-primary-dark/70 transition hover:bg-primary/10 hover:text-primary dark:text-dark-text/70 dark:hover:bg-dark-hover dark:hover:text-dark-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3">
                <textarea
                  name="message"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Escribe tu comentario..."
                  className="h-28 w-full resize-none rounded-lg border border-primary/15 bg-primary-light/60 px-3 py-2 text-base text-primary-dark placeholder-primary-dark/60 focus:border-primary/40 focus:outline-none dark:border-dark-border dark:bg-dark-hover dark:text-dark-text dark:placeholder-dark-text-secondary"
                  required
                />
                {errorMessage && (
                  <p className="text-sm font-semibold text-red-600 dark:text-red-300">
                    {errorMessage}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeCommentForm}
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-primary-dark/70 transition hover:bg-primary/10 hover:text-primary-dark dark:text-white/80 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSending || !commentText.trim()}
                    className="flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70 dark:bg-primary dark:text-dark-card dark:hover:bg-primary/90"
                  >
                    {isSending ? (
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
              className={`rounded-full px-4 py-2 text-sm font-semibold text-white backdrop-blur ${
                toast.variant === 'success' ? 'bg-primary/70' : 'bg-red-500/80'
              }`}
            >
              {toast.message}
            </div>
          </div>
        )}
      </div>
    </footer>
  );
}
