import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Las Delicias - Tienda Virtual',
  description: 'Pedí tus sandwiches y productos de Las Delicias desde tu casa.',
};

export default function TiendaVirtualLayout({ children }: { children: React.ReactNode }) {
  return <div style={{ overflowX: 'hidden', maxWidth: '100vw' }}>{children}</div>;
}
