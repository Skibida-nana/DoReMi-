import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('ECU-04: Interactive components use centralized NỐT Motion tokens and primitives', () => {
  const indexCss = fs.readFileSync(path.resolve('src/renderer/src/styles/index.css'), 'utf8');
  assert.match(indexCss, /@import\s+["']\.\/motion-tokens\.css["'];/);
  assert.match(indexCss, /--not-dur-fast/);
  assert.match(indexCss, /--not-ease-spring-snappy/);

  const toggle = fs.readFileSync(path.resolve('src/renderer/src/components/ToggleSwitch.tsx'), 'utf8');
  assert.match(toggle, /--not-dur-control/);
  assert.match(toggle, /--not-ease-spring-snappy/);

  const miniPlayer = fs.readFileSync(path.resolve('src/renderer/src/components/MiniPlayer.tsx'), 'utf8');
  assert.match(miniPlayer, /not-icon-btn/);
  assert.match(miniPlayer, /not-btn-press/);

  const homePage = fs.readFileSync(path.resolve('src/renderer/src/pages/HomePage.tsx'), 'utf8');
  assert.match(homePage, /not-card-interactive/);

  const profilePage = fs.readFileSync(path.resolve('src/renderer/src/pages/ProfilePage.tsx'), 'utf8');
  assert.match(profilePage, /motion-mode-\$\{modeId\}/);
  assert.match(profilePage, /'auto', 'full', 'balanced', 'lite', 'reduced'/);
});
