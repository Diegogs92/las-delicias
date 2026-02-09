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

  const getMedioPagoKey = (medio: string): keyof Omit<ResumenCaja, 'total'> => {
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

  if (loading) {
    return (
      <div className="card mb-8">
        <div className="flex items-center mb-4">
          <DollarSign className="w-8 h-8 text-primary mr-3" />
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-primary/15 animate-pulse" />
            <div className="h-3 w-32 rounded bg-primary/10 animate-pulse" />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {[...Array(5)].map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card sm:p-4"
            >
              <div className="mx-auto mb-2 h-5 w-5 rounded-full bg-primary/15 animate-pulse" />
              <div className="mb-2 h-3 rounded bg-primary/10 animate-pulse" />
              <div className="mx-auto h-5 w-20 rounded bg-primary/20 animate-pulse" />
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
        <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Resumen de Caja del Dia</h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <div className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-center mb-2">
            <Banknote className="w-5 h-5 text-primary" />
          </div>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary mb-1">Efectivo</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {formatCurrency(resumen.efectivo)}
          </p>
        </div>

        <div className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-center mb-2">
            <CreditCard className="w-5 h-5 text-primary" />
          </div>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary mb-1">Debito</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {formatCurrency(resumen.tarjetaDebito)}
          </p>
        </div>

        <div className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-center mb-2">
            <CreditCard className="w-5 h-5 text-primary" />
          </div>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary mb-1">Credito</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {formatCurrency(resumen.tarjetaCredito)}
          </p>
        </div>

        <div className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-center mb-2">
            <Smartphone className="w-5 h-5 text-primary" />
          </div>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary mb-1">Transferencia</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {formatCurrency(resumen.transferencia)}
          </p>
        </div>

        <div className="rounded-xl border border-primary-darker/70 bg-white p-4 text-center shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-center mb-2">
            <Smartphone className="w-5 h-5 text-primary" />
          </div>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary mb-1">QR</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {formatCurrency(resumen.qr)}
          </p>
        </div>

        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-center">
          <p className="text-sm text-primary-dark/70 mb-1 font-semibold">Total</p>
          <p className="text-2xl font-semibold text-primary-dark">
            {formatCurrency(resumen.total)}
          </p>
        </div>
      </div>
    </div>
  );
}
