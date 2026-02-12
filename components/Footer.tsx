'use client';

import { FormEvent, useState } from 'react';
import { Heart, Loader2, Send, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { Database } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';

export const CONTACT_EMAIL = 'dgarciasantillan@gmail.com';
export const WHATSAPP_NUMBER = '543815151163';
const WEB3FORMS_ACCESS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY;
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

      const response = await fetch('/api/comentarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.error || 'No se pudo enviar el comentario.');
      }

      if (!WEB3FORMS_ACCESS_KEY) {
        throw new Error('Falta configurar Web3Forms.');
      }

      const emailPayload = {
        access_key: WEB3FORMS_ACCESS_KEY,
        subject: 'Nuevo comentario - Las Delicias',
        from_name: senderName,
        name: senderName,
        email: 'no-reply@lasdelicias.app',
        message: trimmedMessage,
        autor_usuario: senderUsername ?? 'N/D',
        page: window.location.href,
      };

      const emailResponse = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(emailPayload),
      });

      if (!emailResponse.ok) {
        throw new Error('No se pudo enviar el email del comentario.');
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
    <footer className="mt-auto border-t border-[var(--color-border)] bg-[var(--color-surface)]/85 text-[var(--color-text-secondary)] backdrop-blur-sm dark:border-dark-border dark:bg-dark-bg/95 dark:text-dark-text-secondary">
      <div className="container relative mx-auto flex max-w-screen-2xl flex-col gap-4 px-4 py-5 text-sm sm:px-6 lg:px-8">
        <div className="grid gap-4 text-center sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <div className="flex justify-center sm:justify-start">
            <button
              onClick={openCommentForm}
              className="group flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-all hover:-translate-y-0.5 hover:border-primary hover:text-primary dark:border-dark-border dark:bg-dark-card dark:hover:border-[#d9a452] dark:hover:text-dark-text"
            >
              <span className="group-hover:underline">Deja tu comentario</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5">
            <span>Creado con</span>
            <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" />
            <span>por</span>
            <a href="https://dgssolutions.com" target="_blank" rel="noopener noreferrer" className="font-bold text-[var(--color-text)] transition-colors hover:text-primary dark:text-dark-text dark:hover:text-[#d9a452]">
              DGS Solutions
            </a>
          </div>

          <div className="flex justify-center text-xs sm:justify-end">
            <p>&copy; {new Date().getFullYear()} Las Delicias</p>
          </div>
        </div>

        {commentOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <button
              type="button"
              aria-label="Cerrar comentario"
              onClick={closeCommentForm}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
            />
            <div className="relative w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-[var(--color-text)] shadow-xl dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
              <div className="mb-3 flex items-center justify-between text-base font-semibold">
                <span>Comparte tu comentario</span>
                <button
                  onClick={closeCommentForm}
                  className="rounded-full p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-dark-text/70 dark:hover:bg-dark-hover dark:hover:text-dark-text"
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
                  className="h-28 w-full resize-none rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-base text-slate-900 placeholder-slate-400 focus:border-primary/40 focus:outline-none dark:border-dark-border dark:bg-dark-hover dark:text-dark-text dark:placeholder-dark-text-secondary"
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
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-white/80 dark:hover:bg-white/10 dark:hover:text-white"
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
          <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex justify-center px-4">
            <div
              className={`rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur ${toast.variant === 'success' ? 'bg-primary/70' : 'bg-red-500/80'}`}
            >
              {toast.message}
            </div>
          </div>
        )}
      </div>
    </footer>
  );
}
