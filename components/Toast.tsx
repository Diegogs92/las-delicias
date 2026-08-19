'use client';

import { useEffect, useRef, useState } from 'react';
import { X, CircleCheck, CircleAlert, Info } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
  duration?: number;
}

const STYLES: Record<ToastType, { surface: string; icon: typeof Info }> = {
  success: { surface: 'bg-success text-success-foreground', icon: CircleCheck },
  error: { surface: 'bg-destructive text-destructive-foreground', icon: CircleAlert },
  info: { surface: 'border border-card-border bg-card text-foreground', icon: Info },
};

export default function Toast({ message, type, onClose, duration = 2000 }: ToastProps) {
  const [isVisible, setIsVisible] = useState(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    setTimeout(() => setIsVisible(true), 10);

    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onCloseRef.current(), 300);
    }, duration);

    return () => clearTimeout(timer);
  }, [duration]); // eslint-disable-line react-hooks/exhaustive-deps

  const { surface, icon: Icon } = STYLES[type];

  return (
    /* Antes se plantaba en el centro exacto de la pantalla, 32rem de ancho, y
       tapaba el contenido durante 2s. Un aviso que se va solo no debe bloquear
       lo que estabas mirando: pasa arriba y al centro, compacto. */
    <div
      className="pointer-events-none fixed inset-x-0 top-4 z-999999 flex justify-center px-4 print:hidden"
      role="status"
      aria-live="polite"
    >
      <div
        className={cn(
          'pointer-events-auto flex items-center gap-3 rounded-md py-2.5 pr-2 pl-3.5 shadow-popover transition-all',
          surface,
          isVisible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
        )}
      >
        <Icon className="size-4 shrink-0" />
        {/* `text-inherit` no es decorativo: `@layer base` pinta TODO `p` con
            `--color-text-secondary`, y una regla directa sobre el elemento le
            gana a la herencia del `text-*-foreground` del contenedor. Sin esto
            el mensaje sale gris apagado sobre el verde o el rojo, ilegible. */}
        <p className="text-sm font-medium text-inherit">{message}</p>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => {
            setIsVisible(false);
            setTimeout(onClose, 200);
          }}
          aria-label="Cerrar notificación"
          className="shrink-0 hover:bg-black/10 dark:hover:bg-white/10"
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
