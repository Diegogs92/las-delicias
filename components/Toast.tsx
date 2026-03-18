'use client';

import { useEffect, useRef, useState } from 'react';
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

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />;
      case 'info':
        return <Info className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
    }
  };

  const getBorderColor = () => {
    switch (type) {
      case 'success': return 'border-l-green-500';
      case 'error': return 'border-l-red-500';
      case 'info': return 'border-l-blue-500';
    }
  };

  const getBgColor = () => {
    switch (type) {
      case 'success': return 'bg-green-50 dark:bg-green-950';
      case 'error': return 'bg-red-50 dark:bg-red-950';
      case 'info': return 'bg-blue-50 dark:bg-blue-950';
    }
  };

  const getLabel = () => {
    switch (type) {
      case 'success': return 'Operación exitosa';
      case 'error': return 'Ocurrió un problema';
      case 'info':
      default: return 'Atención';
    }
  };

  return (
    <div className="fixed top-1/2 left-1/2 z-[10000] w-[min(90vw,24rem)] -translate-x-1/2 -translate-y-1/2">
      <div
        className={`relative rounded-lg border border-l-4 ${getBorderColor()} border-slate-200 ${getBgColor()} px-4 py-3 shadow-2xl transition-all duration-300 dark:border-slate-700 ${
          isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
      >
        <button
          onClick={() => {
            setIsVisible(false);
            setTimeout(onClose, 200);
          }}
          aria-label="Cerrar notificación"
          className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/50 hover:text-slate-600 dark:hover:bg-slate-700/50"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-start gap-3 pr-6">
          <div className="shrink-0 mt-0.5">{getIcon()}</div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{getLabel()}</p>
            <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-200">{message}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
