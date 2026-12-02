import type { Metadata } from 'next';
import localFont from 'next/font/local';
import ForceLightTheme from '@/components/tienda-virtual/ForceLightTheme';

// Allo (Josh Puckett, SIL OFL 1.1): Inter redondeada, solo para la tienda.
// next/font la precarga y le da un nombre propio; la tienda la toma por
// `--font-allo` (ver tienda.css).
const allo = localFont({
  src: [
    { path: '../../public/fonts/allo/Allo-Regular.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/allo/Allo-Medium.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/allo/Allo-SemiBold.woff2', weight: '600', style: 'normal' },
    { path: '../../public/fonts/allo/Allo-Bold.woff2', weight: '700', style: 'normal' },
    { path: '../../public/fonts/allo/Allo-ExtraBold.woff2', weight: '800', style: 'normal' },
  ],
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const metadata: Metadata = {
  title: 'Las Delicias - Tienda Virtual',
  description: 'Pedí tus sandwiches y productos de Las Delicias desde tu casa.',
};

export default function TiendaVirtualLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* El panel corre con una escala tipográfica agrandada (`--fs-*` en
          globals.css). La tienda pública queda en la escala original: se
          resetea en `:root` y no en el contenedor porque los modales de la
          tienda se montan por portal, fuera de `.tienda-virtual-canvas`.
          El bloque solo existe mientras esta ruta está montada. */}
      <style>{`
        html, body { overflow-x: hidden; max-width: 100vw; }
        html { font-size: 16px !important; }
        :root {
          --font-allo: ${allo.style.fontFamily};
          --fs-xs: 0.75rem;
          --fs-sm: 0.875rem;
          --fs-base: 1rem;
          --fs-lg: 1.125rem;
          --fs-xl: 1.25rem;
          --fs-2xl: 1.5rem;
          --fs-3xl: 1.875rem;
          --fs-4xl: 2.25rem;
        }
      `}</style>
      <ForceLightTheme />
      <div className="tienda tienda-virtual-canvas min-h-screen" style={{ overflowX: 'hidden', maxWidth: '100vw' }}>
        {children}
      </div>
    </>
  );
}
