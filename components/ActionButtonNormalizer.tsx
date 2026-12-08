'use client';

import { useEffect } from 'react';

const ACTION_CLASSES = ['action-btn-edit', 'action-btn-delete', 'action-btn-confirm'];

const classifyElement = (element: Element) => {
  if (!(element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement)) return;

  if (element.dataset.skipNormalize === 'true') return;
  // La tienda pública tiene sus propios botones (`.tv-btn-*`).
  if (element.closest('.tienda')) return;

  element.classList.remove(...ACTION_CLASSES);
  const label = (element.textContent ?? '').trim().toLowerCase();
  if (!label) return;

  if (label.includes('eliminar')) {
    element.classList.add('action-btn-delete');
    return;
  }

  if (label.includes('editar')) {
    element.classList.add('action-btn-edit');
    return;
  }

  if (label.includes('confirmar')) {
    element.classList.add('action-btn-confirm');
  }
};

const normalizeActionButtons = () => {
  document.querySelectorAll('button, a').forEach((element) => classifyElement(element));
};

export default function ActionButtonNormalizer() {
  useEffect(() => {
    normalizeActionButtons();

    let rafId: number | null = null;
    const observer = new MutationObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        normalizeActionButtons();
        rafId = null;
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return null;
}
