import { Disc3 } from 'lucide-react';

interface NotSymbolProps {
  className?: string;
  size?: number;
  variant?: 'adaptive' | 'light' | 'dark';
  accentHex?: string;
}

/**
 * Restored classic Vinyl Disc brand symbol (pre-RC2 identity),
 * inheriting the active accent or theme foreground while preserving NỐT display-name compatibility.
 */
export function NotSymbol({
  className = '',
  size = 22,
  variant = 'adaptive',
  accentHex,
}: NotSymbolProps) {
  const color =
    accentHex ??
    (variant === 'light'
      ? '#6D28D9'
      : variant === 'dark'
        ? '#A78BFA'
        : 'var(--user-accent, #8B5CF6)');

  return (
    <Disc3
      size={size}
      strokeWidth={1.85}
      className={className}
      style={{ color }}
      aria-hidden="true"
    />
  );
}

interface NotWordmarkProps {
  className?: string;
}

/**
 * Clean display wordmark matching the restored pre-RC2 header typography.
 */
export function NotWordmark({ className = '' }: NotWordmarkProps) {
  return (
    <span
      className={`font-display text-[15px] font-semibold tracking-[0.12em] ${className}`}
      aria-label="NỐT"
    >
      NỐT
    </span>
  );
}
