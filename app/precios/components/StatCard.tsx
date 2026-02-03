'use client';

import { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  trend?: { value: string; direction: 'up' | 'down' | 'flat' };
  subtitle?: string;
  variant?: 'default' | 'warning' | 'success' | 'error';
  onClick?: () => void;
}

const variantStyles = {
  default: 'border-primary/15 hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50',
  warning: 'border-yellow-300/50 bg-yellow-50/50 hover:border-yellow-400 dark:border-yellow-600/30 dark:bg-yellow-900/10',
  success: 'border-green-300/50 bg-green-50/50 hover:border-green-400 dark:border-green-600/30 dark:bg-green-900/10',
  error: 'border-red-300/50 bg-red-50/50 hover:border-red-400 dark:border-red-600/30 dark:bg-red-900/10',
};

const trendColors = {
  up: 'text-green-600 dark:text-green-400',
  down: 'text-red-600 dark:text-red-400',
  flat: 'text-primary-dark/60 dark:text-dark-text-secondary',
};

export function StatCard({ label, value, icon, trend, subtitle, variant = 'default', onClick }: StatCardProps) {
  const TrendIcon = trend?.direction === 'up' ? ArrowUpRight : trend?.direction === 'down' ? ArrowDownRight : Minus;

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-dark-border dark:bg-dark-card ${variantStyles[variant]} ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
          {label}
        </p>
        {icon && <div className="text-primary">{icon}</div>}
      </div>
      <p className="mt-3 text-2xl font-bold text-primary-dark break-words tabular-nums sm:text-3xl dark:text-white">
        {value}
      </p>
      {(trend || subtitle) && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          {trend && (
            <span className={`flex items-center gap-1 font-semibold ${trendColors[trend.direction]}`}>
              <TrendIcon className="h-3.5 w-3.5" />
              {trend.value}
            </span>
          )}
          {subtitle && (
            <span className="text-primary-dark/60 dark:text-dark-text-secondary">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );
}
