'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DollarSign, CreditCard, Smartphone, Banknote } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

interface ResumenCaja {
  efectivo: number;
  tarjetaDebito: number;
  tarjetaCredito: number;
  transferencia: number;
  qr: number;
  total: number;
}

export default function ResumenCaja() {
  const [resumen, setResumen] = useState<ResumenCaja>({
    efectivo: 0,
    tarjetaDebito: 0,
    tarjetaCredito: 0,
    transferencia: 0,
    qr: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  const fetchResumen = useCallback(async () => {
    const now = new Date();
    const hoy = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    
    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*');

      if (error) {
        console.error('Error fetching caja:', error);
        return;
      }

      const pedidos = data || [];
      
      const totales: ResumenCaja = {
        efectivo: 0,
        tarjetaDebito: 0,
        tarjetaCredito: 0,
        transferencia: 0,
        qr: 0,
        total: 0,
      };

      pedidos.forEach((pedido: any) => {
        // Seña (solo si fue pagada hoy)
        const fechaPagoSena = pedido.fecha_pago_sena;
        if (fechaPagoSena === hoy) {
          const sena = Number(pedido.sena ?? 0);
          const medioSena = pedido.medio_pago_sena;
          if (sena > 0 && medioSena) {
            totales[getMedioPagoKey(medioSena)] += sena;
          }
        }

        // Saldo (solo si está pagado y fue pagado hoy)
        const fechaPagoSaldo = pedido.fecha_pago_saldo;
        if (pedido.saldo_restante_pagado && fechaPagoSaldo === hoy) {
          const saldo = Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0);
          const medioSaldo = pedido.medio_pago_saldo;
          if (saldo > 0 && medioSaldo) {
            totales[getMedioPagoKey(medioSaldo)] += saldo;
          }
        }
      });

      totales.total =
        totales.efectivo +
        totales.tarjetaDebito +
        totales.tarjetaCredito +
        totales.transferencia +
        totales.qr;

      setResumen(totales);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchResumen();
  }, [fetchResumen]);

  const getMedioPagoKey = (medio: string): keyof Omit<ResumenCaja, 'total'> => {
    const normalized = medio.toLowerCase();
    if (normalized.includes('efectivo')) return 'efectivo';
    if (normalized.includes('débito')) return 'tarjetaDebito';
    if (normalized.includes('crédito')) return 'tarjetaCredito';
    if (normalized.includes('transferencia')) return 'transferencia';
    if (normalized.includes('qr')) return 'qr';
    return 'efectivo'; // fallback
  };

  if (loading) {
    return (
      <div className="card mb-8 bg-gradient-to-r from-green-50 to-emerald-100 dark:from-green-900/20 dark:to-emerald-800/20">
        <div className="flex items-center mb-4">
          <DollarSign className="w-8 h-8 text-green-600 dark:text-green-400 mr-3" />
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-green-200/60 dark:bg-emerald-800/40 animate-pulse" />
            <div className="h-3 w-32 rounded bg-green-200/60 dark:bg-emerald-800/40 animate-pulse" />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {[...Array(5)].map((_, index) => (
            <div
              key={index}
                className="rounded-lg border bg-white p-3 text-center shadow-inner dark:border-dark-border dark:bg-dark-bg sm:p-4"
            >
              <div className="mx-auto mb-2 h-5 w-5 rounded-full bg-gray-200 animate-pulse dark:bg-gray-700" />
              <div className="mb-2 h-3 rounded bg-gray-200 animate-pulse dark:bg-gray-700" />
              <div className="mx-auto h-5 w-20 rounded bg-gray-300 animate-pulse dark:bg-gray-600" />
            </div>
          ))}
          <div className="rounded-lg border-2 border-green-700 bg-gradient-to-br from-green-600 to-emerald-600 p-3 text-center sm:p-4">
            <div className="mb-2 h-3 rounded bg-white/50 animate-pulse" />
            <div className="mx-auto h-6 w-24 rounded bg-white/80 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card mb-8 bg-gradient-to-r from-green-50 to-emerald-100 dark:from-green-900/20 dark:to-emerald-800/20">
      <div className="flex items-center mb-4">
        <DollarSign className="w-8 h-8 text-green-600 dark:text-green-400 mr-3" />
        <h2 className="text-xl font-bold text-primary-dark dark:text-white sm:text-2xl">Resumen de Caja del Día</h2>
      </div>
      
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-dark-bg rounded-lg p-3 text-center sm:p-4 border dark:border-dark-border">
          <div className="flex items-center justify-center mb-2">
            <Banknote className="w-5 h-5 text-green-600 dark:text-green-400" />
          </div>
          <p className="text-xs text-primary-dark dark:text-dark-text-secondary mb-1">Efectivo</p>
          <p className="text-base font-bold sm:text-lg text-green-600 dark:text-green-400">
            {formatCurrency(resumen.efectivo)}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-bg rounded-lg p-3 text-center sm:p-4 border dark:border-dark-border">
          <div className="flex items-center justify-center mb-2">
            <CreditCard className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-xs text-primary-dark dark:text-dark-text-secondary mb-1">Débito</p>
          <p className="text-base font-bold sm:text-lg text-blue-600 dark:text-blue-400">
            {formatCurrency(resumen.tarjetaDebito)}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-bg rounded-lg p-3 text-center sm:p-4 border dark:border-dark-border">
          <div className="flex items-center justify-center mb-2">
            <CreditCard className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <p className="text-xs text-primary-dark dark:text-dark-text-secondary mb-1">Crédito</p>
          <p className="text-base font-bold sm:text-lg text-purple-600 dark:text-purple-400">
            {formatCurrency(resumen.tarjetaCredito)}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-bg rounded-lg p-3 text-center sm:p-4 border dark:border-dark-border">
          <div className="flex items-center justify-center mb-2">
            <Smartphone className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-xs text-primary-dark dark:text-dark-text-secondary mb-1">Transferencia</p>
          <p className="text-base font-bold sm:text-lg text-indigo-600 dark:text-indigo-400">
            {formatCurrency(resumen.transferencia)}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-bg rounded-lg p-3 text-center sm:p-4 border dark:border-dark-border">
          <div className="flex items-center justify-center mb-2">
            <Smartphone className="w-5 h-5 text-pink-600 dark:text-pink-400" />
          </div>
          <p className="text-xs text-primary-dark dark:text-dark-text-secondary mb-1">QR</p>
          <p className="text-base font-bold sm:text-lg text-pink-600 dark:text-pink-400">
            {formatCurrency(resumen.qr)}
          </p>
        </div>

        <div className="bg-gradient-to-br from-green-600 to-emerald-600 dark:from-green-700 dark:to-emerald-700 rounded-lg p-3 text-center sm:p-4 border-2 border-green-700">
          <p className="text-xs text-white mb-1 font-semibold">TOTAL</p>
          <p className="text-xl font-bold text-white sm:text-2xl">
            {formatCurrency(resumen.total)}
          </p>
        </div>
      </div>
    </div>
  );
}
