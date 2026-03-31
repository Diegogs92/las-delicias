'use client';

import { useEffect, useRef } from 'react';

export function useLockBodyScroll(lock: boolean) {
  const scrollYRef = useRef(0);

  useEffect(() => {
    if (!lock) {
      return;
    }

    const { body } = document;
    scrollYRef.current = window.scrollY;

    const originalOverflow = body.style.overflow;
    const originalOverflowX = body.style.overflowX;

    body.style.overflow = 'hidden';
    body.style.overflowX = 'hidden';

    return () => {
      body.style.overflow = originalOverflow;
      body.style.overflowX = originalOverflowX;
    };
  }, [lock]);
}
