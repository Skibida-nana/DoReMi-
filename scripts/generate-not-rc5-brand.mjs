// Generates the RC5 Adaptive Brand Identity SVG master set for NỐT ("Resonance" Vinyl Symbol).
// Writes clean, self-contained vector masters to both build/brand/ and src/renderer/src/assets/brand/.
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIRS = [
  path.resolve('build/brand'),
  path.resolve('src/renderer/src/assets/brand'),
];

/**
 * Resonance Master Symbol (Full-bleed circular vinyl geometry):
 * - Fills 93.75% of the 512x512 canvas (r=240) so 16px-32px Taskbar/Tray icons
 *   maximize optical presence with zero wasted squircle padding.
 * - Bold open resonance groove arc + crisp center label + spindle hole.
 * - High-contrast rim ensures crisp silhouette on both dark and light Windows taskbars.
 */
function buildMasterIconSvg({
  discTop = '#232738',
  discBottom = '#11131B',
  rimColor = '#A78BFA',
  rimOpacity = 0.55,
  accentStart = '#B39DFF',
  accentEnd = '#6D4AFF',
  spindleFill = '#F7F6F2',
  simplified = false,
  ariaLabel = 'NỐT',
} = {}) {
  const gradId = 'notAccentGrad';
  const discId = 'notDiscGrad';

  const grooveArc = simplified
    ? `<path d="M 102 152 A 174 174 0 1 1 154 402" fill="none" stroke="url(#${gradId})" stroke-width="38" stroke-linecap="round" />`
    : `<path d="M 100 156 A 176 176 0 1 1 158 404" fill="none" stroke="url(#${gradId})" stroke-width="32" stroke-linecap="round" />
  <path d="M 152 198 A 120 120 0 0 1 322 142" fill="none" stroke="#FFFFFF" stroke-width="12" stroke-linecap="round" opacity="0.20" />`;

  const labelRadius = simplified ? 102 : 94;
  const spindleRadius = simplified ? 34 : 30;
  const rimWidth = simplified ? 20 : 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="${ariaLabel}">
  <defs>
    <radialGradient id="${discId}" cx="35%" cy="28%" r="78%">
      <stop offset="0%" stop-color="${discTop}" />
      <stop offset="100%" stop-color="${discBottom}" />
    </radialGradient>
    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accentStart}" />
      <stop offset="100%" stop-color="${accentEnd}" />
    </linearGradient>
  </defs>
  <circle cx="256" cy="256" r="240" fill="url(#${discId})" />
  <circle cx="256" cy="256" r="233" fill="none" stroke="${rimColor}" stroke-width="${rimWidth}" stroke-opacity="${rimOpacity}" />
  ${grooveArc}
  <circle cx="256" cy="256" r="${labelRadius}" fill="url(#${gradId})" />
  <circle cx="256" cy="256" r="${spindleRadius}" fill="${spindleFill}" />
</svg>
`;
}

function buildMonoSvg({ strokeColor = '#F5F6F8', accentOpacity = 0.9 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="NỐT">
  <circle cx="256" cy="256" r="224" fill="none" stroke="${strokeColor}" stroke-width="36" />
  <path d="M 116 164 A 164 164 0 1 1 168 394" fill="none" stroke="${strokeColor}" stroke-width="32" stroke-linecap="round" opacity="${accentOpacity}" />
  <circle cx="256" cy="256" r="88" fill="${strokeColor}" />
  <circle cx="256" cy="256" r="28" fill="none" stroke="${strokeColor}" stroke-width="12" opacity="0.35" />
</svg>
`;
}

function buildTraySvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="NỐT Tray">
  <defs>
    <linearGradient id="trayGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B39DFF" />
      <stop offset="100%" stop-color="#6D4AFF" />
    </linearGradient>
  </defs>
  <circle cx="128" cy="128" r="120" fill="#151722" stroke="#A78BFA" stroke-width="16" />
  <path d="M 52 80 A 86 86 0 1 1 78 200" fill="none" stroke="url(#trayGrad)" stroke-width="20" stroke-linecap="round" />
  <circle cx="128" cy="128" r="50" fill="url(#trayGrad)" />
  <circle cx="128" cy="128" r="18" fill="#151722" />
</svg>
`;
}

function buildWordmarkSvg({ textColor = '#14161E', dotColor = '#6D4AFF' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 80" width="260" height="80" role="img" aria-label="NỐT">
  <text x="16" y="58" font-family="'Segoe UI Variable Display', 'Segoe UI', Cambria, Georgia, sans-serif" font-size="52" font-weight="700" letter-spacing="4" fill="${textColor}">NỐT<tspan fill="${dotColor}">.</tspan></text>
</svg>
`;
}

function buildHorizontalLockupSvg({
  textColor = '#14161E',
  dotColor = '#6D4AFF',
} = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 96" width="360" height="96" role="img" aria-label="NỐT">
  <defs>
    <linearGradient id="lockupGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B39DFF" />
      <stop offset="100%" stop-color="#6D4AFF" />
    </linearGradient>
  </defs>
  <g transform="translate(8,8) scale(0.15625)">
    <circle cx="256" cy="256" r="240" fill="#171A25" />
    <circle cx="256" cy="256" r="233" fill="none" stroke="#A78BFA" stroke-width="14" stroke-opacity="0.55" />
    <path d="M 100 156 A 176 176 0 1 1 158 404" fill="none" stroke="url(#lockupGrad)" stroke-width="32" stroke-linecap="round" />
    <circle cx="256" cy="256" r="94" fill="url(#lockupGrad)" />
    <circle cx="256" cy="256" r="30" fill="#F7F6F2" />
  </g>
  <text x="104" y="65" font-family="'Segoe UI Variable Display', 'Segoe UI', Cambria, Georgia, sans-serif" font-size="48" font-weight="700" letter-spacing="4" fill="${textColor}">NỐT<tspan fill="${dotColor}">.</tspan></text>
</svg>
`;
}

function buildStackedLockupSvg({ textColor = '#14161E', dotColor = '#6D4AFF' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="NỐT">
  <defs>
    <linearGradient id="stackGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B39DFF" />
      <stop offset="100%" stop-color="#6D4AFF" />
    </linearGradient>
  </defs>
  <g transform="translate(48,16) scale(0.28125)">
    <circle cx="256" cy="256" r="240" fill="#171A25" />
    <circle cx="256" cy="256" r="233" fill="none" stroke="#A78BFA" stroke-width="14" stroke-opacity="0.55" />
    <path d="M 100 156 A 176 176 0 1 1 158 404" fill="none" stroke="url(#stackGrad)" stroke-width="32" stroke-linecap="round" />
    <circle cx="256" cy="256" r="94" fill="url(#stackGrad)" />
    <circle cx="256" cy="256" r="30" fill="#F7F6F2" />
  </g>
  <text x="120" y="210" text-anchor="middle" font-family="'Segoe UI Variable Display', 'Segoe UI', Cambria, Georgia, sans-serif" font-size="40" font-weight="700" letter-spacing="4" fill="${textColor}">NỐT<tspan fill="${dotColor}">.</tspan></text>
</svg>
`;
}

const files = {
  'icon-primary-light.svg': buildMasterIconSvg({
    discTop: '#2B2F42',
    discBottom: '#161924',
    rimColor: '#6D4AFF',
    rimOpacity: 0.72,
    accentStart: '#8B5CF6',
    accentEnd: '#5B3FD9',
    spindleFill: '#FFFFFF',
  }),
  'icon-dark.svg': buildMasterIconSvg({
    discTop: '#24283A',
    discBottom: '#11131B',
    rimColor: '#A78BFA',
    rimOpacity: 0.62,
    accentStart: '#B39DFF',
    accentEnd: '#6D4AFF',
    spindleFill: '#F7F6F2',
  }),
  'icon-simplified-small.svg': buildMasterIconSvg({
    discTop: '#24283A',
    discBottom: '#12141E',
    rimColor: '#B39DFF',
    rimOpacity: 0.78,
    accentStart: '#B39DFF',
    accentEnd: '#7C5CFF',
    spindleFill: '#F7F6F2',
    simplified: true,
  }),
  'symbol-transparent.svg': buildMasterIconSvg({
    discTop: '#24283A',
    discBottom: '#11131B',
    rimColor: '#A78BFA',
    rimOpacity: 0.62,
    accentStart: '#B39DFF',
    accentEnd: '#6D4AFF',
    spindleFill: '#F7F6F2',
  }),
  'icon-mono-light.svg': buildMonoSvg({ strokeColor: '#14161E' }),
  'icon-mono-dark.svg': buildMonoSvg({ strokeColor: '#F5F6F8' }),
  'tray-icon.svg': buildTraySvg(),
  'wordmark-light.svg': buildWordmarkSvg({ textColor: '#14161E', dotColor: '#6D4AFF' }),
  'wordmark-dark.svg': buildWordmarkSvg({ textColor: '#F5F6F8', dotColor: '#A78BFA' }),
  'lockup-horizontal-light.svg': buildHorizontalLockupSvg({ textColor: '#14161E', dotColor: '#6D4AFF' }),
  'lockup-horizontal-dark.svg': buildHorizontalLockupSvg({ textColor: '#F5F6F8', dotColor: '#A78BFA' }),
  'lockup-stacked-light.svg': buildStackedLockupSvg({ textColor: '#14161E', dotColor: '#6D4AFF' }),
  'lockup-stacked-dark.svg': buildStackedLockupSvg({ textColor: '#F5F6F8', dotColor: '#A78BFA' }),
  'future-mobile-master.svg': buildMasterIconSvg(),
  'future-android-adaptive-bg.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="108" height="108"><rect width="108" height="108" fill="#12141C"/></svg>\n`,
  'future-android-adaptive-fg.svg': buildMasterIconSvg({ simplified: true }),
};

for (const dir of OUT_DIRS) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
}

console.log(`Generated ${Object.keys(files).length} NỐT RC5 brand SVG masters in ${OUT_DIRS.length} directories.`);
