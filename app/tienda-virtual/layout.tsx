import type { Metadata } from 'next';
import ForceLightTheme from '@/components/tienda-virtual/ForceLightTheme';

export const metadata: Metadata = {
  title: 'Las Delicias - Tienda Virtual',
  description: 'Pedí tus sandwiches y productos de Las Delicias desde tu casa.',
};

export default function TiendaVirtualLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* `overflow-x: clip` y NO `hidden`. Por spec, si un eje del overflow no es
          `visible` el otro se computa a `auto`: con `hidden` estos elementos se
          vuelven contenedores de scroll, y cualquier `position: sticky` adentro
          se ancla a ellos en vez de al viewport. Como no scrollean (scrollea el
          body), el sticky se va hacia arriba y parece que no funciona.
          `clip` recorta igual el desborde horizontal sin crear scroll container. */}
      <style>{`html, body { overflow-x: clip; max-width: 100vw; } html { font-size: 15.5px !important; }`}</style>
      <ForceLightTheme />
      <div className="tienda-virtual-canvas min-h-screen" style={{ overflowX: 'clip', maxWidth: '100vw' }}>
        {children}
      </div>
    </>
  );
}
