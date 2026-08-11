import Link from 'next/link';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center animate-fade-in">
      <div className="rounded-full bg-brand/10 dark:bg-brand/15 p-8 mb-6 shadow-inner">
        <Icon className="w-24 h-24 text-brand/30 dark:text-brand/40" />
      </div>
      <h3 className="text-2xl font-semibold text-brand-dark/70 dark:text-dark-text mb-3">
        {title}
      </h3>
      <p className="text-brand-dark/50 dark:text-dark-text-secondary max-w-md mb-8 leading-relaxed">
        {description}
      </p>
      {actionLabel && (actionHref || onAction) && (
        actionHref ? (
          <Link
            href={actionHref}
            className="btn-primary inline-flex items-center gap-2"
          >
            {actionLabel}
          </Link>
        ) : (
          <button
            onClick={onAction}
            className="btn-primary inline-flex items-center gap-2"
          >
            {actionLabel}
          </button>
        )
      )}
    </div>
  );
}
