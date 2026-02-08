import type { LucideIcon } from 'lucide-react';

export function DashboardKpi({
  label,
  value,
  meta,
  icon: Icon,
  accent = 'default',
  onClick,
}: {
  label: string;
  value: string;
  meta: string;
  icon: LucideIcon;
  accent?: 'default' | 'amber' | 'emerald' | 'rose';
  onClick?: () => void;
}) {
  const accentMap: Record<string, string> = {
    default: 'bg-slate-100 text-slate-600',
    amber: 'bg-amber-100 text-amber-600',
    emerald: 'bg-emerald-100 text-emerald-600',
    rose: 'bg-rose-100 text-rose-600',
  };

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
          {label}
        </p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-full ${accentMap[accent]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-xs text-slate-500 dark:text-dark-text-secondary">{meta}</p>
    </div>
  );
}

export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">{label}</p>
      <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}
