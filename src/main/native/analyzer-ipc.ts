import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { app, ipcMain, type IpcMainInvokeEvent, type UtilityProcess } from 'electron';

import { IPC_CHANNELS } from '../../shared/contracts/channels';
import type { FullSpectrumAnalysisReport } from '../../shared/types/ipc';
import type { TrackRepository } from '../database/track-repository';
import { assertValidTrackId } from '../ipc/validators';

const DEFAULT_CACHE_MAX_BYTES = 64 * 1024 * 1024;
const IDLE_SHUTDOWN_MS = 15_000;

let workerProcess: UtilityProcess | null = null;
let workerReady: Promise<UtilityProcess> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let cacheBudgetBytes = DEFAULT_CACHE_MAX_BYTES;
interface ActiveAnalyzerJob {
  id: number;
  trackId: string;
  cacheFile: string;
  waiters: Array<{
    resolve: (report: FullSpectrumAnalysisReport) => void;
    reject: (err: Error) => void;
  }>;
}

let activeJob: ActiveAnalyzerJob | null = null;
let jobSeq = 0;

function currentActiveJob(): ActiveAnalyzerJob | null {
  return activeJob;
}

function rejectJobWaiters(
  job: {
    waiters: Array<{
      resolve: (report: FullSpectrumAnalysisReport) => void;
      reject: (err: Error) => void;
    }>;
  },
  err: Error,
): void {
  for (const w of job.waiters) {
    w.reject(err);
  }
}

function resolveJobWaiters(
  job: {
    waiters: Array<{
      resolve: (report: FullSpectrumAnalysisReport) => void;
      reject: (err: Error) => void;
    }>;
  },
  report: FullSpectrumAnalysisReport,
): void {
  for (const w of job.waiters) {
    w.resolve(report);
  }
}

function resolveAddonDirectory(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'nrc04');
  }
  return path.resolve(app.getAppPath(), 'native/target/nrc04');
}

function resolveWorkerScript(): string {
  return path.join(app.getAppPath(), 'out/main/nrc15b-analyzer-worker.js');
}

function clearIdleTimer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleShutdown(): void {
  clearIdleTimer();
  if (!workerProcess) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (!activeJob && workerProcess) {
      const p = workerProcess;
      workerProcess = null;
      workerReady = null;
      try {
        p.kill();
      } catch {
        // ignore
      }
    }
  }, IDLE_SHUTDOWN_MS);
  idleTimer.unref?.();
}

export function setAnalyzerCacheBudgetBytes(bytes: number): void {
  cacheBudgetBytes = Math.max(4 * 1024 * 1024, Math.min(DEFAULT_CACHE_MAX_BYTES, Math.floor(bytes)));
}

export async function stopAudioAnalyzer(): Promise<void> {
  clearIdleTimer();
  if (activeJob) {
    const job = activeJob;
    activeJob = null;
    rejectJobWaiters(job, new Error('ANALYSIS_CANCELLED'));
  }
  const p = workerProcess;
  workerProcess = null;
  workerReady = null;
  if (p) {
    try {
      p.postMessage({ kind: 'cancel' });
      p.kill();
    } catch {
      // ignore
    }
  }
}

async function pruneCache(cacheDir: string): Promise<void> {
  let entries: string[];
  try {
    entries = await fs.readdir(cacheDir);
  } catch {
    return;
  }
  const files: Array<{ p: string; size: number; mtimeMs: number }> = [];
  let total = 0;
  for (const name of entries) {
    const p = path.join(cacheDir, name);
    try {
      const st = await fs.stat(p);
      if (st.isFile()) {
        total += st.size;
        files.push({ p, size: st.size, mtimeMs: st.mtimeMs });
      }
    } catch {
      // ignore
    }
  }
  if (total <= cacheBudgetBytes) return;
  files.sort((a, b) => a.mtimeMs - b.mtimeMs);
  const target = Math.floor(cacheBudgetBytes * 0.75);
  for (const f of files) {
    if (total <= target) break;
    try {
      await fs.unlink(f.p);
      total -= f.size;
    } catch {
      // ignore
    }
  }
}

async function resolveTrustedLocalSource(rawPath: string): Promise<{ realPath: string; size: number; mtimeMs: number }> {
  const lstat = await fs.lstat(rawPath).catch(() => null);
  if (!lstat) {
    throw new Error('Không tìm thấy file nguồn gốc.');
  }
  const realPath = await fs.realpath(rawPath);
  const st = await fs.stat(realPath);
  if (!st.isFile()) {
    throw new Error('Đường dẫn nguồn không phải tệp hợp lệ.');
  }
  return { realPath, size: st.size, mtimeMs: Math.floor(st.mtimeMs) };
}

async function ensureWorker(
  emitProgress: (ev: { trackId: string; stage: string; percent: number }) => void,
): Promise<UtilityProcess> {
  clearIdleTimer();
  if (workerReady) return workerReady;

  const { utilityProcess: electronUtilityProcess } = await import('electron');
  const workerScript = resolveWorkerScript();
  const addonDir = resolveAddonDirectory();
  if (!fsSync.existsSync(workerScript) || !fsSync.existsSync(path.join(addonDir, 'addon.node'))) {
    throw new Error('ANALYZER_ADDON_UNAVAILABLE');
  }
  workerReady = new Promise<UtilityProcess>((resolve, reject) => {
    let settled = false;
    let child: UtilityProcess;
    try {
      child = electronUtilityProcess.fork(workerScript, [addonDir], {
        serviceName: 'NỐT ACRA Analyzer',
        stdio: 'ignore',
      });
    } catch (err) {
      workerReady = null;
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    workerProcess = child;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        workerReady = null;
        workerProcess = null;
        try {
          child.kill();
        } catch {
          // ignore
        }
        reject(new Error('Analyzer worker startup timeout'));
      }
    }, 6_000);

    child.on('message', (raw: unknown) => {
      const msg = raw as Record<string, unknown> | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.kind === 'ready' && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve(child);
        return;
      }
      if (msg.kind === 'error' && !settled) {
        settled = true;
        clearTimeout(timer);
        workerReady = null;
        workerProcess = null;
        reject(new Error(typeof msg.message === 'string' ? msg.message : 'Analyzer worker init failed'));
        return;
      }
      if (msg.kind === 'progress' && activeJob && msg.trackId === activeJob.trackId) {
        emitProgress({
          trackId: String(msg.trackId),
          stage: String(msg.stage ?? 'spectral'),
          percent: Number(msg.percent ?? 0),
        });
        return;
      }
      if (msg.kind === 'result' && activeJob && msg.id === activeJob.id) {
        const job = activeJob;
        activeJob = null;
        scheduleIdleShutdown();
        if (msg.ok && msg.report) {
          resolveJobWaiters(job, msg.report as FullSpectrumAnalysisReport);
        } else {
          rejectJobWaiters(
            job,
            new Error(typeof msg.error === 'string' ? msg.error : 'Analysis failed'),
          );
        }
      }
    });

    child.on('exit', () => {
      clearTimeout(timer);
      if (workerProcess === child) {
        workerProcess = null;
        workerReady = null;
      }
      if (!settled) {
        settled = true;
        reject(new Error('Analyzer worker exited before ready'));
      } else if (activeJob) {
        const job = activeJob;
        activeJob = null;
        rejectJobWaiters(job, new Error('ANALYSIS_CANCELLED'));
      }
    });
  });

  return workerReady;
}

export function registerAudioAnalyzerIpc(
  trackRepo: TrackRepository | undefined,
  userDataDir: string,
  isPrimaryFrame: (event: IpcMainInvokeEvent) => boolean,
): void {
  const cacheDir = path.join(userDataDir, 'analyzer-cache');

  ipcMain.removeHandler(IPC_CHANNELS.AUDIO_ANALYZE_CANCEL);
  ipcMain.handle(IPC_CHANNELS.AUDIO_ANALYZE_CANCEL, (event) => {
    if (!isPrimaryFrame(event)) {
      return { canceled: false };
    }
    if (activeJob) {
      const job = activeJob;
      activeJob = null;
      try {
        workerProcess?.postMessage({ kind: 'cancel' });
      } catch {
        // ignore
      }
      rejectJobWaiters(job, new Error('ANALYSIS_CANCELLED'));
      scheduleIdleShutdown();
      return { canceled: true };
    }
    return { canceled: false };
  });

  ipcMain.removeHandler(IPC_CHANNELS.AUDIO_ANALYZE_SPECTRUM);
  ipcMain.handle(
    IPC_CHANNELS.AUDIO_ANALYZE_SPECTRUM,
    async (
      event,
      rawTrackId: unknown,
      rawOptions?: { fftSize?: unknown; channelMode?: unknown },
    ): Promise<FullSpectrumAnalysisReport> => {
      if (!isPrimaryFrame(event) || !trackRepo) {
        throw new Error('Unauthorized or repository unavailable');
      }
      const trackId = assertValidTrackId(rawTrackId);
      const track = trackRepo.findById(trackId);
      if (!track || track.status === 'missing') {
        throw new Error('Không tìm thấy bản thu cục bộ hợp lệ.');
      }
      if (track.original_path.startsWith('http://') || track.original_path.startsWith('https://')) {
        throw new Error('Trình phân tích phổ hiện chỉ hỗ trợ tệp âm thanh cục bộ.');
      }

      const { realPath, size, mtimeMs } = await resolveTrustedLocalSource(track.original_path);
      const fftSize =
        typeof rawOptions?.fftSize === 'number' &&
        [1024, 2048, 4096, 8192].includes(rawOptions.fftSize)
          ? rawOptions.fftSize
          : 4096;
      const channelMode =
        rawOptions?.channelMode === 'left' || rawOptions?.channelMode === 'right'
          ? rawOptions.channelMode
          : 'combined';

      const cacheFile = path.join(
        cacheDir,
        `${trackId}-${mtimeMs}-${size}-${fftSize}-${channelMode}.json`,
      );
      try {
        const cachedRaw = await fs.readFile(cacheFile, 'utf8');
        const parsed = JSON.parse(cachedRaw) as FullSpectrumAnalysisReport;
        return { ...parsed, cached: true };
      } catch {
        // cache miss
      }

      // Coalesce identical concurrent requests (e.g. MiniPlayer + HybridWaveformSeekBar + Focus Radial Waveform)
      if (activeJob && activeJob.cacheFile === cacheFile) {
        return new Promise<FullSpectrumAnalysisReport>((resolve, reject) => {
          activeJob?.waiters.push({ resolve, reject });
        });
      }

      // Cancel any previous distinct in-flight job before starting a new one
      if (activeJob) {
        const prev = activeJob;
        activeJob = null;
        try {
          workerProcess?.postMessage({ kind: 'cancel' });
        } catch {
          // ignore
        }
        rejectJobWaiters(prev, new Error('ANALYSIS_CANCELLED'));
      }

      const sender = event.sender;
      const worker = await ensureWorker((ev) => {
        if (!sender.isDestroyed()) {
          sender.send(IPC_CHANNELS.AUDIO_ANALYZE_PROGRESS, ev);
        }
      });

      // Re-check coalescing after async worker startup in case a matching job started concurrently
      const postEnsureJob = currentActiveJob();
      if (postEnsureJob && postEnsureJob.cacheFile === cacheFile) {
        return new Promise<FullSpectrumAnalysisReport>((resolve, reject) => {
          postEnsureJob.waiters.push({ resolve, reject });
        });
      }
      if (postEnsureJob) {
        activeJob = null;
        try {
          worker.postMessage({ kind: 'cancel' });
        } catch {
          // ignore
        }
        rejectJobWaiters(postEnsureJob, new Error('ANALYSIS_CANCELLED'));
      }

      const id = ++jobSeq;
      const rawReport = await new Promise<FullSpectrumAnalysisReport>((resolve, reject) => {
        activeJob = { id, trackId, cacheFile, waiters: [{ resolve, reject }] };
        try {
          worker.postMessage({
            kind: 'analyze',
            id,
            trackId,
            sourcePath: realPath,
            fftSize,
            channelMode,
          });
        } catch (err) {
          activeJob = null;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });

      const report: FullSpectrumAnalysisReport = {
        ...rawReport,
        integratedLoudnessLufs: rawReport.integratedLoudnessLufs ?? null,
        shortTermMaxLufs: rawReport.shortTermMaxLufs ?? null,
        loudnessRangeLu: rawReport.loudnessRangeLu ?? null,
        channelBalanceDb: rawReport.channelBalanceDb ?? null,
      };

      try {
        await fs.mkdir(cacheDir, { recursive: true });
        await fs.writeFile(cacheFile, JSON.stringify(report), 'utf8');
        void pruneCache(cacheDir);
      } catch {
        // ignore cache write failure
      }

      return report;
    },
  );
}
