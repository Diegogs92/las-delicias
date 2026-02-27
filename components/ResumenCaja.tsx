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
  const [reventaEfectivo, setReventaEfectivo] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchResumen = useCallback(async () => {
    const now = new Date();
    const hoy = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');

    try {
      const [pedidosRes, reventaRes] = await Promise.all([
        supabase.from('pedidos').select('*'),
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('monto_pagado')
          .eq('fecha_entrega', hoy),
      ]);

      // Process pedidos
      if (!pedidosRes.error && pedidosRes.data) {
        const pedidos = pedidosRes.data || [];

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
      }

      // Process reventa (always efectivo)
      if (!reventaRes.error && reventaRes.data) {
        const totalReventa = (reventaRes.data as any[]).reduce(
          (sum: number, r: any) => sum + Number(r.monto_pagado ?? 0), 0,
        );
        setReventaEfectivo(totalReventa);
      }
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

  const grandTotal = resumen.total + reventaEfectivo;

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
        <div className="flex items-center mb-5">
          <DollarSign className="w-7 h-7 text-primary mr-2.5" />
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-slate-200 animate-pulse dark:bg-slate-700" />
          </div>
        </div>
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-dark-bg animate-pulse">
              <div className="flex items-center gap-2">
                <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
              </div>
              <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-700" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const pedidosMedios = [
    { label: 'Efectivo', value: resumen.efectivo, icon: Banknote },
    { label: 'Débito', value: resumen.tarjetaDebito, icon: CreditCard },
    { label: 'Crédito', value: resumen.tarjetaCredito, icon: CreditCard },
    { label: 'Transferencia', value: resumen.transferencia, icon: Smartphone },
    { label: 'QR', value: resumen.qr, icon: Smartphone },
  ];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
      <div className="flex items-center mb-5">
        <DollarSign className="w-7 h-7 text-primary mr-2.5" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Resumen de Caja del Día</h2>
      </div>

      {/* Pedidos Section */}
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary mb-3">
          Sanguchitos
        </p>
        <div className="space-y-1.5">
          {pedidosMedios.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-dark-bg/50">
              <div className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                <span className="text-sm text-slate-600 dark:text-dark-text-secondary">{label}</span>
              </div>
              <span className={`text-sm font-semibold ${value > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-300 dark:text-slate-600'}`}>
                {formatCurrency(value)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-end pr-1">
          <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
            Subtotal: <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(resumen.total)}</span>
          </p>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-slate-200 dark:border-dark-border my-4" />

      {/* Reventa Section */}
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary mb-3">
          Reventa <span className="normal-case tracking-normal text-slate-400">(Efectivo)</span>
        </p>
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-dark-bg/50">
          <div className="flex items-center gap-2.5">
            <Banknote className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            <span className="text-sm text-slate-600 dark:text-dark-text-secondary">Efectivo</span>
          </div>
          <span className={`text-sm font-semibold ${reventaEfectivo > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-300 dark:text-slate-600'}`}>
            {formatCurrency(reventaEfectivo)}
          </span>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t-2 border-primary/30 my-4" />

      {/* Grand Total */}
      <div className="flex items-center justify-between rounded-xl bg-primary/10 px-4 py-3.5">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Total del Día</p>
        <p className="text-xl font-bold text-primary-dark dark:text-primary">{formatCurrency(grandTotal)}</p>
      </div>
    </div>
  );
}
