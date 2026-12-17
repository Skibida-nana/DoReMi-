export interface DisplayTitleTypographyStyle {
  fontSize: string;
  lineHeight: number;
  maxLines: 2 | 3;
}

/**
 * Computes responsive display typography for Now Playing & Focus Player track titles.
 *
 * Ensures long multi-word titles and stacked Vietnamese diacritics / descenders
 * (e.g. `Ầ`, `Ố`, `đ`, `p`, `g`, `y`) wrap cleanly without vertical clipping or mid-glyph slicing.
 */
export function resolveNowPlayingTitleTypography(
  title: string,
  mode: 'standard' | 'focus',
): DisplayTitleTypographyStyle {
  const normalizedLen = Array.from((title ?? '').normalize('NFC').trim()).length;

  if (mode === 'standard') {
    if (normalizedLen <= 18) {
      return {
        fontSize: 'clamp(36px, 4.4vw, 88px)',
        lineHeight: 1.14,
        maxLines: 3,
      };
    }
    if (normalizedLen <= 34) {
      return {
        fontSize: 'clamp(30px, 3.3vw, 64px)',
        lineHeight: 1.18,
        maxLines: 3,
      };
    }
    if (normalizedLen <= 54) {
      return {
        fontSize: 'clamp(25px, 2.5vw, 46px)',
        lineHeight: 1.22,
        maxLines: 3,
      };
    }
    return {
      fontSize: 'clamp(21px, 2.0vw, 34px)',
      lineHeight: 1.25,
      maxLines: 3,
    };
  }

  // Focus mode (large radial editorial typography next to spinning vinyl)
  if (normalizedLen <= 20) {
    return {
      fontSize: 'clamp(48px, 4.2vw, 80px)',
      lineHeight: 1.18,
      maxLines: 3,
    };
  }
  if (normalizedLen <= 34) {
    return {
      fontSize: 'clamp(36px, 3.1vw, 54px)',
      lineHeight: 1.2,
      maxLines: 3,
    };
  }
  if (normalizedLen <= 56) {
    return {
      fontSize: 'clamp(28px, 2.45vw, 42px)',
      lineHeight: 1.22,
      maxLines: 3,
    };
  }
  return {
    fontSize: 'clamp(24px, 2.05vw, 34px)',
    lineHeight: 1.25,
    maxLines: 3,
  };
}
