interface NotSymbolProps {
  className?: string;
  size?: number;
  variant?: 'adaptive' | 'light' | 'dark' | 'mono-light' | 'mono-dark';
  accentHex?: string;
  secondaryHex?: string;
}

/**
 * NỐT Editorial Signature Monogram (`n.`):
 * - Outlined geometric letterform `n` + signature period `.` inside a continuous squircle.
 * - Adapts seamlessly across Light/Dark/Monochrome/System-Accent contexts while preserving
 *   the Editorial Signature silhouette at 16–256px.
 */
export function NotSymbol({
  className = '',
  size = 24,
  variant = 'adaptive',
  accentHex,
}: NotSymbolProps) {
  const isSmall = size <= 24;

  if (variant === 'mono-light' || variant === 'mono-dark') {
    const fg = variant === 'mono-light' ? '#17191D' : '#F4F4F2';
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        width={size}
        height={size}
        className={className}
        aria-hidden="true"
      >
        <path
          fill={fg}
          d="M 56 76 L 86 76 L 86 94 C 98 78, 114 72, 132 72 C 160 72, 178 90, 178 122 L 178 188 L 148 188 L 148 126 C 148 108, 138 100, 122 100 C 104 100, 86 112, 86 134 L 86 188 L 56 188 Z"
        />
        <circle cx="204" cy="170" r={isSmall ? 20 : 18} fill={fg} />
      </svg>
    );
  }

  const tileBg = variant === 'light' ? '#F4F4F2' : '#17191D';
  const letterFg = variant === 'light' ? '#17191D' : '#F4F4F2';
  const dotColor =
    accentHex ??
    (variant === 'adaptive'
      ? 'var(--brand-warm-stone, #A69B87)'
      : '#A69B87');

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    >
      <rect x="10" y="10" width="236" height="236" rx="54" fill={tileBg} />
      <path
        fill={letterFg}
        d={
          isSmall
            ? 'M 54 74 L 88 74 L 88 92 C 100 76, 116 70, 134 70 C 164 70, 182 88, 182 122 L 182 188 L 148 188 L 148 126 C 148 108, 138 100, 122 100 C 104 100, 88 112, 88 134 L 88 188 L 54 188 Z'
            : 'M 56 82 L 84 82 L 84 98 C 94 84, 109 78, 126 78 C 152 78, 168 95, 168 124 L 168 184 L 140 184 L 140 127 C 140 110, 131 102, 117 102 C 100 102, 84 113, 84 132 L 84 184 L 56 184 Z'
        }
      />
      <circle cx={isSmall ? 204 : 192} cy={isSmall ? 168 : 167} r={isSmall ? 20 : 17} fill={dotColor} />
    </svg>
  );
}

interface NotWordmarkProps {
  className?: string;
  showDot?: boolean;
  height?: number;
}

/**
 * Self-contained outlined SVG wordmark (`nốt.`) — Editorial Signature.
 * Zero live `<text>`, invariant across Windows font configurations.
 */
export function NotWordmark({ className = '', showDot = true, height = 22 }: NotWordmarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 480 256"
      height={height}
      className={className}
      role="img"
      aria-label="nốt."
    >
      <title>nốt.</title>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M 48 98 L 76 98 L 76 113 C 86 99, 101 94, 118 94 C 144 94, 160 110, 160 138 L 160 198 L 132 198 L 132 141 C 132 125, 123 117, 109 117 C 92 117, 76 128, 76 147 L 76 198 L 48 198 Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M 236 94 C 269 94, 292 116, 292 147 C 292 178, 269 200, 236 200 C 203 200, 180 178, 180 147 C 180 116, 203 94, 236 94 Z M 236 116 C 218 116, 208 129, 208 147 C 208 165, 218 178, 236 178 C 254 178, 264 165, 264 147 C 264 129, 254 116, 236 116 Z"
      />
      <path fill="currentColor" d="M 236 50 L 268 82 L 251 82 L 236 67 L 221 82 L 204 82 Z" />
      <path fill="currentColor" d="M 280 28 L 298 28 L 272 60 L 258 60 Z" />
      <path
        fill="currentColor"
        d="M 326 62 L 354 62 L 354 98 L 380 98 L 380 119 L 354 119 L 354 165 C 354 175, 359 178, 369 178 L 382 178 L 382 199 C 374 200, 366 200, 360 200 C 336 200, 326 188, 326 167 L 326 119 L 308 119 L 308 98 L 326 98 Z"
      />
      {showDot && (
        <circle cx="418" cy="183" r="17" fill="var(--brand-warm-stone, #A69B87)" />
      )}
    </svg>
  );
}
