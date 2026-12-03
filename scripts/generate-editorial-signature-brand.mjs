import fs from 'node:fs';
import path from 'node:path';

const nPath =
  'M 56 82 L 84 82 L 84 98 C 94 84, 109 78, 126 78 C 152 78, 168 95, 168 124 L 168 184 L 140 184 L 140 127 C 140 110, 131 102, 117 102 C 100 102, 84 113, 84 132 L 84 184 L 56 184 Z';
const nSmallPath =
  'M 54 74 L 88 74 L 88 92 C 100 76, 116 70, 134 70 C 164 70, 182 88, 182 122 L 182 188 L 148 188 L 148 126 C 148 108, 138 100, 122 100 C 104 100, 88 112, 88 134 L 88 188 L 54 188 Z';

const wordmarkPaths = (fg, dot) => `
  <path fill="${fg}" fill-rule="evenodd" d="M 68 98 L 96 98 L 96 113 C 106 99, 121 94, 138 94 C 164 94, 180 110, 180 138 L 180 198 L 152 198 L 152 141 C 152 125, 143 117, 129 117 C 112 117, 96 128, 96 147 L 96 198 L 68 198 Z"/>
  <path fill="${fg}" fill-rule="evenodd" d="M 256 94 C 289 94, 312 116, 312 147 C 312 178, 289 200, 256 200 C 223 200, 200 178, 200 147 C 200 116, 223 94, 256 94 Z M 256 116 C 238 116, 228 129, 228 147 C 228 165, 238 178, 256 178 C 274 178, 284 165, 284 147 C 284 129, 274 116, 256 116 Z"/>
  <path fill="${fg}" d="M 256 50 L 288 82 L 271 82 L 256 67 L 241 82 L 224 82 Z"/>
  <path fill="${fg}" d="M 300 28 L 318 28 L 292 60 L 278 60 Z"/>
  <path fill="${fg}" d="M 346 62 L 374 62 L 374 98 L 400 98 L 400 119 L 374 119 L 374 165 C 374 175, 379 178, 389 178 L 402 178 L 402 199 C 394 200, 386 200, 380 200 C 356 200, 346 188, 346 167 L 346 119 L 328 119 L 328 98 L 346 98 Z"/>
  <circle cx="438" cy="183" r="17" fill="${dot}"/>`;

const wrap256 = (title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><title>${title}</title>${body}</svg>\n`;
const wrapWm = (title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 256" width="540" height="256"><title>${title}</title>${body}</svg>\n`;

const files = {
  'icon-primary-light.svg': wrap256(
    'n. — Primary Icon',
    `<rect x="12" y="12" width="232" height="232" rx="52" fill="#17191D"/><path fill="#F4F4F2" d="${nPath}"/><circle cx="192" cy="167" r="17" fill="#A69B87"/>`,
  ),
  'icon-dark.svg': wrap256(
    'n. — Light Icon',
    `<rect x="12" y="12" width="232" height="232" rx="52" fill="#F4F4F2"/><path fill="#17191D" d="${nPath}"/><circle cx="192" cy="167" r="17" fill="#A69B87"/>`,
  ),
  'icon-mono-dark.svg': wrap256(
    'n. — Mono Dark',
    `<path fill="#F4F4F2" d="${nSmallPath}"/><circle cx="204" cy="168" r="19" fill="#F4F4F2"/>`,
  ),
  'icon-mono-light.svg': wrap256(
    'n. — Mono Light',
    `<path fill="#17191D" d="${nSmallPath}"/><circle cx="204" cy="168" r="19" fill="#17191D"/>`,
  ),
  'icon-simplified-small.svg': wrap256(
    'n. — Simplified 16px',
    `<rect x="8" y="8" width="240" height="240" rx="56" fill="#17191D"/><path fill="#F4F4F2" d="${nSmallPath}"/><circle cx="204" cy="168" r="20" fill="#A69B87"/>`,
  ),
  'symbol-transparent.svg': wrap256(
    'n. — Transparent Symbol',
    `<path fill="#17191D" d="${nPath}"/><circle cx="192" cy="167" r="17" fill="#A69B87"/>`,
  ),
  'tray-icon.svg': wrap256(
    'n. — Tray Icon',
    `<rect x="8" y="8" width="240" height="240" rx="56" fill="#17191D"/><path fill="#F4F4F2" d="${nSmallPath}"/><circle cx="204" cy="168" r="20" fill="#A69B87"/>`,
  ),
  'wordmark-light.svg': wrapWm('nốt. — Wordmark Light', wordmarkPaths('#17191D', '#A69B87')),
  'wordmark-dark.svg': wrapWm('nốt. — Wordmark Dark', wordmarkPaths('#F4F4F2', '#A69B87')),
  'lockup-horizontal-light.svg': wrapWm('nốt. — Lockup Light', wordmarkPaths('#17191D', '#A69B87')),
  'lockup-horizontal-dark.svg': wrapWm('nốt. — Lockup Dark', wordmarkPaths('#F4F4F2', '#A69B87')),
  'lockup-stacked-light.svg': wrapWm('nốt. — Stacked Light', wordmarkPaths('#17191D', '#A69B87')),
  'lockup-stacked-dark.svg': wrapWm('nốt. — Stacked Dark', wordmarkPaths('#F4F4F2', '#A69B87')),
  'future-mobile-master.svg': wrap256(
    'n. — Future Mobile Master',
    `<rect width="256" height="256" rx="56" fill="#17191D"/><path fill="#F4F4F2" d="${nPath}"/><circle cx="192" cy="167" r="17" fill="#A69B87"/>`,
  ),
  'future-android-adaptive-fg.svg': wrap256(
    'n. — Android Adaptive FG',
    `<path fill="#F4F4F2" d="${nPath}"/><circle cx="192" cy="167" r="17" fill="#A69B87"/>`,
  ),
  'future-android-adaptive-bg.svg': wrap256(
    'n. — Android Adaptive BG',
    `<rect width="256" height="256" fill="#17191D"/>`,
  ),
};

for (const dir of ['build/brand', 'src/renderer/src/assets/brand']) {
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
}
console.log('SYNCED_16_BRAND_SVGS');
