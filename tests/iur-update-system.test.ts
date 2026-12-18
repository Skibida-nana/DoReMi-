import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  checkAvailableDiskSpace,
  compareSemver,
  computeDeltaSavingsPercent,
  isNewerVersion,
  isVersionAllowedForChannel,
  normalizeReleaseNotes,
  pruneUpdaterCache,
  resolveFeedChannelName,
  sanitizeReleaseNotesHtml,
  validateTrustedUpdateUrl,
} from '../src/main/services/update/update-policy';
import { classifyDifferentialFailure } from '../src/main/services/update/controlled-nsis-updater';
import { UpdateRecoveryService } from '../src/main/services/update/update-recovery-service';
import { UpdateService } from '../src/main/services/update/update-service';
import { UpdateWhatsNewService } from '../src/main/services/update/update-whats-new';
import { AndroidUpdateProvider } from '../src/main/services/update/android-update-provider';
import type { UpdatePlatformProvider, UpdateProviderCallbacks } from '../src/main/services/update/update-provider';

describe('IUR Update Policy & Security', () => {
  it('enforces SemVer ordering and blocks downgrades (IUR-01)', () => {
    assert.equal(compareSemver('1.2.0', '1.1.0'), 1);
    assert.equal(compareSemver('1.1.0', '1.2.0'), -1);
    assert.equal(compareSemver('1.2.0-beta.1', '1.2.0'), -1);
    assert.equal(isNewerVersion('1.2.0', '1.1.0'), true);
    assert.equal(isNewerVersion('1.0.0', '1.1.0'), false);
    assert.equal(isNewerVersion('1.1.0', '1.1.0'), false);
  });

  it('enforces channel isolation for stable, beta, and dev (IUR-13)', () => {
    assert.equal(isVersionAllowedForChannel('1.2.0', 'stable'), true);
    assert.equal(isVersionAllowedForChannel('1.2.0-beta.1', 'stable'), false);
    assert.equal(isVersionAllowedForChannel('1.2.0-dev.1', 'stable'), false);
    assert.equal(isVersionAllowedForChannel('1.2.0-rc.1', 'stable'), false);

    assert.equal(isVersionAllowedForChannel('1.2.0-beta.2', 'beta'), true);
    assert.equal(isVersionAllowedForChannel('1.2.0-dev.1', 'beta'), false);

    assert.equal(isVersionAllowedForChannel('1.2.0-dev.3', 'dev'), true);
    assert.equal(resolveFeedChannelName('stable'), 'latest');
    assert.equal(resolveFeedChannelName('beta'), 'beta');
    assert.equal(resolveFeedChannelName('dev'), 'dev');
  });

  it('validates HTTPS and trusted GitHub origins only (IUR-08)', () => {
    assert.equal(
      validateTrustedUpdateUrl('https://github.com/Skibida-nana/DoReMi-/releases/download/v1.2.0/NOT-1.2.0-x64-setup.exe').ok,
      true,
    );
    assert.equal(
      validateTrustedUpdateUrl('https://objects.githubusercontent.com/github-production-release-asset/123').ok,
      true,
    );
    assert.equal(
      validateTrustedUpdateUrl('http://github.com/Skibida-nana/DoReMi-/releases/latest').ok,
      false,
    );
    assert.equal(
      validateTrustedUpdateUrl('https://evil.example.com/setup.exe').ok,
      false,
    );
  });

  it('sanitizes executable HTML/script payloads from release notes (IUR-12)', () => {
    const dirty = '<p>Cải thiện hiệu năng</p><script>alert(1)</script><a href="javascript:steal()" onclick="evil()">Click</a><iframe src="https://bad.test"></iframe>';
    const cleanHtml = sanitizeReleaseNotesHtml(dirty);
    assert.equal(cleanHtml.includes('<script'), false);
    assert.equal(cleanHtml.includes('<iframe'), false);
    assert.equal(cleanHtml.includes('onclick'), false);
    assert.equal(cleanHtml.includes('javascript:'), false);

    const normalized = normalizeReleaseNotes(dirty, '1.2.0', 'NỐT v1.2.0', null, null);
    assert.ok(normalized);
    assert.ok(normalized.markdown.includes('Cải thiện hiệu năng'));
    assert.equal(normalized.markdown.includes('alert(1)'), false);
  });

  it('computes real delta savings percentage and classifies differential failures (IUR-02, IUR-14)', () => {
    assert.equal(computeDeltaSavingsPercent(15_000_000, 100_000_000), 85);
    assert.equal(classifyDifferentialFailure('ENOENT: no such file or directory, open installer.exe'), 'missing-installer-cache');
    assert.equal(classifyDifferentialFailure('Cannot find .blockmap (404)'), 'missing-blockmap');
    assert.equal(classifyDifferentialFailure('Cannot parse blockmap: incorrect header check'), 'corrupt-blockmap');
    assert.equal(classifyDifferentialFailure('HTTP 416 Range not satisfiable'), 'range-not-supported');
    assert.equal(classifyDifferentialFailure('version is different (1 - 2)'), 'incompatible-version');
  });

  it('preserves baseline installer.exe and current.blockmap while pruning stale temp files', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-iur-cache-'));
    try {
      const pending = path.join(tmp, 'pending');
      fs.mkdirSync(pending, { recursive: true });
      fs.writeFileSync(path.join(tmp, 'installer.exe'), 'baseline');
      fs.writeFileSync(path.join(tmp, 'current.blockmap'), 'blockmap');
      const staleTmp = path.join(pending, 'temp-old.exe');
      fs.writeFileSync(staleTmp, '12345');
      const oldTime = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      fs.utimesSync(staleTmp, oldTime, oldTime);

      const res = pruneUpdaterCache(tmp);
      assert.equal(res.removedFiles, 1);
      assert.equal(fs.existsSync(path.join(tmp, 'installer.exe')), true);
      assert.equal(fs.existsSync(path.join(tmp, 'current.blockmap')), true);
      assert.equal(fs.existsSync(staleTmp), false);

      const disk = checkAvailableDiskSpace(tmp, 1024);
      assert.equal(disk.ok, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('IUR Recovery & Service Orchestration', () => {
  it('tracks pending update, startup health, and previous installer backup (IUR-10)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-iur-rec-'));
    const cacheDir = path.join(tmp, 'updater-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, 'installer.exe'), Buffer.alloc(1024, 7));

    try {
      const rec1 = new UpdateRecoveryService(tmp);
      rec1.recordPendingInstall('1.1.0', '1.2.0', cacheDir);

      // Simulate failed restart still on 1.1.0
      const recFail = new UpdateRecoveryService(tmp);
      const failInfo = recFail.verifyStartupHealth('1.1.0');
      assert.equal(failInfo.startupHealthy, false);
      assert.equal(failInfo.hasPreviousBackup, true);
      assert.equal(failInfo.previousVersion, '1.1.0');

      // Simulate successful restart on 1.2.0
      recFail.recordPendingInstall('1.1.0', '1.2.0', cacheDir);
      const recOk = new UpdateRecoveryService(tmp);
      const okInfo = recOk.verifyStartupHealth('1.2.0');
      assert.equal(okInfo.startupHealthy, true);
      assert.equal(okInfo.lastUpdateAttempt?.outcome, 'succeeded');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('handles offline checks silently in background and visibly on manual check (IUR-04, IUR-07)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-iur-svc-'));
    try {
      let cb: UpdateProviderCallbacks | null = null;
      const mockProvider: UpdatePlatformProvider = {
        platform: 'windows',
        configure: (_c, callbacks) => { cb = callbacks; },
        setChannel: () => {},
        checkForUpdates: async () => { cb?.onUpdateNotAvailable('1.1.0'); },
        downloadUpdate: async () => {},
        cancelDownload: () => {},
        quitAndInstall: () => true,
        getUpdaterCacheDir: () => null,
        dispose: () => {},
      };

      const svc = new UpdateService({
        currentVersion: '1.1.0',
        userDataDir: tmp,
        provider: mockProvider,
        isOnline: () => false,
      });

      const silentRes = await svc.checkForUpdates({ silent: true });
      assert.equal(silentRes.ok, false);
      assert.equal(svc.getState().status, 'idle');

      const manualRes = await svc.checkForUpdates({ silent: false });
      assert.equal(manualRes.ok, false);
      assert.equal(svc.getState().status, 'failed');
      assert.equal(svc.getState().errorCode, 'ERR_OFFLINE');
      svc.dispose();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('runs safe pre-install cleanup before quitAndInstall (IUR-09)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-iur-install-'));
    try {
      let cb: UpdateProviderCallbacks | null = null;
      const events: string[] = [];
      const mockProvider: UpdatePlatformProvider = {
        platform: 'windows',
        configure: (_c, callbacks) => { cb = callbacks; },
        setChannel: () => {},
        checkForUpdates: async () => {},
        downloadUpdate: async () => {
          cb?.onUpdateDownloaded({
            version: '1.2.0',
            downloadedFile: path.join(tmp, 'setup.exe'),
            sha512Verified: true,
            signatureStatus: 'unsigned-owner-verified',
            mode: 'differential',
            actualTransferredBytes: 12_000_000,
            fullInstallerBytes: 100_000_000,
          });
        },
        cancelDownload: () => {},
        quitAndInstall: () => {
          events.push('quitAndInstall');
          return true;
        },
        getUpdaterCacheDir: () => null,
        dispose: () => {},
      };

      const svc = new UpdateService({
        currentVersion: '1.1.0',
        userDataDir: tmp,
        provider: mockProvider,
        onPrepareForInstall: async () => {
          events.push('prepareForInstall');
        },
      });

      // Simulate update available then downloaded
      cb!.onUpdateAvailable({
        version: '1.2.0',
        channel: 'stable',
        releaseDate: null,
        fullInstallerBytes: 100_000_000,
        differentialAvailable: true,
        requiresFullUpdateConfirmation: false,
        fallbackReason: 'none',
        fallbackDetail: null,
        sha512: 'abc',
        releaseNotes: null,
      });
      await svc.startDownload();
      assert.equal(svc.getState().status, 'ready-to-install');
      assert.equal(svc.getState().progress?.savingsPercent, 88);

      const installRes = await svc.installUpdate();
      assert.equal(installRes.ok, true);
      assert.deepEqual(events, ['prepareForInstall', 'quitAndInstall']);
      svc.dispose();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('keeps AndroidUpdateProvider isolated and non-blocking (Section 5)', async () => {
    const android = new AndroidUpdateProvider();
    let errorCode = '';
    android.configure('stable', {
      onChecking: () => {},
      onUpdateAvailable: () => {},
      onUpdateNotAvailable: () => {},
      onDownloadProgress: () => {},
      onVerifying: () => {},
      onUpdateDownloaded: () => {},
      onDownloadInterrupted: () => {},
      onDifferentialFallbackRequired: () => {},
      onError: (code) => { errorCode = code; },
    });
    await android.checkForUpdates();
    assert.equal(android.platform, 'android');
    assert.equal(errorCode, 'ERR_PLATFORM_UNSUPPORTED');
    assert.equal(android.quitAndInstall(), false);
  });
});

describe('FSR-17 Post-Update What\'s New Ledger', () => {
  it('suppresses notice on fresh install, smoke mode, downgrade, and repeated launches; shows once on upgrade', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-whats-new-'));
    try {
      // 1. Fresh install -> no false notice
      const fresh = new UpdateWhatsNewService(tmp);
      assert.equal(fresh.evaluateOnStartup('1.1.0'), null);

      // 2. Smoke/diagnostic mode -> skipped
      fresh.recordPendingUpgrade('1.1.0', '1.2.0', null);
      assert.equal(fresh.evaluateOnStartup('1.2.0', { skipAnnouncement: true }), null);

      // 3. Successful upgrade -> shows once with bundled 1.2.0 notes
      const shown = fresh.evaluateOnStartup('1.2.0');
      assert.ok(shown);
      assert.equal(shown.version, '1.2.0');
      assert.ok(shown.groups.features.length > 0);
      assert.ok(shown.groups.improvements.length > 0);

      // 4. Acknowledge -> subsequent restart does not repeat
      fresh.acknowledge('1.2.0');
      const restarted = new UpdateWhatsNewService(tmp);
      assert.equal(restarted.evaluateOnStartup('1.2.0'), null);

      // 5. Manual reopen works
      const manual = restarted.openManual('1.2.0');
      assert.equal(manual.manualOpen, true);
      assert.equal(manual.version, '1.2.0');

      // 6. Downgrade -> never announces
      assert.equal(restarted.evaluateOnStartup('1.1.0'), null);

      // 7. Hostile snapshot notes on unknown version -> sanitized safely
      restarted.recordPendingUpgrade('1.2.0', '1.3.0', {
        version: '1.3.0',
        releaseName: 'v1.3.0',
        releaseDate: '2026-12-20',
        markdown: '<script>alert(1)</script>\n- Cải tiến ổn định',
        sanitizedHtml: '',
        sourceUrl: 'https://evil.example.com/bad',
      });
      const v13 = restarted.evaluateOnStartup('1.3.0');
      assert.ok(v13);
      assert.equal(v13.releasePageUrl, null);
      assert.equal(JSON.stringify(v13).includes('<script'), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
