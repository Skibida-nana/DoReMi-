import electron from 'electron';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/esm/api';

const { app } = electron;
register();

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');
const workRoot = path.join(projectRoot, 'qa', 'packaged', 'iur-r01-uat');

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function loadVersionMeta(version, sub) {
  const outDir = path.join(workRoot, sub);
  const setupExe = path.join(outDir, `NOT-${version}-x64-setup.exe`);
  const blockmap = `${setupExe}.blockmap`;
  const ymlCandidates = ['dev.yml', 'beta.yml', 'latest.yml']
    .map((f) => path.join(outDir, f))
    .filter((p) => fs.existsSync(p));
  return {
    version,
    outDir,
    setupExe,
    setupSize: fs.statSync(setupExe).size,
    setupSha256: sha256File(setupExe),
    blockmap,
    blockmapSize: fs.statSync(blockmap).size,
    ymlContent: fs.readFileSync(ymlCandidates[0], 'utf8'),
  };
}

function startRangeServer(artifactsDir) {
  const stats = {
    ymlBytes: 0,
    blockmapBytes: 0,
    exeRangeBytes: 0,
    exeFullBytes: 0,
    rangeRequests: 0,
    disableRange: false,
  };

  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
    const filePath = path.join(artifactsDir, reqPath);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const totalSize = fs.statSync(filePath).size;
    if (req.method === 'HEAD') {
      res.writeHead(200, {
        'Content-Length': totalSize,
        ...(stats.disableRange ? {} : { 'Accept-Ranges': 'bytes' }),
      });
      res.end();
      return;
    }

    const rangeHeader = req.headers.range;
    if (!stats.disableRange && rangeHeader && /^bytes=\d+-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = Number(startStr);
      const end = endStr ? Math.min(Number(endStr), totalSize - 1) : totalSize - 1;
      const chunkLen = end - start + 1;

      stats.rangeRequests += 1;
      if (reqPath.endsWith('.exe')) stats.exeRangeBytes += chunkLen;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkLen,
        'Content-Type': 'application/octet-stream',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    if (reqPath.endsWith('.yml')) stats.ymlBytes += totalSize;
    else if (reqPath.endsWith('.blockmap')) stats.blockmapBytes += totalSize;
    else if (reqPath.endsWith('.exe')) stats.exeFullBytes += totalSize;

    res.writeHead(200, {
      'Content-Length': totalSize,
      ...(stats.disableRange ? {} : { 'Accept-Ranges': 'bytes' }),
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        port: addr.port,
        stats,
        resetStats: () => {
          stats.ymlBytes = 0;
          stats.blockmapBytes = 0;
          stats.exeRangeBytes = 0;
          stats.exeFullBytes = 0;
          stats.rangeRequests = 0;
        },
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

function seedFeed(feedDir, sourceArtifact, targetArtifact) {
  fs.rmSync(feedDir, { recursive: true, force: true });
  fs.mkdirSync(feedDir, { recursive: true });
  fs.copyFileSync(targetArtifact.setupExe, path.join(feedDir, path.basename(targetArtifact.setupExe)));
  fs.copyFileSync(targetArtifact.blockmap, path.join(feedDir, path.basename(targetArtifact.blockmap)));
  fs.copyFileSync(sourceArtifact.blockmap, path.join(feedDir, path.basename(sourceArtifact.blockmap)));
  fs.writeFileSync(path.join(feedDir, 'dev.yml'), targetArtifact.ymlContent, 'utf8');
}

function seedCache(cacheDir, sourceArtifact) {
  fs.rmSync(cacheDir, { recursive: true, force: true });
  const updaterSubdir = path.join(cacheDir, 'lossless-player-updater');
  fs.mkdirSync(updaterSubdir, { recursive: true });
  fs.copyFileSync(sourceArtifact.setupExe, path.join(updaterSubdir, 'installer.exe'));
  const appUpdateYml = path.join(sourceArtifact.outDir, 'win-unpacked', 'resources', 'app-update.yml');
  if (fs.existsSync(appUpdateYml)) {
    fs.copyFileSync(appUpdateYml, path.join(cacheDir, 'app-update.yml'));
  }
  return updaterSubdir;
}

async function runDeltaScenario({ name, sourceArtifact, targetArtifact, cacheDir, server, feedDir }) {
  server.resetStats();
  server.stats.disableRange = false;
  seedFeed(feedDir, sourceArtifact, targetArtifact);
  seedCache(cacheDir, sourceArtifact);

  const { WindowsUpdateProvider } = await import('../../src/main/services/update/windows-update-provider.ts');
  const provider = new WindowsUpdateProvider({
    currentVersion: sourceArtifact.version,
    feedOverride: {
      provider: 'generic',
      url: `http://127.0.0.1:${server.port}`,
      useMultipleRangeRequest: false,
    },
    allowLocalhostHttpForTest: true,
    updaterCacheDirOverride: cacheDir,
  });

  const startedAt = Date.now();
  const result = await new Promise((resolve, reject) => {
    provider.configure('dev', {
      onChecking: () => {},
      onUpdateAvailable: (info) => {
        if (!info.differentialAvailable) {
          reject(new Error(`Differential not available: ${info.fallbackReason}`));
          return;
        }
        void provider.downloadUpdate({ confirmFullUpdate: false });
      },
      onUpdateNotAvailable: () => reject(new Error('Expected update to be available')),
      onDownloadProgress: () => {},
      onVerifying: () => {},
      onUpdateDownloaded: (dl) => resolve(dl),
      onDownloadInterrupted: (r) => reject(new Error(`Interrupted: ${r}`)),
      onDifferentialFallbackRequired: (info) => reject(new Error(`Fallback: ${info.fallbackReason}`)),
      onError: (c, m) => reject(new Error(`${c}: ${m}`)),
    });
    void provider.checkForUpdates();
  });

  const durationMs = Date.now() - startedAt;
  const shaMatch = sha256File(result.downloadedFile) === targetArtifact.setupSha256;
  const totalNetworkBytes =
    server.stats.ymlBytes + server.stats.blockmapBytes + server.stats.exeRangeBytes + server.stats.exeFullBytes;
  const savingsPercent = Number(((1 - totalNetworkBytes / targetArtifact.setupSize) * 100).toFixed(2));
  provider.dispose();

  return {
    scenario: name,
    sourceVersion: sourceArtifact.version,
    targetVersion: targetArtifact.version,
    fullInstallerBytes: targetArtifact.setupSize,
    exeRangeDownloadedBytes: server.stats.exeRangeBytes,
    exeFullDownloadedBytes: server.stats.exeFullBytes,
    blockmapAndYmlOverheadBytes: server.stats.ymlBytes + server.stats.blockmapBytes,
    totalNetworkBytes,
    rangeRequestCount: server.stats.rangeRequests,
    savingsPercent,
    durationMs,
    mode: result.mode,
    sha512Verified: result.sha512Verified,
    reconstructedMatchesOriginalSha256: shaMatch,
  };
}

app.whenReady().then(async () => {
  const v1 = loadVersionMeta('1.2.0-dev.1', 'bootstrap-a');
  const v2 = loadVersionMeta('1.2.0-dev.2', 'update-b');
  const v3 = loadVersionMeta('1.2.0-dev.3', 'update-c');
  const v4 = loadVersionMeta('1.2.0-dev.4', 'scen-c-native');

  const feedDir = path.join(workRoot, 'feed');
  const cacheDir = path.join(workRoot, 'updater-cache');
  const server = await startRangeServer(feedDir);
  const { WindowsUpdateProvider } = await import('../../src/main/services/update/windows-update-provider.ts');

  try {
    const scenA = await runDeltaScenario({ name: 'Scenario A (Small UI/Bundle Change)', sourceArtifact: v1, targetArtifact: v2, cacheDir, server, feedDir });
    const scenB = await runDeltaScenario({ name: 'Scenario B (Incremental Change dev.2 -> dev.3)', sourceArtifact: v2, targetArtifact: v3, cacheDir, server, feedDir });
    const scenE = await runDeltaScenario({ name: 'Scenario E (Skipped Version dev.1 -> dev.3)', sourceArtifact: v1, targetArtifact: v3, cacheDir, server, feedDir });
    const scenC = await runDeltaScenario({ name: 'Scenario C (Simulated 4 MiB Native Binary Change)', sourceArtifact: v3, targetArtifact: v4, cacheDir, server, feedDir });

    // Fallback F1: Missing installer cache -> must require confirmation, 0 exe bytes
    server.resetStats();
    seedFeed(feedDir, v1, v2);
    fs.rmSync(cacheDir, { recursive: true, force: true });
    fs.mkdirSync(cacheDir, { recursive: true });
    const f1Provider = new WindowsUpdateProvider({
      currentVersion: v1.version,
      feedOverride: { provider: 'generic', url: `http://127.0.0.1:${server.port}`, useMultipleRangeRequest: false },
      allowLocalhostHttpForTest: true,
      updaterCacheDirOverride: cacheDir,
    });
    const fallbackMissingCache = await new Promise((resolve, reject) => {
      f1Provider.configure('dev', {
        onChecking: () => {},
        onUpdateAvailable: (info) => resolve({
          test: 'Fallback: Missing Installer Cache',
          requiresFullUpdateConfirmation: info.requiresFullUpdateConfirmation,
          fallbackReason: info.fallbackReason,
          exeBytesWithoutConfirm: server.stats.exeRangeBytes + server.stats.exeFullBytes,
        }),
        onUpdateNotAvailable: () => reject(new Error('Expected update')),
        onDownloadProgress: () => {}, onVerifying: () => {}, onUpdateDownloaded: () => {},
        onDownloadInterrupted: (r) => reject(new Error(r)),
        onDifferentialFallbackRequired: () => {},
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void f1Provider.checkForUpdates();
    });
    f1Provider.dispose();

    // Fallback F2: Missing blockmap -> must require confirmation, then confirmed full download succeeds
    server.resetStats();
    seedFeed(feedDir, v1, v2);
    fs.unlinkSync(path.join(feedDir, path.basename(v2.blockmap)));
    seedCache(cacheDir, v1);
    const f2Provider = new WindowsUpdateProvider({
      currentVersion: v1.version,
      feedOverride: { provider: 'generic', url: `http://127.0.0.1:${server.port}`, useMultipleRangeRequest: false },
      allowLocalhostHttpForTest: true,
      updaterCacheDirOverride: cacheDir,
    });
    const fallbackMissingBlockmapAndConfirm = await new Promise((resolve, reject) => {
      let preConfirmBytes = 0;
      f2Provider.configure('dev', {
        onChecking: () => {},
        onUpdateAvailable: (info) => {
          preConfirmBytes = server.stats.exeRangeBytes + server.stats.exeFullBytes;
          if (!info.requiresFullUpdateConfirmation) {
            reject(new Error('Expected requiresFullUpdateConfirmation=true'));
            return;
          }
          void f2Provider.downloadUpdate({ confirmFullUpdate: true });
        },
        onUpdateNotAvailable: () => reject(new Error('Expected update')),
        onDownloadProgress: () => {}, onVerifying: () => {},
        onUpdateDownloaded: (dl) => resolve({
          test: 'Fallback: Missing Blockmap -> Confirmed Full Update',
          preConfirmExeBytes: preConfirmBytes,
          postConfirmExeBytes: server.stats.exeFullBytes,
          mode: dl.mode,
          sha512Verified: dl.sha512Verified,
          sha256Match: sha256File(dl.downloadedFile) === v2.setupSha256,
        }),
        onDownloadInterrupted: (r) => reject(new Error(r)),
        onDifferentialFallbackRequired: () => {},
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void f2Provider.checkForUpdates();
    });
    f2Provider.dispose();

    // Fallback F3: Mid-flight corrupt installer.exe -> DifferentialFallbackRequiredError (0 full bytes!)
    server.resetStats();
    seedFeed(feedDir, v1, v2);
    const subDir = seedCache(cacheDir, v1);
    // Corrupt cached installer.exe in the middle so SHA-512 mismatches after differential assembly
    const cachedExe = path.join(subDir, 'installer.exe');
    const fd = fs.openSync(cachedExe, 'r+');
    fs.writeSync(fd, Buffer.from('CORRUPT_DATA_BLOCK_TEST'), 0, 23, 1024 * 1024);
    fs.closeSync(fd);
    const f3Provider = new WindowsUpdateProvider({
      currentVersion: v1.version,
      feedOverride: { provider: 'generic', url: `http://127.0.0.1:${server.port}`, useMultipleRangeRequest: false },
      allowLocalhostHttpForTest: true,
      updaterCacheDirOverride: cacheDir,
    });
    const fallbackMidFlightCorrupt = await new Promise((resolve, reject) => {
      f3Provider.configure('dev', {
        onChecking: () => {},
        onUpdateAvailable: () => { void f3Provider.downloadUpdate({ confirmFullUpdate: false }); },
        onUpdateNotAvailable: () => reject(new Error('Expected update')),
        onDownloadProgress: () => {}, onVerifying: () => {},
        onUpdateDownloaded: () => reject(new Error('Should NOT succeed with corrupt cache')),
        onDownloadInterrupted: (r) => reject(new Error(`Unexpected interrupt: ${r}`)),
        onDifferentialFallbackRequired: (info) => resolve({
          test: 'Fallback: Mid-Flight Corrupt Cache Gate',
          requiresFullUpdateConfirmation: info.requiresFullUpdateConfirmation,
          fallbackReason: info.fallbackReason,
          exeFullDownloadedBytes: server.stats.exeFullBytes,
        }),
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void f3Provider.checkForUpdates();
    });
    f3Provider.dispose();

    // Security S1: Channel isolation (dev.2 must NOT be offered on stable channel)
    server.resetStats();
    seedFeed(feedDir, v1, v2);
    fs.renameSync(path.join(feedDir, 'dev.yml'), path.join(feedDir, 'latest.yml'));
    const s1Provider = new WindowsUpdateProvider({
      currentVersion: '1.1.0',
      feedOverride: { provider: 'generic', url: `http://127.0.0.1:${server.port}`, useMultipleRangeRequest: false },
      allowLocalhostHttpForTest: true,
      updaterCacheDirOverride: cacheDir,
    });
    const securityChannelIsolation = await new Promise((resolve, reject) => {
      s1Provider.configure('stable', {
        onChecking: () => {},
        onUpdateAvailable: () => reject(new Error('Stable channel MUST NOT accept dev prerelease')),
        onUpdateNotAvailable: () => resolve({ test: 'Security: Channel Isolation (dev blocked on stable)', blocked: true }),
        onDownloadProgress: () => {}, onVerifying: () => {}, onUpdateDownloaded: () => {},
        onDownloadInterrupted: () => {}, onDifferentialFallbackRequired: () => {},
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void s1Provider.checkForUpdates();
    });
    s1Provider.dispose();

    // Security S2: Downgrade prevention (1.2.0-dev.3 -> 1.2.0-dev.2)
    seedFeed(feedDir, v1, v2);
    const s2Provider = new WindowsUpdateProvider({
      currentVersion: '1.2.0-dev.3',
      feedOverride: { provider: 'generic', url: `http://127.0.0.1:${server.port}`, useMultipleRangeRequest: false },
      allowLocalhostHttpForTest: true,
      updaterCacheDirOverride: cacheDir,
    });
    const securityDowngrade = await new Promise((resolve, reject) => {
      s2Provider.configure('dev', {
        onChecking: () => {},
        onUpdateAvailable: () => reject(new Error('Downgrade MUST be blocked')),
        onUpdateNotAvailable: () => resolve({ test: 'Security: Downgrade Prevention (dev.3 -> dev.2)', blocked: true }),
        onDownloadProgress: () => {}, onVerifying: () => {}, onUpdateDownloaded: () => {},
        onDownloadInterrupted: () => {}, onDifferentialFallbackRequired: () => {},
        onError: (c, m) => reject(new Error(`${c}: ${m}`)),
      });
      void s2Provider.checkForUpdates();
    });
    s2Provider.dispose();

    const report = {
      generatedAt: new Date().toISOString(),
      deltaScenarios: [scenA, scenB, scenE, scenC],
      fallbackAndSecurity: [
        fallbackMissingCache,
        fallbackMissingBlockmapAndConfirm,
        fallbackMidFlightCorrupt,
        securityChannelIsolation,
        securityDowngrade,
      ],
    };
    const outJson = path.join(workRoot, 'iur-r01-validation-results.json');
    fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
    app.exit(0);
  } catch (err) {
    console.error('[IUR-R01] ELECTRON RUNNER FAILED:', err);
    app.exit(1);
  } finally {
    await server.close();
  }
});
