'use client';

import Link from 'next/link';
import { Mail, MessageCircle } from 'lucide-react';

export const CONTACT_EMAIL = 'dgarciasantillan@gmail.com';
export const WHATSAPP_NUMBER = '543815151163';

export default function Footer() {
  return (
    <footer className="mt-8 border-t border-primary/15 bg-primary/90 text-white dark:border-dark-border/60 dark:bg-dark-card/95">
      <div className="container mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-3 text-sm sm:flex-row sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-2 text-base font-semibold sm:flex-row">
          <span role="img" aria-label="Robot developer" className="text-2xl">🤖</span>
          <p className="text-white">
            Creado con <span role="img" aria-label="Corazón">❤️</span> por DGS Solutions
          </p>
        </div>

        <div className="flex flex-col items-center gap-1 text-xs text-white/85 sm:items-end">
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
