import Link from 'next/link';
import { ArrowRight, Tag } from 'lucide-react';

/**
 * Entrada a Sanguchitos. Es la única pieza "comprometida" de color: café
 * lleno, porque es otra forma de pedir y tiene que invitar, no mezclarse
 * con los chips de sección.
 */
export function BannerSanguchitos({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="tv-press group relative flex min-h-22 items-center gap-4 overflow-hidden rounded-3xl bg-tv-cafe px-5 py-4 text-tv-sobre-cafe transition-colors hover:bg-[color-mix(in_oklab,var(--tv-cafe)_88%,black)]"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-extrabold leading-tight">Pedí sanguchitos para tu evento</span>
          <span className="rounded-full bg-tv-marca px-2 py-0.5 text-xs font-extrabold text-tv-tinta">Nuevo</span>
        </span>
        <span className="mt-0.5 block text-sm text-tv-sobre-cafe/85">De a 8 por variedad. Elegís el pan y lo retirás en el local.</span>
      </span>
      <ArrowRight
        className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </Link>
  );
}

export function BannerPromos({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tv-press flex min-h-16 w-full items-center gap-3 rounded-3xl border border-tv-borde bg-tv-manteca px-4 py-3 text-left transition-colors hover:border-tv-borde-campo"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-tv-accion text-tv-sobre-accion">
        <Tag className="h-5 w-5" strokeWidth={2.25} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-extrabold text-tv-tinta">Promos del día</span>
        <span className="block text-sm text-tv-tinta-2">Precios especiales, solo por hoy.</span>
      </span>
      <span className="inline-flex h-11 items-center gap-1 rounded-full bg-tv-superficie px-4 text-sm font-bold text-tv-accion">
        Ver <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
      </span>
    </button>
  );
}
