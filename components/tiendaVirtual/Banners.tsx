import Link from 'next/link';
import { ArrowRight, Tag } from 'lucide-react';

/**
 * Entrada a Sanguchitos. Es otra forma de pedir y tiene que invitar, no
 * mezclarse con los chips de sección: degradé damasco con un brillo que lo
 * cruza cada tanto y la etiqueta "Nuevo" latiendo (ver tienda.css).
 */
export function BannerSanguchitos({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="tv-banner-sanguchitos tv-press group relative flex min-h-22 items-center gap-4 overflow-hidden rounded-3xl px-5 py-4"
    >
      <span className="relative min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-extrabold leading-tight">Pedí sanguchitos para tu evento</span>
          <span className="tv-latido-nuevo rounded-full bg-tv-superficie px-2 py-0.5 text-xs font-extrabold text-tv-cafe">
            Nuevo
          </span>
        </span>
        <span className="mt-0.5 block text-sm opacity-80">De a 8 por variedad. Elegís el pan y lo retirás en el local.</span>
      </span>
      <ArrowRight
        className="relative h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </Link>
  );
}

/** Promos del día: degradé coral pastel y la etiqueta de precio que se balancea. */
export function BannerPromos({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tv-banner-promos tv-press group relative flex min-h-16 w-full items-center gap-3 overflow-hidden rounded-3xl px-4 py-3 text-left"
    >
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-tv-superficie text-tv-promo">
        <Tag className="tv-balanceo h-5 w-5" strokeWidth={2.25} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-base font-extrabold">Promos del día</span>
        <span className="block text-sm opacity-80">Precios especiales, solo por hoy.</span>
      </span>
      <span className="relative inline-flex h-11 items-center gap-1 rounded-full bg-tv-superficie px-4 text-sm font-bold text-tv-promo transition-colors group-hover:bg-tv-superficie/85">
        Ver <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2.5} />
      </span>
    </button>
  );
}
