import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');
const workRoot = path.join(projectRoot, 'qa', 'packaged', 'iur-r01-uat');

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function runCmd(cmd, args, envPatch = {}) {
  const res = spawnSync(cmd, args, {
    cwd: projectRoot,
    env: { ...process.env, ...envPatch },
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: 240_000,
  });
  if (res.status !== 0) {
    throw new Error(
      `Command failed: ${cmd} ${args.join(' ')}\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`,
    );
  }
  return res.stdout;
}

function buildPackagedVersion(version, outSubdir, buildId, simNativeBytes = 0, reuse = false) {
  const outDir = path.join(workRoot, outSubdir);
  const setupExe = path.join(outDir, `NOT-${version}-x64-setup.exe`);
  if (reuse && fs.existsSync(setupExe)) {
    return {
      version,
      outDir,
      setupExe,
      setupSize: fs.statSync(setupExe).size,
      setupSha256: sha256File(setupExe),
    };
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`[IUR-R01] Building Electron bundles for ${version} (${buildId})...`);
  runCmd('npm', ['run', 'build'], { DOREMI_BUILD_ID: buildId });

  if (simNativeBytes > 0) {
    const buf = Buffer.alloc(simNativeBytes);
    for (let i = 0; i < buf.length; i += 4) {
      buf.writeUInt32LE(((i * 2654435761) >>> 0), i);
    }
    fs.writeFileSync(path.join(projectRoot, 'out', 'main', 'sim-addon.bin'), buf);
  }

  console.log(`[IUR-R01] Packaging NSIS x64 for ${version}...`);
  const relOutDir = path.relative(projectRoot, outDir).replace(/\\/g, '/');
  const builderArgs = [
    'electron-builder',
    '--win',
    'nsis',
    '--x64',
    '--publish',
    'never',
    `-c.extraMetadata.version=${version}`,
    `-c.directories.output=${relOutDir}`,
    '-c.publish.channel=dev',
    '-c.npmRebuild=false',
  ];
  runCmd('npx', builderArgs, { CSC_IDENTITY_AUTO_DISCOVERY: 'false' });

  console.log(`[IUR-R01] Running release-preflight on ${version}...`);
  runCmd('node', [
    'scripts/iur/release-preflight.mjs',
    '--dir',
    relOutDir,
    '--version',
    version,
    '--channel',
    'dev',
    '--smoke',
  ]);

  return {
    version,
    outDir,
    setupExe,
    setupSize: fs.statSync(setupExe).size,
    setupSha256: sha256File(setupExe),
  };
}

async function main() {
  const reuse = process.argv.includes('--reuse-builds');
  if (!reuse) {
    fs.rmSync(workRoot, { recursive: true, force: true });
  }
  fs.mkdirSync(workRoot, { recursive: true });

  // Build A, B, C above Windows Stable 1.1.0
  buildPackagedVersion('1.2.0-dev.1', 'bootstrap-a', 'iur-r01-dev-1', 0, reuse);
  buildPackagedVersion('1.2.0-dev.2', 'update-b', 'iur-r01-dev-2', 0, reuse);
  buildPackagedVersion('1.2.0-dev.3', 'update-c', 'iur-r01-dev-3', 0, reuse);

  // Build Scenario C (Simulated 4 MiB uncompressible native binary change)
  buildPackagedVersion('1.2.0-dev.4', 'scen-c-native', 'iur-r01-scen-c', 4 * 1024 * 1024, reuse);

  console.log('[IUR-R01] Running Electron validation runner (Delta + Fallback + Security)...');
  const electronExe = path.join(projectRoot, 'node_modules', 'electron', 'dist', 'electron.exe');
  const envClean = { ...process.env };
  delete envClean.ELECTRON_RUN_AS_NODE;
  const runnerRes = spawnSync(electronExe, [path.join(moduleDir, 'delta-electron-runner.mjs')], {
    cwd: projectRoot,
    env: envClean,
    encoding: 'utf8',
    timeout: 180_000,
    windowsHide: true,
  });
  if (runnerRes.status !== 0) {
    throw new Error(`Electron runner failed (exit=${runnerRes.status}):\n${runnerRes.stdout}\n${runnerRes.stderr}`);
  }
  const outJson = path.join(workRoot, 'iur-r01-validation-results.json');
  console.log(fs.readFileSync(outJson, 'utf8'));
}

main().catch((err) => {
  console.error('[IUR-R01] FAILED:', err);
  process.exit(1);
});
