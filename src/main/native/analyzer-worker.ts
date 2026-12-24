import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

interface AnalyzerAddon {
  analyzeTrackSpectrum(
    trackId: string,
    sourcePath: string,
    fftSize?: number,
    channelMode?: string,
  ): Promise<unknown>;
  cancelTrackSpectrumAnalysis(): boolean;
  getAnalyzerProgress(): { stage: string; percent: number };
}

const loadAddon = createRequire(import.meta.url);
const parentPort = process.parentPort;
if (!parentPort) {
  throw new Error('Analyzer worker requires Electron UtilityProcess parentPort');
}

const addonDirectory = process.argv[2];
if (!addonDirectory) {
  parentPort.postMessage({ kind: 'error', message: 'Missing addon directory' });
  process.exit(1);
}

let addon: AnalyzerAddon;
try {
  const realDir = realpathSync(addonDirectory);
  const candidate = path.join(realDir, 'addon.node');
  if (realpathSync(candidate) !== candidate && path.dirname(realpathSync(candidate)) !== realDir) {
    throw new Error('Untrusted addon symlink');
  }
  addon = loadAddon(candidate) as AnalyzerAddon;
  if (typeof addon.analyzeTrackSpectrum !== 'function') {
    throw new Error('Addon missing analyzeTrackSpectrum export');
  }
} catch (err) {
  parentPort.postMessage({
    kind: 'error',
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
}

let activeJobId: number | null = null;
let latestRequestedJobId = 0;
let inFlightChain: Promise<void> = Promise.resolve();
let progressTimer: ReturnType<typeof setInterval> | null = null;

function stopProgressTimer(): void {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
}

function normalizeNullableReportFields(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as Record<string, unknown>;
  return {
    ...r,
    integratedLoudnessLufs: r.integratedLoudnessLufs ?? null,
    shortTermMaxLufs: r.shortTermMaxLufs ?? null,
    loudnessRangeLu: r.loudnessRangeLu ?? null,
    channelBalanceDb: r.channelBalanceDb ?? null,
  };
}

parentPort.on('message', (event) => {
  const msg = event.data as Record<string, unknown> | null;
  if (!msg || typeof msg !== 'object') return;

  if (msg.kind === 'cancel') {
    latestRequestedJobId += 1;
    activeJobId = null;
    stopProgressTimer();
    try {
      addon.cancelTrackSpectrumAnalysis();
    } catch {
      // ignore
    }
    return;
  }

  if (msg.kind === 'analyze') {
    const id = typeof msg.id === 'number' ? msg.id : 0;
    const trackId = typeof msg.trackId === 'string' ? msg.trackId : '';
    const sourcePath = typeof msg.sourcePath === 'string' ? msg.sourcePath : '';
    const fftSize = typeof msg.fftSize === 'number' ? msg.fftSize : 4096;
    const channelMode = typeof msg.channelMode === 'string' ? msg.channelMode : 'combined';

    const requestGeneration = ++latestRequestedJobId;
    if (activeJobId !== null) {
      activeJobId = null;
      stopProgressTimer();
      try {
        addon.cancelTrackSpectrumAnalysis();
      } catch {
        // ignore
      }
    }

    inFlightChain = inFlightChain.then(async () => {
      if (latestRequestedJobId !== requestGeneration) {
        parentPort.postMessage({
          kind: 'result',
          id,
          ok: false,
          error: 'ANALYSIS_CANCELLED',
        });
        return;
      }

      activeJobId = id;
      let lastPct = -1;
      let lastStage = '';

      stopProgressTimer();
      progressTimer = setInterval(() => {
        if (activeJobId !== id || latestRequestedJobId !== requestGeneration) return;
        try {
          const p = addon.getAnalyzerProgress();
          if (p.percent !== lastPct || p.stage !== lastStage) {
            lastPct = p.percent;
            lastStage = p.stage;
            parentPort.postMessage({
              kind: 'progress',
              trackId,
              stage: p.stage,
              percent: p.percent,
            });
          }
        } catch {
          // ignore
        }
      }, 120);

      try {
        const rawReport = await addon.analyzeTrackSpectrum(
          trackId,
          sourcePath,
          fftSize,
          channelMode,
        );
        stopProgressTimer();
        if (activeJobId === id) activeJobId = null;
        if (latestRequestedJobId !== requestGeneration) {
          parentPort.postMessage({
            kind: 'result',
            id,
            ok: false,
            error: 'ANALYSIS_CANCELLED',
          });
          return;
        }
        parentPort.postMessage({
          kind: 'result',
          id,
          ok: true,
          report: normalizeNullableReportFields(rawReport),
        });
      } catch (err) {
        stopProgressTimer();
        if (activeJobId === id) activeJobId = null;
        parentPort.postMessage({
          kind: 'result',
          id,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });
  }
});

parentPort.postMessage({ kind: 'ready' });
