import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates all NỐT brand SVG master assets:
 * 1. Primary Light Icon (Warm Ivory #EAE4D8 bg, Vinyl Black #252523 fg)
 * 2. Dark Icon (Vinyl Black #252523 bg, Warm Ivory #EAE4D8 fg)
 * 3. Monochrome Dark (transparent bg, #252523 fg)
 * 4. Monochrome Light (transparent bg, #F7F5F0 fg)
 * 5. Simplified Small Icon (optical simplification for 16-32px)
 * 6. Transparent Brand Symbol (Vinyl Black + Warm Stone accent)
 * 7. System Tray Icon (high-contrast simplified symbol)
 * 8. Full Wordmark ("nốt.")
 * 9. Horizontal Brand Lockup (symbol + "nốt.")
 * 10. Stacked Brand Lockup (symbol + "nốt." + tagline)
 * + Future platform masters (mobile master, android adaptive fg/bg, tv, auto)
 */

const OUT_BUILD_BRAND = path.resolve('build/brand');
const OUT_RENDERER_BRAND = path.resolve('src/renderer/src/assets/brand');

export const BRAND_PALETTE = {
  vinylBlack: '#252523',
  warmIvory: '#EAE4D8',
  warmStone: '#A69B87',
  paperWhite: '#F7F5F0',
};

function buildSymbolGroup({
  fg,
  accent,
  spindleHoleColor,
  simplified = false,
}) {
  // Optical center: O + vinyl record centered at (512, 624) so circumflex + acute have generous breathing room
  if (simplified) {
    // High-legibility geometry for 16px - 32px
    return `
  <g fill="none" stroke="none">
    <!-- Simplified bold O / Vinyl rim -->
    <circle cx="512" cy="628" r="236" stroke="${fg}" stroke-width="100" />
    <!-- Center label / spindle dot -->
    <circle cx="512" cy="628" r="62" fill="${fg}" />
    <!-- Crisp circumflex ^ -->
    <path d="M 358 320 L 512 194 L 666 320" stroke="${fg}" stroke-width="76" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    <!-- Crisp acute accent ´ -->
    <path d="M 650 210 L 758 122" stroke="${fg}" stroke-width="72" stroke-linecap="round" fill="none" />
  </g>`;
  }

  return `
  <g fill="none" stroke="none">
    <!-- Outer vinyl / letter O body -->
    <circle cx="512" cy="620" r="238" stroke="${fg}" stroke-width="82" />
    <!-- Subtle concentric vinyl groove -->
    <circle cx="512" cy="620" r="152" stroke="${accent}" stroke-width="18" opacity="0.85" />
    <!-- Center label ring & spindle hole -->
    <circle cx="512" cy="620" r="78" fill="${fg}" />
    <circle cx="512" cy="620" r="25" fill="${spindleHoleColor}" />
    <!-- Vietnamese circumflex ^ -->
    <path d="M 370 314 L 512 194 L 654 314" stroke="${fg}" stroke-width="60" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    <!-- Vietnamese acute accent ´ -->
    <path d="M 638 214 L 740 126" stroke="${fg}" stroke-width="56" stroke-linecap="round" fill="none" />
  </g>`;
}

function wrapIconSvg(inner, bg = null, cornerRadius = 224) {
  const bgRect = bg
    ? `  <rect x="0" y="0" width="1024" height="1024" rx="${cornerRadius}" ry="${cornerRadius}" fill="${bg}" />\n`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" role="img" aria-label="NỐT">
${bgRect}${inner}
</svg>
`;
}

function buildWordmarkSvg({ fg = BRAND_PALETTE.vinylBlack, accent = BRAND_PALETTE.warmStone, width = 420, height = 160 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 160" width="${width}" height="${height}" role="img" aria-label="nốt.">
  <text x="206" y="118" text-anchor="middle" font-family="'Cambria', 'Times New Roman', serif" font-size="112" font-weight="700" letter-spacing="-2" fill="${fg}">nố<tspan dx="-14">t</tspan><tspan dx="-2" fill="${accent}">.</tspan></text>
</svg>
`;
}

function buildHorizontalLockupSvg({ fg = BRAND_PALETTE.vinylBlack, accent = BRAND_PALETTE.warmStone, bg = 'none' } = {}) {
  const bgRect = bg !== 'none' ? `<rect width="720" height="220" rx="32" fill="${bg}" />` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 220" width="720" height="220" role="img" aria-label="NỐT — nốt.">
  ${bgRect}
  <g transform="translate(28, 20) scale(0.175)">
    ${buildSymbolGroup({ fg, accent, spindleHoleColor: bg === 'none' ? BRAND_PALETTE.warmIvory : bg })}
  </g>
  <text x="240" y="142" font-family="'Cambria', 'Times New Roman', serif" font-size="108" font-weight="700" letter-spacing="-2" fill="${fg}">nố<tspan dx="-14">t</tspan><tspan dx="-2" fill="${accent}">.</tspan></text>
</svg>
`;
}

function buildStackedLockupSvg({ fg = BRAND_PALETTE.vinylBlack, accent = BRAND_PALETTE.warmStone, bg = 'none' } = {}) {
  const bgRect = bg !== 'none' ? `<rect width="520" height="520" rx="48" fill="${bg}" />` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520" width="520" height="520" role="img" aria-label="NỐT — Chạm vào từng nốt nhạc.">
  ${bgRect}
  <g transform="translate(100, 36) scale(0.3125)">
    ${buildSymbolGroup({ fg, accent, spindleHoleColor: bg === 'none' ? BRAND_PALETTE.warmIvory : bg })}
  </g>
  <text x="260" y="424" text-anchor="middle" font-family="'Cambria', 'Times New Roman', serif" font-size="92" font-weight="700" letter-spacing="-1.5" fill="${fg}">nố<tspan dx="-12">t</tspan><tspan dx="-2" fill="${accent}">.</tspan></text>
  <text x="260" y="470" text-anchor="middle" font-family="'Segoe UI', system-ui, sans-serif" font-size="20" font-weight="500" letter-spacing="1.2" fill="${accent}">CHẠM VÀO TỪNG NỐT NHẠC.</text>
</svg>
`;
}

export function generateSvgAssets() {
  for (const dir of [OUT_BUILD_BRAND, OUT_RENDERER_BRAND]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const assets = {
    'icon-primary-light.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.warmStone,
        spindleHoleColor: BRAND_PALETTE.warmIvory,
      }),
      BRAND_PALETTE.warmIvory,
    ),
    'icon-dark.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.warmIvory,
        accent: BRAND_PALETTE.warmStone,
        spindleHoleColor: BRAND_PALETTE.vinylBlack,
      }),
      BRAND_PALETTE.vinylBlack,
    ),
    'icon-mono-dark.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.vinylBlack,
        spindleHoleColor: BRAND_PALETTE.paperWhite,
      }),
      null,
    ),
    'icon-mono-light.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.paperWhite,
        accent: BRAND_PALETTE.paperWhite,
        spindleHoleColor: BRAND_PALETTE.vinylBlack,
      }),
      null,
    ),
    'icon-simplified-small.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.vinylBlack,
        spindleHoleColor: BRAND_PALETTE.warmIvory,
        simplified: true,
      }),
      BRAND_PALETTE.warmIvory,
    ),
    'symbol-transparent.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.warmStone,
        spindleHoleColor: BRAND_PALETTE.warmIvory,
      }),
      null,
    ),
    'tray-icon.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.warmIvory,
        accent: BRAND_PALETTE.warmIvory,
        spindleHoleColor: BRAND_PALETTE.vinylBlack,
        simplified: true,
      }),
      BRAND_PALETTE.vinylBlack,
      256,
    ),
    'wordmark-light.svg': buildWordmarkSvg({
      fg: BRAND_PALETTE.vinylBlack,
      accent: BRAND_PALETTE.warmStone,
    }),
    'wordmark-dark.svg': buildWordmarkSvg({
      fg: BRAND_PALETTE.warmIvory,
      accent: BRAND_PALETTE.warmStone,
    }),
    'lockup-horizontal-light.svg': buildHorizontalLockupSvg({
      fg: BRAND_PALETTE.vinylBlack,
      accent: BRAND_PALETTE.warmStone,
    }),
    'lockup-horizontal-dark.svg': buildHorizontalLockupSvg({
      fg: BRAND_PALETTE.warmIvory,
      accent: BRAND_PALETTE.warmStone,
    }),
    'lockup-stacked-light.svg': buildStackedLockupSvg({
      fg: BRAND_PALETTE.vinylBlack,
      accent: BRAND_PALETTE.warmStone,
    }),
    'lockup-stacked-dark.svg': buildStackedLockupSvg({
      fg: BRAND_PALETTE.warmIvory,
      accent: BRAND_PALETTE.warmStone,
    }),
    // Future platform masters (branding preparation only)
    'future-mobile-master.svg': wrapIconSvg(
      buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.warmStone,
        spindleHoleColor: BRAND_PALETTE.warmIvory,
      }),
      BRAND_PALETTE.warmIvory,
      0,
    ),
    'future-android-adaptive-fg.svg': wrapIconSvg(
      `<g transform="translate(154, 154) scale(0.7)">${buildSymbolGroup({
        fg: BRAND_PALETTE.vinylBlack,
        accent: BRAND_PALETTE.warmStone,
        spindleHoleColor: BRAND_PALETTE.warmIvory,
      })}</g>`,
      null,
      0,
    ),
    'future-android-adaptive-bg.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" fill="${BRAND_PALETTE.warmIvory}"/></svg>\n`,
  };

  for (const [filename, content] of Object.entries(assets)) {
    fs.writeFileSync(path.join(OUT_BUILD_BRAND, filename), content, 'utf8');
    fs.writeFileSync(path.join(OUT_RENDERER_BRAND, filename), content, 'utf8');
  }

  return Object.keys(assets);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/generate-brand-assets.mjs')) {
  const files = generateSvgAssets();
  console.log(`Generated ${files.length} SVG brand assets in build/brand and src/renderer/src/assets/brand.`);
}
