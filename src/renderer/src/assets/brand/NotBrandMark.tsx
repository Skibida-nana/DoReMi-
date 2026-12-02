import { useId } from 'react';

interface NotSymbolProps {
  className?: string;
  size?: number;
  variant?: 'adaptive' | 'light' | 'dark' | 'mono-light' | 'mono-dark';
  accentHex?: string;
  secondaryHex?: string;
}

/**
 * NỐT Resonance Master Symbol (RC5):
 * - Stable full-bleed vinyl disc + open sound resonance arc + center label + spindle.
 * - Shape is invariant across sizes and themes; color adapts seamlessly to System Accent,
 *   Application Accent, or Light/Dark/Monochrome contexts.
 */
export function NotSymbol({
  className = '',
  size = 24,
  variant = 'adaptive',
  accentHex,
  secondaryHex,
}: NotSymbolProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `not-res-grad-${uid}`;
  const discId = `not-res-disc-${uid}`;
  const isSmall = size <= 24;

  if (variant === 'mono-light' || variant === 'mono-dark') {
    const stroke = variant === 'mono-light' ? '#14161E' : '#F5F6F8';
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        width={size}
        height={size}
        className={className}
        aria-hidden="true"
      >
        <circle cx="256" cy="256" r="224" fill="none" stroke={stroke} strokeWidth="36" />
        <path
          d="M 116 164 A 164 164 0 1 1 168 394"
          fill="none"
          stroke={stroke}
          strokeWidth="32"
          strokeLinecap="round"
          opacity="0.9"
        />
        <circle cx="256" cy="256" r="88" fill={stroke} />
        <circle cx="256" cy="256" r="28" fill="none" stroke={stroke} strokeWidth="12" opacity="0.35" />
      </svg>
    );
  }

  const startColor =
    accentHex ??
    (variant === 'light'
      ? '#7C5CFF'
      : variant === 'dark'
        ? '#B39DFF'
        : 'var(--brand-accent, var(--user-accent, #8B5CF6))');

  const endColor =
    secondaryHex ??
    (variant === 'light'
      ? '#5B3FD9'
      : variant === 'dark'
        ? '#6D4AFF'
        : 'var(--brand-accent-secondary, var(--accent-primary, #6D4AFF))');

  const discTop = variant === 'light' ? '#2B2F42' : '#24283A';
  const discBottom = variant === 'light' ? '#161924' : '#11131B';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={discId} cx="35%" cy="28%" r="78%">
          <stop offset="0%" stopColor={discTop} />
          <stop offset="100%" stopColor={discBottom} />
        </radialGradient>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={startColor} />
          <stop offset="100%" stopColor={endColor} />
        </linearGradient>
      </defs>
      <circle cx="256" cy="256" r="240" fill={`url(#${discId})`} />
      <circle
        cx="256"
        cy="256"
        r="233"
        fill="none"
        stroke={startColor}
        strokeWidth={isSmall ? 20 : 14}
        strokeOpacity={variant === 'light' ? 0.72 : 0.62}
      />
      <path
        d={isSmall ? 'M 102 152 A 174 174 0 1 1 154 402' : 'M 100 156 A 176 176 0 1 1 158 404'}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={isSmall ? 38 : 32}
        strokeLinecap="round"
      />
      {!isSmall && (
        <path
          d="M 152 198 A 120 120 0 0 1 322 142"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.2"
        />
      )}
      <circle cx="256" cy="256" r={isSmall ? 102 : 94} fill={`url(#${gradId})`} />
      <circle cx="256" cy="256" r={isSmall ? 34 : 30} fill="#F7F6F2" />
    </svg>
  );
}

interface NotWordmarkProps {
  className?: string;
  showDot?: boolean;
}

/**
 * Clean display wordmark preserving Vietnamese diacritics (NỐT).
 */
export function NotWordmark({ className = '', showDot = true }: NotWordmarkProps) {
  return (
    <span
      className={`font-display text-[15px] font-semibold tracking-[0.12em] ${className}`}
      aria-label="NỐT"
    >
      NỐT
      {showDot && (
        <span style={{ color: 'var(--brand-accent, var(--user-accent, #8B5CF6))' }}>.</span>
      )}
    </span>
  );
}
