import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dir, '../..');
const pkgDir = path.join(repoRoot, 'qa/packaged/nrc14-cca');
const sidecarDir = path.join(pkgDir, 'sidecar');
const sidecarNmDir = path.join(sidecarDir, 'node_modules');

fs.rmSync(pkgDir, { recursive: true, force: true });
fs.mkdirSync(sidecarNmDir, { recursive: true });

const exeSrc = path.join(repoRoot, 'qa/experiments/nrc14-tauri/src-tauri/target/release/nrc14-tauri.exe');
const exeDest = path.join(pkgDir, 'NOT NRC-14 CCA Experimental.exe');
fs.copyFileSync(exeSrc, exeDest);

const sidecarSrc = path.join(repoRoot, 'qa/experiments/nrc14-tauri/src-tauri/resources/connect-sidecar.cjs');
const sidecarDest = path.join(sidecarDir, 'connect-sidecar.cjs');
fs.copyFileSync(sidecarSrc, sidecarDest);

const nodeDest = path.join(sidecarDir, 'node.exe');
fs.copyFileSync(process.execPath, nodeDest);

// Resolve runtime dependency closure of better-sqlite3, @mgz-dev/alac, qrcode
const rootDeps = ['better-sqlite3', '@mgz-dev/alac', 'qrcode'];
const visited = new Set();
const queue = [...rootDeps];
const repoNm = path.join(repoRoot, 'node_modules');

while (queue.length > 0) {
  const name = queue.shift();
  if (!name || visited.has(name)) continue;
  visited.add(name);
  const srcMod = path.join(repoNm, name);
  if (!fs.existsSync(srcMod)) continue;
  const destMod = path.join(sidecarNmDir, name);
  fs.mkdirSync(path.dirname(destMod), { recursive: true });
  fs.cpSync(srcMod, destMod, { recursive: true });

  const pkgJsonPath = path.join(srcMod, 'package.json');
  if (fs.existsSync(pkgJsonPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
}

function dirSize(p) {
  let total = 0;
  for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, entry.name);
    if (entry.isDirectory()) total += dirSize(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

const manifest = {
  builtAt: new Date().toISOString(),
  exe: { path: path.relative(repoRoot, exeDest), sizeBytes: fs.statSync(exeDest).size, sha256: sha256(exeDest) },
  sidecarScript: { path: path.relative(repoRoot, sidecarDest), sizeBytes: fs.statSync(sidecarDest).size, sha256: sha256(sidecarDest) },
  nodeBinary: { path: path.relative(repoRoot, nodeDest), sizeBytes: fs.statSync(nodeDest).size, sha256: sha256(nodeDest), version: process.version },
  copiedModules: [...visited].sort(),
  totalPackageBytes: dirSize(pkgDir),
};

fs.writeFileSync(path.join(pkgDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest, null, 2));
