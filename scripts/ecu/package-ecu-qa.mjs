import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..', '..');

function parseArgs(argv) {
  let outputDir = 'qa/packaged/ecu02-qa';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outputDir = argv[i + 1];
      i += 1;
    }
  }
  return { outputDir };
}

function run(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

const { outputDir } = parseArgs(process.argv.slice(2));
const stagingDir = path.join(projectRoot, 'qa', 'staging', 'ecu-qa');
const absOutputDir = path.resolve(projectRoot, outputDir);

fs.rmSync(stagingDir, { recursive: true, force: true });
fs.mkdirSync(stagingDir, { recursive: true });

for (const dir of ['out', 'build', 'resources']) {
  fs.cpSync(path.join(projectRoot, dir), path.join(stagingDir, dir), { recursive: true });
}
for (const file of ['package.json', 'package-lock.json', 'THIRD_PARTY_NOTICES.md']) {
  fs.copyFileSync(path.join(projectRoot, file), path.join(stagingDir, file));
}

// Install clean production dependency closure (no junction, no devDependencies)
run('npm', ['ci', '--omit=dev', '--ignore-scripts'], stagingDir);

const builderConfig = `appId: com.notmusic.desktop.ecu-qa
productName: NỐT ECU QA
copyright: Copyright © 2026 NỐT
electronVersion: "45.4.1"

directories:
  buildResources: build
  output: ${absOutputDir.replace(/\\/g, '/')}

files:
  - out/**/*
  - package.json
  - "!*.md"
  - "!**/*.map"

asar: true
asarUnpack:
  - "node_modules/better-sqlite3/**"

extraResources:
  - from: THIRD_PARTY_NOTICES.md
    to: THIRD_PARTY_NOTICES.md
  - from: resources/codecs/manifest.json
    to: codecs/manifest.json
  - from: build/icon.ico
    to: icon.ico
  - from: build/brand/raster
    to: brand
    filter:
      - icon-64.png
      - icon-light-64.png
      - icon-256.png
      - icon-light-256.png
  - from: build/tray.ico
    to: tray/tray.ico
  - from: build/tray.png
    to: tray/tray.png

npmRebuild: false

win:
  executableName: NOT-ECU-QA
  icon: build/icon.ico
  target:
    - target: dir
      arch:
        - x64
  requestedExecutionLevel: asInvoker

publish: null
`;

fs.writeFileSync(path.join(stagingDir, 'ecu-qa-staged-builder.yml'), builderConfig, 'utf8');

const electronBuilderBin = path.join(projectRoot, 'node_modules', '.bin', 'electron-builder.cmd');
run(electronBuilderBin, ['--win', '--config', 'ecu-qa-staged-builder.yml'], stagingDir);
console.log(`[package-ecu-qa] Packaged successfully to ${absOutputDir}`);
