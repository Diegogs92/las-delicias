'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Repeat,
  Sandwich,
  Store,
  Wallet,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { fetchConSesion } from '@/lib/auth/sesionCliente';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { useSaldos } from '@/app/reventa/hooks/useSaldos';
import { useClientes } from '@/app/reventa/hooks/useClientes';
import { TileAnimationStyles, TileIcon, getTileStyle } from '@/components/TileAnimations';
import { etiquetaDiaLarga, hoyIsoLocal } from '@/lib/fechas';

// Detección de ingreso vs egreso — espejo de la lógica de Contabilidad (gastos.concepto / forma_pago).
const INGRESO_CONCEPTOS = new Set(
  [
    'cierre z',
    'ingreso',
    'cierre z don bosco',
    'reventa',
    'pagos recibidos',
    'saldo de inicio de banco',
    'cierre z yerba buena',
  ].map((c) => c.trim().toLowerCase())
);
const esIngresoGasto = (g: { concepto?: string | null; forma_pago?: string | null }) =>
  INGRESO_CONCEPTOS.has(String(g.concepto ?? '').trim().toLowerCase()) ||
  String(g.forma_pago ?? '').trim() === '-';

interface SanguchitosStats {
  aEntregar: number;
  pendCocina: number;
  enCocina: number;
  entregados: number;
}

interface ReventaStats {
  prearmados: number;
  creados: number;
  entregados: number;
}

interface TiendaStats {
  pendConfirmar: number;
  aEntregar: number;
  envio: number;
  retiro: number;
}

interface ContaStats {
  ingresos: number;
  egresos: number;
}

interface FanzoStats {
  ingresos: number;
  egresos: number;
  notasCredito: number;
}

const sanguchitosInicial: SanguchitosStats = { aEntregar: 0, pendCocina: 0, enCocina: 0, entregados: 0 };
const reventaInicial: ReventaStats = { prearmados: 0, creados: 0, entregados: 0 };
const tiendaInicial: TiendaStats = { pendConfirmar: 0, aEntregar: 0, envio: 0, retiro: 0 };
const contaInicial: ContaStats = { ingresos: 0, egresos: 0 };
const fanzoInicial: FanzoStats = { ingresos: 0, egresos: 0, notasCredito: 0 };

export default function Home() {
  const { isAdmin, isDeveloper, isEstudio, isEmpleado, userName } = useAuth();

  const veOperaciones = isAdmin || isDeveloper || isEmpleado;
  const veTienda = isAdmin || isDeveloper;
  const veEquipo = isAdmin || isDeveloper || isEstudio;
  const veFanzolato = isAdmin || isDeveloper || isEstudio;

  const [loading, setLoading] = useState(true);
  const [sanguchitos, setSanguchitos] = useState<SanguchitosStats>(sanguchitosInicial);
  const [reventa, setReventa] = useState<ReventaStats>(reventaInicial);
  const [tienda, setTienda] = useState<TiendaStats>(tiendaInicial);
  const [fanzolato, setFanzolato] = useState<FanzoStats>(fanzoInicial);
  const [ausentes, setAusentes] = useState(0);
  const [conta, setConta] = useState<ContaStats>(contaInicial);

  // Clientes con deuda (misma lógica que Reventa, reutilizando los hooks)
  const { saldosMap } = useSaldos();
  const { clientes: reventaClientes } = useClientes();
  const clientesConDeuda = useMemo(
    () => reventaClientes.filter((c) => Number(saldosMap[c.id] ?? 0) < -0.01).length,
    [reventaClientes, saldosMap]
  );

  const hoyFormateado = etiquetaDiaLarga(hoyIsoLocal());

  useEffect(() => {
    let cancelado = false;
    const fetchDashboard = async () => {
      const hoy = new Date();
      const hoyStr = hoy.toISOString().split('T')[0];
      const jsDay = hoy.getDay();
      const diaSemana = jsDay === 0 ? 7 : jsDay;

      setLoading(true);
      try {
        // ── Sanguchitos ──
        const pedidosRes = await supabase
          .from('pedidos')
          .select('estado_pedido')
          .eq('fecha_retiro', hoyStr);
        if (!cancelado && !pedidosRes.error && pedidosRes.data) {
          const rows = pedidosRes.data as Array<{ estado_pedido: string | null }>;
          let aEntregar = 0, pendCocina = 0, enCocina = 0, entregados = 0;
          rows.forEach((p) => {
            const e = normalizeEstado(p.estado_pedido ?? '');
            if (e === 'cancelado') return;
            aEntregar += 1;
            if (e === 'pendiente de cocina') pendCocina += 1;
            else if (e === 'en preparacion') enCocina += 1;
            else if (e === 'entregado') entregados += 1;
          });
          setSanguchitos({ aEntregar, pendCocina, enCocina, entregados });
        }

        // ── Reventa ──
        if (veOperaciones) {
          const [prearmadosRes, creadosRes, entregadosRes] = await Promise.all([
            (supabase as any).from('reventa_plantillas').select('id', { count: 'exact', head: true }).eq('day_of_week', diaSemana),
            (supabase as any).from('reventa_pedidos_dia').select('id', { count: 'exact', head: true }).eq('fecha_entrega', hoyStr),
            (supabase as any).from('reventa_pedidos_dia').select('id', { count: 'exact', head: true }).eq('fecha_entrega', hoyStr).eq('entregado', true),
          ]);
          if (!cancelado) {
            setReventa({
              prearmados: prearmadosRes?.count ?? 0,
              creados: creadosRes?.count ?? 0,
              entregados: entregadosRes?.count ?? 0,
            });
          }
        }

        // ── Tienda Virtual ──
        if (veTienda) {
          try {
            const res = await fetchConSesion('/api/tienda-virtual/orders', { cache: 'no-store' });
            const json = await res.json();
            const orders: Array<{ estado?: string; modalidadEntrega?: string; fechaPedido?: string | null }> =
              Array.isArray(json?.orders) ? json.orders : [];
            const pendConfirmar = orders.filter((o) => o.estado === 'pendiente_comprobante').length;
            const confirmadasHoy = orders.filter((o) => o.estado === 'confirmada' && o.fechaPedido === hoyStr);
            const envio = confirmadasHoy.filter((o) => o.modalidadEntrega === 'delivery').length;
            const retiro = confirmadasHoy.filter((o) => o.modalidadEntrega !== 'delivery').length;
            if (!cancelado) {
              setTienda({ pendConfirmar, aEntregar: confirmadasHoy.length, envio, retiro });
            }
          } catch {
            /* tienda virtual opcional */
          }
        }

        // ── Fanzolato ──
        if (veFanzolato) {
          try {
            const [opsRes, factRes] = await Promise.all([
              fetch(`/api/fanzolato/operaciones?fecha=${hoyStr}`, { cache: 'no-store' }),
              fetch(`/api/fanzolato/facturas?desde=${hoyStr}&hasta=${hoyStr}`, { cache: 'no-store' }),
            ]);
            const ops = await opsRes.json().catch(() => []);
            const facts = await factRes.json().catch(() => []);
            const opsArr: Array<{ tipo?: string; importe?: number }> = Array.isArray(ops) ? ops : [];
            const factArr: Array<{ tipo_cbte?: number }> = Array.isArray(facts) ? facts : [];
            let fIngresos = 0, fEgresos = 0;
            opsArr.forEach((o) => {
              const imp = Number(o.importe ?? 0);
              if (o.tipo === 'ingreso') fIngresos += imp;
              else if (o.tipo === 'egreso') fEgresos += imp;
            });
            // tipo_cbte 8 = Nota de Crédito B (CBTE_TIPO.NOTA_CREDITO_B)
            const notasCredito = factArr.filter((f) => Number(f.tipo_cbte) === 8).length;
            if (!cancelado) setFanzolato({ ingresos: fIngresos, egresos: fEgresos, notasCredito });
          } catch {
            /* fanzolato opcional */
          }
        }

        // ── Equipo + Contabilidad ──
        if (veEquipo) {
          const [ausentesRes, gastosRes] = await Promise.all([
            (supabase as any).from('empleados_planilla_dias').select('id', { count: 'exact', head: true }).eq('fecha', hoyStr).eq('trabajado', false),
            (supabase as any).from('gastos').select('concepto, forma_pago, monto').eq('fecha', hoyStr),
          ]);
          if (!cancelado) {
            setAusentes(ausentesRes?.count ?? 0);
            const gastos = (gastosRes?.data ?? []) as Array<{ concepto?: string | null; forma_pago?: string | null; monto?: number | null }>;
            let ingresos = 0, egresos = 0;
            gastos.forEach((g) => {
              const monto = Number(g.monto ?? 0);
              if (esIngresoGasto(g)) ingresos += monto;
              else egresos += monto;
            });
            setConta({ ingresos, egresos });
          }
        }
      } finally {
        if (!cancelado) setLoading(false);
      }
    };
    void fetchDashboard();
    return () => {
      cancelado = true;
    };
  }, [veOperaciones, veTienda, veEquipo, veFanzolato]);

  return (
    <div className="max-w-screen-2xl mx-auto space-y-4 pb-4">
      <TileAnimationStyles />
      {/* Header */}
      <header>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {`Hola, ${userName?.trim() || 'Operador'}`}
        </h1>
        <p className="text-xs capitalize text-zinc-500 dark:text-zinc-400">{hoyFormateado}</p>
      </header>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* ── Sanguchitos ── */}
          <DomainSection icon={Sandwich} title="Sanguchitos">
            <MetricTile href="/pedidos" label="A entregar hoy" value={formatNumber(sanguchitos.aEntregar)} />
            <MetricTile href="/cocina" label="Pend. de cocinar" value={formatNumber(sanguchitos.pendCocina)} dot={sanguchitos.pendCocina > 0 ? 'amber' : 'zinc'} />
            <MetricTile href="/cocina" label="En cocina" value={formatNumber(sanguchitos.enCocina)} dot={sanguchitos.enCocina > 0 ? 'sky' : 'zinc'} />
            <MetricTile href="/pedidos" label="Entregados hoy" value={formatNumber(sanguchitos.entregados)} dot="green" />
          </DomainSection>

          {/* ── Reventa ── */}
          {veOperaciones && (
            <DomainSection icon={Repeat} title="Reventa">
              <MetricTile href="/reventa" label="Prearmados de hoy" value={formatNumber(reventa.prearmados)} />
              <MetricTile href="/reventa" label="Creados hoy" value={formatNumber(reventa.creados)} />
              <MetricTile href="/reventa?tab=cadetes" label="Entregados hoy" value={formatNumber(reventa.entregados)} dot="green" />
              <MetricTile href="/reventa?tab=clientes" label="Clientes con deuda" value={formatNumber(clientesConDeuda)} dot={clientesConDeuda > 0 ? 'red' : 'green'} />
            </DomainSection>
          )}

          {/* ── Tienda Virtual ── */}
          {veTienda && (
            <DomainSection icon={Store} title="Tienda virtual">
              <MetricTile href="/tienda-virtual-config" label="Pend. de confirmar" value={formatNumber(tienda.pendConfirmar)} dot={tienda.pendConfirmar > 0 ? 'amber' : 'zinc'} />
              <MetricTile href="/tienda-virtual-config" label="A entregar hoy" value={formatNumber(tienda.aEntregar)} />
              <MetricTile href="/tienda-virtual-config" label="Con envío" value={formatNumber(tienda.envio)} dot={tienda.envio > 0 ? 'sky' : 'zinc'} />
              <MetricTile href="/tienda-virtual-config" label="Retiro en local" value={formatNumber(tienda.retiro)} dot={tienda.retiro > 0 ? 'sky' : 'zinc'} />
            </DomainSection>
          )}

          {/* ── Fanzolato ── */}
          {veFanzolato && (
            <DomainSection icon={MapPin} title="Fanzolato">
              <MetricTile href="/fanzolato" label="Ingresos de hoy" value={formatCurrency(fanzolato.ingresos)} dot="green" />
              <MetricTile href="/fanzolato" label="Egresos de hoy" value={formatCurrency(fanzolato.egresos)} dot={fanzolato.egresos > 0 ? 'red' : 'zinc'} />
              <MetricTile href="/fanzolato" label="Notas de crédito hoy" value={formatNumber(fanzolato.notasCredito)} dot={fanzolato.notasCredito > 0 ? 'amber' : 'zinc'} />
            </DomainSection>
          )}

          {/* ── Equipo y caja ── */}
          {veEquipo && (
            <DomainSection icon={Wallet} title="Equipo y caja" className="md:col-span-2 xl:col-span-2" wide>
              {/* tiles en 4 columnas al ocupar el ancho doble */}
              <MetricTile href="/asistencias" label="Ausentes hoy" value={formatNumber(ausentes)} dot={ausentes > 0 ? 'red' : 'green'} />
              <MetricTile href="/contabilidad" label="Ingresos de hoy" value={formatCurrency(conta.ingresos)} dot="green" />
              <MetricTile href="/contabilidad" label="Egresos de hoy" value={formatCurrency(conta.egresos)} dot={conta.egresos > 0 ? 'red' : 'zinc'} />
              <MetricTile href="/contabilidad" label="Balance de hoy" value={formatCurrency(conta.ingresos - conta.egresos)} dot={conta.ingresos - conta.egresos >= 0 ? 'green' : 'red'} />
            </DomainSection>
          )}
        </div>
      )}
    </div>
  );
}

// ── Componentes ──

const DOT_COLORS: Record<string, string> = {
  green: 'bg-green-500',
  red: 'bg-red-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  zinc: 'bg-zinc-300 dark:bg-zinc-600',
};

function MetricTile({
  href,
  label,
  value,
  dot,
  hint,
}: {
  href: string;
  label: string;
  value: string;
  dot?: keyof typeof DOT_COLORS;
  hint?: string;
}) {
  return (
    <Link
      href={href}
      data-skip-normalize="true"
      className="card-interactive group relative flex flex-col gap-2 overflow-hidden rounded-md border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
      style={getTileStyle(label)}
    >
      <TileIcon label={label} />
      <p className="text-[11px] font-medium leading-tight text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="text-2xl font-semibold tabular-nums leading-none text-zinc-900 dark:text-zinc-50">{value}</p>
      <p className="inline-flex min-h-[14px] items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
        {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_COLORS[dot]}`} />}
        {hint ?? ''}
      </p>
    </Link>
  );
}

function DomainSection({
  icon: Icon,
  title,
  className = '',
  wide = false,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  className?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`flex flex-col rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40 ${className}`.trim()}>
      <div className="mb-2.5 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand/10 dark:bg-brand/15">
          <Icon className="h-3.5 w-3.5 text-brand dark:text-brand-tint" />
        </span>
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{title}</h2>
      </div>
      <div className={`grid gap-2 ${wide ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2'}`}>{children}</div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {[...Array(5)].map((_, s) => (
        <div
          key={s}
          className={`flex flex-col rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40 ${s === 4 ? 'md:col-span-2 xl:col-span-2' : ''}`}
        >
          <div className="mb-2.5 h-4 w-28 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className={`grid gap-2 ${s === 4 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2'}`}>
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-md border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="h-3 w-14 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                <div className="h-6 w-12 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
