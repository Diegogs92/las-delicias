'use client';

import { X, AlertTriangle } from 'lucide-react';
import ModalPortal from './ModalPortal';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDangerous?: boolean;
    forceDarkText?: boolean;
}

export default function ConfirmationModal({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    isDangerous = false,
    forceDarkText = false,
}: ConfirmationModalProps) {
    if (!isOpen) return null;

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm transition-opacity">
                <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl dark:bg-slate-800 animate-in fade-in zoom-in-95 duration-200">
                    <div className="mb-4 flex items-start gap-4">
                        <div className={`rounded-full p-3 ${isDangerous ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' : 'bg-primary/10 text-primary dark:bg-primary/20'}`}>
                            <AlertTriangle className="h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <h3 className={`text-lg font-bold ${forceDarkText ? 'text-slate-900' : 'text-slate-900 dark:text-white'}`}>{title}</h3>
                            <p className={`mt-1 text-sm ${forceDarkText ? 'text-slate-700' : 'text-slate-500 dark:text-slate-400'}`}>{message}</p>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            onClick={onClose}
                            className="btn-ghost btn-sm"
                        >
                            {cancelText}
                        </button>
                        <button
                            onClick={() => {
                                onConfirm();
                                onClose();
                            }}
                            className={`${isDangerous ? 'btn-danger' : 'btn-primary'} btn-sm`}
                        >
                            {confirmText}
                        </button>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
}
