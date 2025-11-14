'use client';

import Link from 'next/link';
import { Mail, MessageCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';

export const CONTACT_EMAIL = 'dgarciasantillan@gmail.com';
export const WHATSAPP_NUMBER = '543815151163';
const VISTAS_SIN_CHROME = new Set(['tablet', 'tv']);

export default function Footer() {
  const searchParams = useSearchParams();
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  if (vistaActual && VISTAS_SIN_CHROME.has(vistaActual)) {
    return null;
  }

  return (
    <footer className="mt-10 border-t border-primary/10 bg-primary/85 text-white dark:border-dark-border/50 dark:bg-dark-card/90">
      <div className="container mx-auto flex max-w-7xl flex-col gap-3 px-4 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-2.5 lg:px-8">
        <div className="flex w-full flex-col items-center gap-2 text-base font-semibold sm:w-1/3 sm:items-start">
          <p className="text-white">
            Creado con <span aria-label="Corazón" role="img">❤️</span> por DGS Solutions
          </p>
        </div>

        <div className="w-full text-center text-xs text-white/70 sm:w-1/3">
          <p>Todos los derechos reservados © {new Date().getFullYear()}</p>
        </div>

        <div className="flex w-full flex-col items-center gap-1 text-xs text-white/85 sm:w-1/3 sm:items-end">
          <Link
            href={`mailto:${CONTACT_EMAIL}`}
            className="flex items-center gap-2 transition-colors hover:text-white"
          >
            <Mail className="h-4 w-4" />
            {CONTACT_EMAIL}
          </Link>
          <Link
            href={`https://wa.me/${WHATSAPP_NUMBER}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 transition-colors hover:text-white"
          >
            <MessageCircle className="h-4 w-4" />
            +54 381 515 1163
          </Link>
        </div>
      </div>
    </footer>
  );
}
