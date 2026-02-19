'use client';

export default function SkeletonLoader({ type = 'card' }: { type?: 'card' | 'metric' | 'list' | 'table' }) {
  if (type === 'metric') {
    return (
      <div className="bg-white dark:bg-dark-bg rounded-lg p-4 border dark:border-dark-border animate-pulse">
        <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4 mb-3"></div>
        <div className="h-8 bg-slate-300 dark:bg-slate-600 rounded w-1/2"></div>
      </div>
    );
  }

  if (type === 'list') {
    return (
      <div className="space-y-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="bg-white dark:bg-dark-card rounded-lg p-4 border dark:border-dark-border animate-pulse">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-slate-200 dark:bg-slate-700 rounded-full"></div>
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/2"></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'table') {
    return (
      <div className="space-y-2">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="grid grid-cols-6 gap-4 p-3 bg-white dark:bg-dark-card rounded border dark:border-dark-border animate-pulse">
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  // Default: card
  return (
    <div className="bg-white dark:bg-dark-card rounded-lg p-6 border dark:border-dark-border shadow animate-pulse">
      <div className="flex items-start gap-4 mb-4">
        <div className="w-10 h-10 bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
        <div className="flex-1 space-y-3">
          <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-1/3"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-2/3"></div>
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded"></div>
        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-5/6"></div>
        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-4/6"></div>
      </div>
      <div className="flex gap-2 mt-4">
        <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded flex-1"></div>
        <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded flex-1"></div>
      </div>
    </div>
  );
}
