import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');

function parseArgs(argv) {
  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  const opts = {
    dir: path.join(projectRoot, 'release'),
    version: pkg.version,
    channel: 'stable',
    smoke: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      opts.dir = path.resolve(projectRoot, argv[++i]);
    } else if (argv[i] === '--version' && argv[i + 1]) {
      opts.version = argv[++i];
    } else if (argv[i] === '--channel' && argv[i + 1]) {
      opts.channel = argv[++i];
    } else if (argv[i] === '--smoke') {
      opts.smoke = true;
    }
  }
  return opts;
}

function sha512Base64(filePath) {
  const hash = createHash('sha512');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('base64');
}

function sha256Hex(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const errors = [];

  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(opts.version)) {
    errors.push(`Invalid SemVer version: ${opts.version}`);
  }
  if (opts.channel === 'stable' && opts.version.includes('-')) {
    errors.push(`Stable channel cannot publish prerelease version: ${opts.version}`);
  }
  if (opts.channel === 'beta' && !opts.version.includes('-beta')) {
    errors.push(`Beta channel expects -beta prerelease version, got: ${opts.version}`);
  }

  const setupName = `NOT-${opts.version}-x64-setup.exe`;
  const setupPath = path.join(opts.dir, setupName);
  const blockmapPath = path.join(opts.dir, `${setupName}.blockmap`);
  let ymlFileName = opts.channel === 'beta' ? 'beta.yml' : opts.channel === 'dev' ? 'dev.yml' : 'latest.yml';
  let ymlPath = path.join(opts.dir, ymlFileName);
  if (opts.channel === 'dev' && !fs.existsSync(ymlPath)) {
    const fallbackLatest = path.join(opts.dir, 'latest.yml');
    if (fs.existsSync(fallbackLatest)) {
      ymlFileName = 'latest.yml';
      ymlPath = fallbackLatest;
    }
  }
  const appUpdateYmlPath = path.join(opts.dir, 'win-unpacked', 'resources', 'app-update.yml');
  const nrcAddonPath = path.join(opts.dir, 'win-unpacked', 'resources', 'nrc04', 'addon.node');
  const appAsarPath = path.join(opts.dir, 'win-unpacked', 'resources', 'app.asar');
  const unpackedExe = path.join(opts.dir, 'win-unpacked', 'NOT.exe');

  if (!fs.existsSync(setupPath) || fs.statSync(setupPath).size <= 0) {
    errors.push(`Missing or empty installer: ${setupPath}`);
  }
  if (!fs.existsSync(blockmapPath) || fs.statSync(blockmapPath).size <= 0) {
    errors.push(`Missing or empty blockmap: ${blockmapPath}`);
  } else {
    try {
      const bm = JSON.parse(gunzipSync(fs.readFileSync(blockmapPath)).toString('utf8'));
      if (bm.version !== '2' || !Array.isArray(bm.files) || bm.files.length === 0) {
        errors.push(`Invalid blockmap structure in ${blockmapPath}`);
      }
    } catch (err) {
      errors.push(`Corrupt blockmap ${blockmapPath}: ${err.message}`);
    }
  }

  if (!fs.existsSync(ymlPath)) {
    errors.push(`Missing channel metadata: ${ymlPath}`);
  } else if (fs.existsSync(setupPath)) {
    const ymlText = fs.readFileSync(ymlPath, 'utf8');
    const actualSha512 = sha512Base64(setupPath);
    if (!ymlText.includes(`version: ${opts.version}`)) {
      errors.push(`${ymlFileName} version mismatch (expected ${opts.version})`);
    }
    if (!ymlText.includes(setupName)) {
      errors.push(`${ymlFileName} missing reference to ${setupName}`);
    }
    if (!ymlText.includes(actualSha512)) {
      errors.push(`${ymlFileName} sha512 does not match ${setupName}`);
    }
  }

  if (!fs.existsSync(appAsarPath) || fs.statSync(appAsarPath).size <= 0) {
    errors.push(`Missing packaged app.asar at ${appAsarPath}`);
  }
  if (!fs.existsSync(nrcAddonPath) || fs.statSync(nrcAddonPath).size <= 0) {
    errors.push(`Missing Rust Native Core addon.node at ${nrcAddonPath}`);
  }

  if (!fs.existsSync(appUpdateYmlPath)) {
    errors.push(`Missing embedded app-update.yml at ${appUpdateYmlPath}`);
  } else {
    const appUpdateText = fs.readFileSync(appUpdateYmlPath, 'utf8');
    if (!appUpdateText.includes('provider: github') || !appUpdateText.includes('owner: Skibida-nana') || !appUpdateText.includes('repo: DoReMi-')) {
      errors.push(`app-update.yml missing expected GitHub feed configuration`);
    }
    if (/ghp_|github_pat_|token:/i.test(appUpdateText)) {
      errors.push(`SECURITY: Potential token detected in app-update.yml`);
    }
  }

  const sumsPath = path.join(opts.dir, 'SHA256SUMS.txt');
  if (fs.existsSync(sumsPath)) {
    const lines = fs.readFileSync(sumsPath, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      const [expectedHash, fileName] = line.trim().split(/\s+/);
      const target = path.join(opts.dir, fileName);
      if (!fs.existsSync(target)) {
        errors.push(`SHA256SUMS entry missing file: ${fileName}`);
      } else if (sha256Hex(target) !== expectedHash.toLowerCase()) {
        errors.push(`SHA256SUMS mismatch for ${fileName}`);
      }
    }
  }

  if (opts.smoke) {
    const unpackedExe = path.join(opts.dir, 'win-unpacked', 'NOT.exe');
    if (!fs.existsSync(unpackedExe)) {
      errors.push(`Missing unpacked executable for smoke test: ${unpackedExe}`);
    } else {
      const res = spawnSync(process.execPath, [path.join(projectRoot, 'scripts', 'smoke-electron.mjs'), '--exe', unpackedExe], {
        cwd: projectRoot,
        encoding: 'utf8',
        timeout: 45_000,
      });
      if (res.status !== 0) {
        errors.push(`Packaged smoke test failed: ${res.stderr || res.stdout}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('[release-preflight] FAILED:\n - ' + errors.join('\n - '));
    process.exit(1);
  }

  // Write build-provenance.json for FIX1-10 auditability
  let gitSha = 'unknown';
  let gitBranch = 'unknown';
  try {
    gitSha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).stdout.trim() || 'unknown';
    gitBranch = spawnSync('git', ['branch', '--show-current'], { cwd: projectRoot, encoding: 'utf8' }).stdout.trim() || 'unknown';
  } catch {
    // non-fatal
  }
  const provenance = {
    version: opts.version,
    channel: opts.channel,
    gitCommitSha: gitSha,
    gitBranch,
    generatedAt: new Date().toISOString(),
    artifacts: {
      setupExe: { file: setupName, sha256: sha256Hex(setupPath), bytes: fs.statSync(setupPath).size },
      appAsar: { sha256: sha256Hex(appAsarPath), bytes: fs.statSync(appAsarPath).size },
      nrc04Addon: { sha256: sha256Hex(nrcAddonPath), bytes: fs.statSync(nrcAddonPath).size },
      unpackedExe: fs.existsSync(unpackedExe) ? { sha256: sha256Hex(unpackedExe), bytes: fs.statSync(unpackedExe).size } : null,
    },
  };
  fs.writeFileSync(path.join(opts.dir, 'build-provenance.json'), JSON.stringify(provenance, null, 2), 'utf8');

  console.log(`[release-preflight] OK (version=${opts.version}, channel=${opts.channel}, dir=${opts.dir})`);
}

main();
