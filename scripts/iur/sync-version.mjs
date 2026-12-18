import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const targetVersion = args.find((a) => !a.startsWith('-'));

  const pkgPath = path.join(projectRoot, 'package.json');
  const lockPath = path.join(projectRoot, 'package-lock.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));

  if (checkOnly) {
    if (!SEMVER_RE.test(pkg.version)) {
      console.error(`[sync-version] Invalid SemVer in package.json: ${pkg.version}`);
      process.exit(1);
    }
    if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) {
      console.error(
        `[sync-version] Version mismatch: package.json=${pkg.version}, lock.version=${lock.version}, lock.packages[""].version=${lock.packages?.['']?.version}`
      );
      process.exit(1);
    }
    console.log(`[sync-version] OK (${pkg.version} synchronized across package.json and package-lock.json)`);
    return;
  }

  if (!targetVersion || !SEMVER_RE.test(targetVersion)) {
    console.error(`[sync-version] Usage: node scripts/iur/sync-version.mjs <X.Y.Z[-prerelease]> | --check`);
    console.error(`[sync-version] Rejected invalid SemVer: ${targetVersion ?? '(missing)'}`);
    process.exit(1);
  }

  const changed = [];
  if (pkg.version !== targetVersion) {
    pkg.version = targetVersion;
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    changed.push('package.json');
  }

  let lockChanged = false;
  if (lock.version !== targetVersion) {
    lock.version = targetVersion;
    lockChanged = true;
  }
  if (lock.packages?.[''] && lock.packages[''].version !== targetVersion) {
    lock.packages[''].version = targetVersion;
    lockChanged = true;
  }
  if (lockChanged) {
    fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
    changed.push('package-lock.json');
  }

  console.log(
    changed.length > 0
      ? `[sync-version] Updated version to ${targetVersion} in: ${changed.join(', ')}`
      : `[sync-version] Already at ${targetVersion} (no files changed)`
  );
}

main();
