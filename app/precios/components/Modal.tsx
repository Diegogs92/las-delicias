'use client';

import { ReactNode, useCallback, useEffect } from 'react';
import { X } from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
}

const sizeStyles = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
};

export function Modal({ isOpen, onClose, title, children, size = 'md', footer }: ModalProps) {
  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleEscape]);

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4">
        <div
          className={`w-full ${sizeStyles[size]} rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-primary-dark dark:text-white">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-primary-dark/60 transition-colors hover:bg-primary/10 hover:text-primary-dark dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="text-sm text-primary-dark dark:text-dark-text-secondary">{children}</div>
          {footer && <div className="mt-6 flex justify-end gap-3">{footer}</div>}
        </div>
      </div>
    </ModalPortal>
  );
}
