'use client';

import { useEffect, useState } from 'react';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
  duration?: number;
}

export default function Toast({ message, type, onClose, duration = 4000 }: ToastProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Animación de entrada
    setTimeout(() => setIsVisible(true), 10);

    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300); // Esperar a que termine la animación
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-300" />;
      case 'error':
        return <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-300" />;
      case 'info':
        return <Info className="w-8 h-8 text-blue-600 dark:text-blue-300" />;
    }
  };

  const getStyles = () => {
    switch (type) {
      case 'success':
        return {
          container:
            'bg-green-50 border-green-200 text-green-900 dark:bg-green-950 dark:border-green-600 dark:text-green-50',
          badge: 'bg-green-100 text-green-600 dark:bg-green-800 dark:text-green-50',
          button: 'bg-green-600 hover:bg-green-700 text-white dark:bg-green-500 dark:hover:bg-green-400',
        };
      case 'error':
        return {
          container:
            'bg-red-50 border-red-200 text-red-900 dark:bg-red-950 dark:border-red-600 dark:text-red-50',
          badge: 'bg-red-100 text-red-600 dark:bg-red-800 dark:text-red-50',
          button: 'bg-red-600 hover:bg-red-700 text-white dark:bg-red-500 dark:hover:bg-red-400',
        };
      case 'info':
      default:
        return {
          container:
            'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950 dark:border-blue-600 dark:text-blue-50',
          badge: 'bg-blue-100 text-blue-600 dark:bg-blue-800 dark:text-blue-50',
          button: 'bg-blue-600 hover:bg-blue-700 text-white dark:bg-blue-500 dark:hover:bg-blue-400',
        };
    }
  };

  const styles = getStyles();
  const getLabel = () => {
    switch (type) {
      case 'success':
        return 'Operación exitosa';
      case 'error':
        return 'Ocurrió un problema';
      case 'info':
      default:
        return 'Atención';
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center px-4 py-6">
      <div
        className={`relative w-full max-w-sm rounded-xl border shadow-xl px-6 py-6 text-center transition-all duration-300 ${styles.container} ${isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
          }`}
      >
        <button
          onClick={() => {
            setIsVisible(false);
            setTimeout(onClose, 200);
          }}
          aria-label="Cerrar notificación"
          className="absolute right-3 top-3 text-current opacity-60 transition hover:opacity-100 hover:bg-black/5 rounded-full p-1 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex flex-col items-center gap-3">
          <div className={`flex h-12 w-12 items-center justify-center rounded-full ${styles.badge} ${type === 'success' ? 'animate-bounce-once' : ''}`}>
            {getIcon()}
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider opacity-90">{getLabel()}</p>
            <p className="text-base font-medium leading-normal">{message}</p>
          </div>
          <button
            onClick={() => {
              setIsVisible(false);
              setTimeout(onClose, 200);
            }}
            className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition mt-2 shadow-sm ${styles.button}`}
          >
            Entendido
          </button>
        </div>
      </div>
      <style jsx>{`
        @keyframes bounce-once {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.15);
          }
        }
        .animate-bounce-once {
          animation: bounce-once 0.6s ease-in-out;
        }
      `}</style>
    </div>
  );
}
