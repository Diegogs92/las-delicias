'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
  /**
   * @deprecated Ya no hace nada. Existía para forzar texto oscuro cuando el
   * modal caía sobre un fondo claro fijo. Con los tokens de color el contraste
   * lo resuelve el sistema. Se mantiene en la firma para no romper llamadas.
   */
  forceDarkText?: boolean;
}

/**
 * Confirmación destructiva/importante. Ahora sobre `AlertDialog` de shadcn:
 * el foco queda atrapado, Escape cierra, y el rol ARIA es `alertdialog` — nada
 * de eso tenía la versión hecha a mano con `div fixed inset-0`.
 */
export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isDangerous = false,
}: ConfirmationModalProps) {
  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelText}</AlertDialogCancel>
          <AlertDialogAction
            className={cn(
              // Destructivo en rojo; el resto confirma en verde, según la
              // semántica del sistema (ver globals.css).
              isDangerous
                ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                : 'bg-success text-success-foreground hover:bg-success/90'
            )}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
