'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NuevosPedidosPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/pedidos?nuevo=1');
  }, [router]);

  return null;
}
