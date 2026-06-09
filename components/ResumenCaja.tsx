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
      <div className="rounded-md border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2 mb-5">
          <DollarSign className="w-4 h-4 text-zinc-400" />
          <div className="h-4 w-44 rounded bg-zinc-200 animate-pulse dark:bg-zinc-700" />
        </div>
        <div className="space-y-1.5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex items-center justify-between px-3.5 py-2.5 rounded-md bg-zinc-50 dark:bg-zinc-800/50 animate-pulse">
              <div className="flex items-center gap-2.5">
                <div className="h-4 w-4 rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-700" />
              </div>
              <div className="h-4 w-16 rounded bg-zinc-200 dark:bg-zinc-700" />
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
    <div className="rounded-md border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-2 mb-5">
        <DollarSign className="w-4 h-4 text-zinc-400" />
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Resumen de caja del día</h2>
      </div>

      {/* Pedidos Section */}
      <div className="mb-4">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
          Sanguchitos
        </p>
        <div className="space-y-1">
          {pedidosMedios.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center justify-between rounded-md bg-zinc-50 px-3.5 py-2.5 dark:bg-zinc-800/50">
              <div className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                <span className="text-sm text-zinc-600 dark:text-zinc-300">{label}</span>
              </div>
              <span className={`text-sm font-medium tabular-nums ${value > 0 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-300 dark:text-zinc-600'}`}>
                {formatCurrency(value)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-end pr-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Subtotal: <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(resumen.total)}</span>
          </p>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-zinc-200 dark:border-zinc-800 my-4" />

      {/* Reventa Section */}
      <div className="mb-4">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
          Reventa <span className="text-zinc-400 dark:text-zinc-500">(efectivo)</span>
        </p>
        <div className="flex items-center justify-between rounded-md bg-zinc-50 px-3.5 py-2.5 dark:bg-zinc-800/50">
          <div className="flex items-center gap-2.5">
            <Banknote className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            <span className="text-sm text-zinc-600 dark:text-zinc-300">Efectivo</span>
          </div>
          <span className={`text-sm font-medium tabular-nums ${reventaEfectivo > 0 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-300 dark:text-zinc-600'}`}>
            {formatCurrency(reventaEfectivo)}
          </span>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-zinc-200 dark:border-zinc-800 my-4" />

      {/* Grand Total */}
      <div className="flex items-center justify-between rounded-md bg-primary/5 border border-primary/15 px-4 py-3 dark:bg-primary/10">
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">Total del día</p>
        <p className="text-xl font-semibold tabular-nums text-primary-dark dark:text-primary-dark-light">{formatCurrency(grandTotal)}</p>
      </div>
    </div>
  );
}
