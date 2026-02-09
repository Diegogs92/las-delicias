'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DollarSign, CreditCard, Smartphone, Banknote } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

interface ResumenCajaData {
  efectivo: number;
  tarjetaDebito: number;
  tarjetaCredito: number;
  transferencia: number;
  qr: number;
  total: number;
}

const METODOS = [
  { key: 'efectivo' as const, label: 'Efectivo', icon: Banknote },
  { key: 'tarjetaDebito' as const, label: 'Debito', icon: CreditCard },
  { key: 'tarjetaCredito' as const, label: 'Credito', icon: CreditCard },
  { key: 'transferencia' as const, label: 'Transferencia', icon: Smartphone },
  { key: 'qr' as const, label: 'QR', icon: Smartphone },
];

export default function ResumenCaja({ compact = false }: { compact?: boolean }) {
  const [resumen, setResumen] = useState<ResumenCajaData>({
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

      const totales: ResumenCajaData = {
        efectivo: 0,
        tarjetaDebito: 0,
        tarjetaCredito: 0,
        transferencia: 0,
        qr: 0,
        total: 0,
      };

      pedidos.forEach((pedido: any) => {
        const fechaPagoSena = pedido.fecha_pago_sena;
        if (fechaPagoSena === hoy) {
          const sena = Number(pedido.sena ?? 0);
          const medioSena = pedido.medio_pago_sena;
          if (sena > 0 && medioSena) {
            totales[getMedioPagoKey(medioSena)] += sena;
          }
        }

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

  const getMedioPagoKey = (medio: string): keyof Omit<ResumenCajaData, 'total'> => {
    const normalized = medio
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (normalized.includes('efectivo')) return 'efectivo';
    if (normalized.includes('debito')) return 'tarjetaDebito';
    if (normalized.includes('credito')) return 'tarjetaCredito';
    if (normalized.includes('transferencia')) return 'transferencia';
    if (normalized.includes('qr')) return 'qr';
    return 'efectivo';
  };

  // === COMPACT MODE ===
  if (compact) {
    if (loading) {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-4 w-4 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
            <div className="h-4 w-32 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
          </div>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-center justify-between py-1.5">
              <div className="h-3 w-24 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
              <div className="h-3 w-16 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
            </div>
          ))}
        </div>
      );
    }

    return (
      <div>
        <div className="mb-4 flex items-center gap-2">
          <DollarSign className="h-5 w-5 text-primary" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Caja del Dia</h3>
        </div>
        <div className="space-y-1">
          {METODOS.map(({ key, label, icon: Icon }) => (
            <div key={key} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <div className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                <span className="text-sm text-slate-600 dark:text-slate-400">{label}</span>
              </div>
              <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(resumen[key])}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700">
          <div className="flex items-center justify-between px-2">
            <span className="text-sm font-bold text-slate-900 dark:text-white">Total</span>
            <span className="text-lg font-bold text-primary">{formatCurrency(resumen.total)}</span>
          </div>
        </div>
      </div>
    );
  }

  // === DEFAULT MODE (original layout) ===
  if (loading) {
    return (
      <div className="card mb-8">
        <div className="flex items-center mb-4">
          <DollarSign className="w-8 h-8 text-primary mr-3" />
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
            <div className="h-3 w-32 rounded bg-slate-100 animate-pulse dark:bg-slate-700" />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {[...Array(5)].map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card"
            >
              <div className="mx-auto mb-2 h-5 w-5 rounded-full bg-slate-200 animate-pulse dark:bg-slate-700" />
              <div className="mb-2 h-3 rounded bg-slate-100 animate-pulse dark:bg-slate-700" />
              <div className="mx-auto h-5 w-20 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
            </div>
          ))}
          <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-center">
            <div className="mb-2 h-3 rounded bg-primary/20 animate-pulse" />
            <div className="mx-auto h-6 w-24 rounded bg-primary/30 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card mb-8">
      <div className="flex items-center mb-4">
        <DollarSign className="w-8 h-8 text-primary mr-3" />
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Resumen de Caja del Dia</h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        {METODOS.map(({ key, label, icon: Icon }) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-center justify-center mb-2">
              <Icon className="w-5 h-5 text-primary" />
            </div>
            <p className="text-sm text-slate-500 dark:text-dark-text-secondary mb-1">{label}</p>
            <p className="text-lg font-semibold text-slate-900 dark:text-white">
              {formatCurrency(resumen[key])}
            </p>
          </div>
        ))}

        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-center dark:bg-primary/5">
          <p className="text-sm text-slate-600 mb-1 font-semibold dark:text-slate-300">Total</p>
          <p className="text-2xl font-semibold text-primary-dark dark:text-primary">
            {formatCurrency(resumen.total)}
          </p>
        </div>
      </div>
    </div>
  );
}
