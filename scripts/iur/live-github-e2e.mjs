import electron from 'electron';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/esm/api';

const { app, session } = electron;
register();

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');
const workRoot = path.join(projectRoot, 'qa', 'packaged', 'iur-r01-uat');

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function seedCache(cacheDir, sourceVersion, sourceSubdir) {
  const sourceExe = path.join(workRoot, sourceSubdir, `NOT-${sourceVersion}-x64-setup.exe`);
  const appUpdateYml = path.join(workRoot, sourceSubdir, 'win-unpacked', 'resources', 'app-update.yml');
  fs.rmSync(cacheDir, { recursive: true, force: true });
  const updaterSubdir = path.join(cacheDir, 'lossless-player-updater');
  fs.mkdirSync(updaterSubdir, { recursive: true });
  fs.copyFileSync(sourceExe, path.join(updaterSubdir, 'installer.exe'));
  if (fs.existsSync(appUpdateYml)) {
    fs.copyFileSync(appUpdateYml, path.join(cacheDir, 'app-update.yml'));
  }
}

async function runLiveGithubUpdate({ sourceVersion, sourceSubdir, expectedTargetVersion, targetSubdir }) {
  const cacheDir = path.join(workRoot, 'live-gh-cache');
  seedCache(cacheDir, sourceVersion, sourceSubdir);
  const targetExe = path.join(workRoot, targetSubdir, `NOT-${expectedTargetVersion}-x64-setup.exe`);
  const targetSha256 = sha256File(targetExe);
  const fullInstallerBytes = fs.statSync(targetExe).size;

  const networkStats = {
    rangeRequests206: 0,
    statusCodes: [],
    totalResponseHeadersSeen: 0,
  };

  const listener = (details) => {
    networkStats.totalResponseHeadersSeen += 1;
    networkStats.statusCodes.push(details.statusCode);
    if (details.statusCode === 206) {
      networkStats.rangeRequests206 += 1;
    }
  };
  session.defaultSession.webRequest.onCompleted(listener);

  const { WindowsUpdateProvider } = await import('../../src/main/services/update/windows-update-provider.ts');
  // NO feedOverride: uses real GitHubProvider -> https://github.com/Skibida-nana/DoReMi-
  const provider = new WindowsUpdateProvider({
    currentVersion: sourceVersion,
    updaterCacheDirOverride: cacheDir,
  });

  let lastProgress = { transferredBytes: 0, totalBytes: 0, percent: 0 };
  const startedAt = Date.now();

  try {
    const result = await new Promise((resolve, reject) => {
      provider.configure('dev', {
        onChecking: () => {},
        onUpdateAvailable: (info) => {
          if (info.version !== expectedTargetVersion) {
            reject(new Error(`Expected ${expectedTargetVersion}, got ${info.version}`));
            return;
          }
          if (!info.differentialAvailable) {
            reject(new Error(`Differential unavailable: ${info.fallbackReason} (${info.fallbackDetail})`));
            return;
          }
          void provider.downloadUpdate({ confirmFullUpdate: false });
        },
        onUpdateNotAvailable: () => reject(new Error(`Expected update ${expectedTargetVersion} to be available`)),
        onDownloadProgress: (p) => {
          lastProgress = p;
        },
        onVerifying: () => {},
        onUpdateDownloaded: (dl) => resolve(dl),
        onDownloadInterrupted: (r, c) => reject(new Error(`Interrupted (${c}): ${r}`)),
        onDifferentialFallbackRequired: (info) => reject(new Error(`Fallback required: ${info.fallbackReason}`)),
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void provider.checkForUpdates();
    });

    const durationMs = Date.now() - startedAt;
    const actualBytes = result.actualTransferredBytes || lastProgress.transferredBytes;
    const savingsPercent = Number(((1 - actualBytes / fullInstallerBytes) * 100).toFixed(2));
    const shaMatch = sha256File(result.downloadedFile) === targetSha256;

    return {
      sourceVersion,
      targetVersion: result.version,
      githubTag: `v${result.version}`,
      fullInstallerBytes,
      actualDownloadBytes: actualBytes,
      savingsPercent,
      durationMs,
      mode: result.mode,
      sha512Verified: result.sha512Verified,
      reconstructedMatchesOriginalSha256: shaMatch,
      http206Count: networkStats.rangeRequests206,
      httpStatusSample: [...new Set(networkStats.statusCodes)],
    };
  } finally {
    provider.dispose();
  }
}

app.whenReady().then(async () => {
  const [, , srcVer, srcDir, tgtVer, tgtDir, outName] = process.argv;
  try {
    const res = await runLiveGithubUpdate({
      sourceVersion: srcVer,
      sourceSubdir: srcDir,
      expectedTargetVersion: tgtVer,
      targetSubdir: tgtDir,
    });
    const outPath = path.join(workRoot, outName || 'live-github-e2e.json');
    fs.writeFileSync(outPath, JSON.stringify(res, null, 2), 'utf8');
    console.log(JSON.stringify(res, null, 2));
    app.exit(0);
  } catch (err) {
    console.error('[LIVE-GH-E2E] FAILED:', err);
    app.exit(1);
  }
});
