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

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-7 h-7 text-white" />;
      case 'error':
        return <AlertCircle className="w-7 h-7 text-white" />;
      case 'info':
        return <Info className="w-7 h-7 text-blue-600 dark:text-blue-400" />;
    }
  };

  const getBorderColor = () => {
    switch (type) {
      case 'success': return 'border-l-green-700';
      case 'error': return 'border-l-rose-700';
      case 'info': return 'border-l-blue-500';
    }
  };

  const getBgColor = () => {
    switch (type) {
      case 'success': return 'bg-green-600';
      case 'error': return 'bg-rose-600';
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
    <div className="fixed top-1/2 left-1/2 z-[999999] w-[min(90vw,32rem)] -translate-x-1/2 -translate-y-1/2">
      <div
        className={`relative rounded-xl border border-l-[6px] ${getBorderColor()} ${type === 'info' ? 'border-slate-200 dark:border-slate-700' : 'border-transparent'} ${getBgColor()} px-6 py-5 shadow-2xl transition-all duration-300 ${
          isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
      >
        <button
          onClick={() => {
            setIsVisible(false);
            setTimeout(onClose, 200);
          }}
          aria-label="Cerrar notificación"
          className={`absolute right-3 top-3 rounded-md p-1 transition hover:bg-white/20 ${
            type === 'info' ? 'text-slate-400 hover:text-slate-600' : 'text-white/70 hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-4 pr-6">
          <div className="shrink-0">{getIcon()}</div>
          <div>
            <p className={`text-sm font-bold uppercase tracking-wider ${type === 'info' ? 'text-slate-500 dark:text-slate-400' : 'text-white/80'}`}>{getLabel()}</p>
            <p className={`mt-1 text-base font-semibold ${type === 'info' ? 'text-slate-800 dark:text-slate-100' : 'text-white'}`}>{message}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
