import type { ReactNode } from 'react';

interface EmptyStateCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Unified editorial empty/error state surface (`NOT-UX-11`).
 */
export function EmptyStateCard({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateCardProps) {
  return (
    <div
      className={`lp-glass-panel flex flex-col items-center justify-center rounded-[18px] px-6 py-10 text-center ${className}`}
    >
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--border-glass)]"
        style={{ backgroundColor: 'rgba(var(--user-accent-rgb), 0.12)', color: 'var(--user-accent)' }}
      >
        {icon}
      </div>
      <h3 className="text-[17px] font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{action}</div>}
    </div>
  );
}
