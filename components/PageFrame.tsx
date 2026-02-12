'use client';

import { useSearchParams } from 'next/navigation';

const VISTAS_SIN_MARCO = new Set(['tablet', 'tv']);

export default function PageFrame({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams();
  const vista = searchParams.get('vista')?.toLowerCase();
  const noFrame = vista ? VISTAS_SIN_MARCO.has(vista) : false;

  if (noFrame) return <>{children}</>;
  return <div className="app-page">{children}</div>;
}
