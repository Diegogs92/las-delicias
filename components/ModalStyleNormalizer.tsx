'use client';

import { useEffect } from 'react';

const OVERLAY_CLASS = 'unified-modal-overlay';
const DIALOG_CLASS = 'unified-modal-dialog';
const CONFIRM_CLASS = 'unified-confirm-dialog';
const CANCEL_CLASS = 'unified-cancel-btn';

// La tienda pública (`.tienda`, también en sus portales) tiene sus propios
// modales y no debe recibir los estilos del panel.
const isInsideStore = (element: Element) => element.closest('.tienda') !== null;

const isOverlayElement = (element: Element) => {
  if (!(element instanceof HTMLElement)) return false;
  if (isInsideStore(element)) return false;
  const className = element.className || '';
  return className.includes('fixed') && className.includes('inset-0') && className.includes('bg-black');
};

const findDialog = (overlay: HTMLElement) => {
  const children = Array.from(overlay.children).filter((child) => child instanceof HTMLElement) as HTMLElement[];
  return (
    children.find((child) => {
      const className = child.className || '';
      return (
        className.includes('max-w') ||
        className.includes('rounded') ||
        className.includes('shadow') ||
        child.getAttribute('role') === 'dialog'
      );
    }) ?? null
  );
};

const isConfirmDialog = (dialog: HTMLElement) => {
  const rawText = (dialog.textContent ?? '').toLowerCase();
  const text = rawText.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hasConfirmLanguage =
    text.includes('eliminar') ||
    text.includes('confirmar') ||
    text.includes('estas seguro') ||
    text.includes('revertir') ||
    text.includes('no se puede deshacer');

  if (!hasConfirmLanguage) return false;

  // Confirmation dialogs should be compact/simple.
  const hasComplexContent =
    dialog.querySelector('table') !== null ||
    dialog.querySelector('textarea') !== null ||
    dialog.querySelector('select') !== null ||
    dialog.querySelector('input') !== null ||
    dialog.querySelector('[data-prearm-row]') !== null;
  if (hasComplexContent) return false;

  const buttonsCount = dialog.querySelectorAll('button').length;
  return buttonsCount <= 3;
};

const normalizeModals = () => {
  document.querySelectorAll('div').forEach((element) => {
    if (!isOverlayElement(element)) return;
    const overlay = element as HTMLElement;
    overlay.classList.add(OVERLAY_CLASS);

    const dialog = findDialog(overlay);
    if (!dialog) return;
    dialog.classList.add(DIALOG_CLASS);
    dialog.classList.remove(CONFIRM_CLASS);
    dialog.querySelectorAll('button').forEach((button) => button.classList.remove(CANCEL_CLASS));

    if (isConfirmDialog(dialog)) {
      dialog.classList.add(CONFIRM_CLASS);
      dialog.querySelectorAll('button').forEach((button) => {
        const label = (button.textContent ?? '').trim().toLowerCase();
        if (label.includes('cancelar') || label.includes('cerrar')) {
          button.classList.add(CANCEL_CLASS);
        }
      });
    }
  });
};

const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest('input, select, textarea, [role="combobox"], [role="listbox"], [role="menu"]') !== null;
};

const isVisible = (element: HTMLElement) => {
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
};

/**
 * Escape cierra el modal hecho a mano que esté arriba de todo, simulando un
 * click en su velo. Es seguro porque solo hace lo que el propio modal ya
 * permite: si el velo no cierra con click, el click no hace nada.
 *
 * No actúa cuando:
 * - otro componente ya atendió la tecla (`defaultPrevented`: Radix lo marca
 *   al cerrar sus diálogos, menús y selects);
 * - el foco está en un campo o en un menú abierto: ahí Escape suele cerrar el
 *   desplegable, no el modal, y cerrar todo perdería lo cargado.
 */
const handleEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (isEditableTarget(event.target)) return;

  const overlays = Array.from(document.querySelectorAll<HTMLElement>(`.${OVERLAY_CLASS}`)).filter(
    (overlay) => !isInsideStore(overlay) && isVisible(overlay)
  );
  const topmost = overlays[overlays.length - 1];
  if (!topmost) return;
  // Los velos de Radix (AlertDialog) se cierran solos; no se tocan.
  if (topmost.hasAttribute('data-state')) return;

  topmost.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
};

export default function ModalStyleNormalizer() {
  useEffect(() => {
    normalizeModals();
    window.addEventListener('keydown', handleEscape);

    let rafId: number | null = null;
    const observer = new MutationObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        normalizeModals();
        rafId = null;
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      window.removeEventListener('keydown', handleEscape);
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return null;
}
