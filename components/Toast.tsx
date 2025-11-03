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

export default function Toast({ message, type, onClose, duration = 3000 }: ToastProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Animación de entrada
    setTimeout(() => setIsVisible(true), 10);

    // Reproducir sonido según tipo
    if (typeof window !== 'undefined') {
      try {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        gainNode.gain.value = 0.1; // Volumen bajo

        // Frecuencias diferentes según tipo
        if (type === 'success') {
          oscillator.frequency.value = 800;
          setTimeout(() => {
            oscillator.frequency.value = 1000;
          }, 50);
        } else if (type === 'error') {
          oscillator.frequency.value = 400;
        } else {
          oscillator.frequency.value = 600;
        }

        oscillator.start();
        setTimeout(() => oscillator.stop(), 100);
      } catch (error) {
        // Silenciar errores de audio
      }
    }

    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300); // Esperar a que termine la animación
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose, type]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />;
      case 'error':
        return <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />;
      case 'info':
        return <Info className="w-6 h-6 text-blue-600 dark:text-blue-400" />;
    }
  };

  const getStyles = () => {
    switch (type) {
      case 'success':
        return 'bg-green-50 border-green-200 text-green-900 dark:bg-green-900/20 dark:border-green-700 dark:text-green-200';
      case 'error':
        return 'bg-red-50 border-red-200 text-red-900 dark:bg-red-900/20 dark:border-red-700 dark:text-red-200';
      case 'info':
        return 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-900/20 dark:border-blue-700 dark:text-blue-200';
    }
  };

  return (
    <div 
      className={`fixed top-4 right-4 z-[10000] flex items-center gap-3 px-4 py-3 rounded-lg border-2 shadow-2xl max-w-md transition-all duration-300 ${getStyles()} ${
        isVisible ? 'translate-x-0 opacity-100 scale-100' : 'translate-x-full opacity-0 scale-95'
      }`}
      style={{
        animation: isVisible ? 'toast-bounce 0.5s ease-out' : 'none'
      }}
    >
      <div className={`${type === 'success' ? 'animate-bounce-once' : ''}`}>
        {getIcon()}
      </div>
      <p className="flex-1 font-medium">{message}</p>
      <button
        onClick={onClose}
        className="hover:opacity-70 transition-opacity"
        aria-label="Cerrar"
      >
        <X className="w-5 h-5" />
      </button>
      <style jsx>{`
        @keyframes toast-bounce {
          0%, 100% {
            transform: translateX(0);
          }
          10% {
            transform: translateX(-10px);
          }
          30% {
            transform: translateX(5px);
          }
          50% {
            transform: translateX(-2px);
          }
        }
        @keyframes bounce-once {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.2);
          }
        }
        .animate-bounce-once {
          animation: bounce-once 0.6s ease-in-out;
        }
      `}</style>
    </div>
  );
}