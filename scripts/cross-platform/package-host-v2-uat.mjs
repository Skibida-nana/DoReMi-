import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..', '..');
const outDir = path.join(projectRoot, 'release', 'windows-host-v2-uat');
const candidateVersion = '1.3.0-hostv2.1';

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toUpperCase();
}

function run(cmd, args, cwd = projectRoot) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

function gitText(args) {
  return execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' }).trim();
}

// 1. Verify Stable v1.2.0 checksums before packaging
const v120ShaPath = path.join(projectRoot, 'release', 'v1.2.0', 'SHA256SUMS.txt');
const v120Before = fs.existsSync(v120ShaPath) ? fs.readFileSync(v120ShaPath, 'utf8') : null;

// 2. Clean only the isolated UAT output directory
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 3. Ensure fresh build & electron binary
run('npm', ['run', 'build']);
run('npm', ['run', 'ensure:electron']);

// 4. Package via electron-builder into release/windows-host-v2-uat
run('npx', [
  'electron-builder',
  '--win',
  '--config',
  'scripts/cross-platform/host-v2-uat-electron-builder.yml',
  `-c.extraMetadata.version=${candidateVersion}`,
]);

// 5. Write safe UAT launcher that forces --host-v2-uat isolated profile
const launcherPath = path.join(outDir, 'Launch-NOT-Host-v2-UAT.cmd');
const launcherBody = [
  '@echo off',
  'setlocal',
  'set "SCRIPT_DIR=%~dp0"',
  'echo Starting NOT Host v2.0 UAT Candidate with isolated profile (%APPDATA%\\NOT-Host-v2-UAT)...',
  'start "" "%SCRIPT_DIR%win-unpacked\\NOT-Host-v2-UAT.exe" --host-v2-uat',
  'endlocal',
  '',
].join('\r\n');
fs.writeFileSync(launcherPath, launcherBody, 'utf8');

// 6. Compute SHA256SUMS.txt and build-provenance.json
const artifactFiles = [
  `NOT-${candidateVersion}-x64-portable.exe`,
  `NOT-${candidateVersion}-x64-portable.zip`,
  path.join('win-unpacked', 'NOT-Host-v2-UAT.exe'),
  path.join('win-unpacked', 'resources', 'app.asar'),
  path.join('win-unpacked', 'resources', 'nrc04', 'addon.node'),
];

const shaLines = [];
const artifactMeta = {};
for (const rel of artifactFiles) {
  const abs = path.join(outDir, rel);
  if (!fs.existsSync(abs)) {
    throw new Error(`Expected packaged artifact missing: ${abs}`);
  }
  const sha = sha256File(abs);
  const bytes = fs.statSync(abs).size;
  shaLines.push(`${sha}  ${rel.replace(/\\/g, '/')}`);
  artifactMeta[rel.replace(/\\/g, '/')] = { sha256: sha, bytes };
}
fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), `${shaLines.join('\n')}\n`, 'utf8');

const statusLines = gitText(['status', '--short'])
  .split(/\r?\n/)
  .filter(Boolean);
const dirtyManifest = [];
for (const line of statusLines) {
  const fileRel = line.slice(3).trim();
  const abs = path.join(projectRoot, fileRel);
  if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
    dirtyManifest.push({ path: fileRel.replace(/\\/g, '/'), status: line.slice(0, 2).trim(), sha256: sha256File(abs) });
  }
}

const provenance = {
  candidateName: 'NOT Windows Host v2.0 UAT Candidate',
  version: candidateVersion,
  apiVersion: 2,
  isolatedUserDataDir: '%APPDATA%\\NOT-Host-v2-UAT',
  gitBranch: gitText(['branch', '--show-current']),
  gitHeadCommit: gitText(['rev-parse', 'HEAD']),
  generatedAt: new Date().toISOString(),
  dirtyWorkingTreeFiles: dirtyManifest,
  artifacts: artifactMeta,
};
fs.writeFileSync(path.join(outDir, 'build-provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');

// 7. Confirm Stable v1.2.0 SHA256SUMS.txt untouched
if (v120Before !== null) {
  const v120After = fs.readFileSync(v120ShaPath, 'utf8');
  if (v120Before !== v120After) {
    throw new Error('CRITICAL: release/v1.2.0/SHA256SUMS.txt changed during packaging!');
  }
}

console.log(`[package-host-v2-uat] OK -> ${outDir}`);
