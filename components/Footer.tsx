'use client';

import { FormEvent, useState } from 'react';
import { Heart, Loader2, Send, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export const CONTACT_EMAIL = 'dgarciasantillan@gmail.com';
export const WHATSAPP_NUMBER = '543815151163';
const WEB3FORMS_ACCESS_KEY = '0b45c262-ed40-460d-bc6e-1805be95fd63';
const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

export default function Footer() {
  const searchParams = useSearchParams();
  const { userName, username } = useAuth();
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [thankYouVisible, setThankYouVisible] = useState(false);

  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSending(true);
    const formElement = event.target as HTMLFormElement;
    const formData = new FormData(formElement);
    formData.append('access_key', WEB3FORMS_ACCESS_KEY);
    formData.append('subject', 'Comentario desde Las Delicias');
    const senderName = userName?.trim() || username?.trim() || 'Usuario Las Delicias';
    const senderEmail = CONTACT_EMAIL;
    formData.append('name', senderName);
    formData.append('email', senderEmail);

    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        body: formData,
        headers: { Accept: 'application/json' },
      });
      const data = await response.json();
      if (!data.success) {
        throw new Error('No fue posible enviar el comentario');
      }
      setCommentOpen(false);
      setCommentText('');
      setThankYouVisible(true);
      setTimeout(() => setThankYouVisible(false), 2000);
    } catch (error) {
      console.error('Error enviando comentario:', error);
      setThankYouVisible(true);
      setTimeout(() => setThankYouVisible(false), 2000);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <footer className="mt-10 border-t border-primary/10 bg-primary/85 text-white dark:border-dark-border/50 dark:bg-dark-card/90">
      <div className="container relative mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 text-sm sm:px-6 lg:px-8">
        <div className="relative flex items-center justify-center gap-3">
          <div className="absolute left-0">
            <button
              onClick={() => setCommentOpen(true)}
              className="rounded-full border border-white/30 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/10"
            >
              Deja tu comentario
            </button>
          </div>

          <div className="flex items-center gap-2 text-sm text-white">
            <span>Creado con</span>
            <Heart className="h-4 w-4 text-red-400" />
            <span>por</span>
            <span className="font-semibold text-white">DGS Solutions</span>
          </div>
        </div>

        <div className="text-center text-xs text-white/80">
          <p>Todos los derechos reservados (c) {new Date().getFullYear()}</p>
        </div>

        {commentOpen && (
          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-4 shadow-2xl backdrop-blur">
              <div className="mb-3 flex items-center justify-between text-sm font-semibold text-white">
                <span>Comparte tu comentario</span>
                <button
                  onClick={() => setCommentOpen(false)}
                  className="rounded-full p-1 text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3">
                <input type="hidden" name="from_name" value="Las Delicias" />
                <textarea
                  name="message"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Escribe tu comentario..."
                  className="h-28 w-full resize-none rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/60 focus:border-white/50 focus:outline-none"
                  required
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCommentOpen(false)}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSending || !commentText.trim()}
                    className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-primary transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-70"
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

        {thankYouVisible && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <div className="rounded-full bg-white/20 px-4 py-2 text-xs font-semibold text-white backdrop-blur">
              Gracias por tu comentario
            </div>
          </div>
        )}
      </div>
    </footer>
  );
}
