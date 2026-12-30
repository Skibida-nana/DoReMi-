import { HardDrive, Radio, WifiOff } from 'lucide-react';

export type AdaptiveSourceBadgeKind = 'local' | 'host' | 'local-and-host' | 'offline';

export function AdaptiveSourceBadge({ kind }: { kind: AdaptiveSourceBadgeKind }) {
  if (kind === 'local-and-host') {
    return (
      <span
        data-testid="adaptive-source-badge"
        data-source-kind={kind}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
      >
        <HardDrive className="h-2.5 w-2.5" />
        <span>Local + Host</span>
      </span>
    );
  }
  if (kind === 'local') {
    return (
      <span
        data-testid="adaptive-source-badge"
        data-source-kind={kind}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
      >
        <HardDrive className="h-2.5 w-2.5" />
        <span>Local</span>
      </span>
    );
  }
  if (kind === 'host') {
    return (
      <span
        data-testid="adaptive-source-badge"
        data-source-kind={kind}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
      >
        <Radio className="h-2.5 w-2.5" />
        <span>Host</span>
      </span>
    );
  }
  return (
    <span
      data-testid="adaptive-source-badge"
      data-source-kind={kind}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
    >
      <WifiOff className="h-2.5 w-2.5" />
      <span>Offline</span>
    </span>
  );
}
