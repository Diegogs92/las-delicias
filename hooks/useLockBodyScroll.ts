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
    const originalPosition = body.style.position;
    const originalTop = body.style.top;
    const originalWidth = body.style.width;

    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollYRef.current}px`;
    body.style.width = '100%';

    return () => {
      body.style.overflow = originalOverflow;
      body.style.position = originalPosition;
      body.style.top = originalTop;
      body.style.width = originalWidth;
      window.scrollTo(0, scrollYRef.current);
    };
  }, [lock]);
}
