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
      <div className="rounded-full bg-gradient-to-br from-primary/5 to-primary/10 dark:from-primary/10 dark:to-primary/20 p-8 mb-6 shadow-inner">
        <Icon className="w-24 h-24 text-primary/30 dark:text-primary/40" />
      </div>
      <h3 className="text-2xl font-semibold text-primary-dark/70 dark:text-dark-text mb-3">
        {title}
      </h3>
      <p className="text-primary-dark/50 dark:text-dark-text-secondary max-w-md mb-8 leading-relaxed">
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
