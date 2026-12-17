import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { FullSpectrumAnalysisReport } from '../../../shared/types/ipc';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { OverlayPortal } from './OverlayLayer';

interface AudioSpectrumAnalyzerModalProps {
  track: {
    id: string;
    title: string;
    artist: string;
    artworkUrl: string | null;
    codec: string | null;
    sampleRateHz: number | null;
    bitDepth: number | null;
    fileSizeBytes: number | null;
  } | null;
  onClose: () => void;
}

type ChartTab = 'spectrogram' | 'spectrum' | 'waveform';
type ChannelMode = 'combined' | 'left' | 'right';
type AnalyzerJobState =
  | 'CLOSED'
  | 'OPEN_IDLE'
  | 'LOADING_SOURCE'
  | 'ANALYZING'
  | 'COMPLETE'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'ERROR';

function formatMiB(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function formatClock(seconds: number, subSecond = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  if (subSecond) {
    return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
  }
  const secs = Math.floor(rem);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatFreqTick(hz: number): string {
  if (hz <= 0) return '0 Hz';
  if (hz < 1000) return `${Math.round(hz)} Hz`;
  const khz = hz / 1000;
  if (Math.abs(khz - Math.round(khz)) < 0.01) return `${Math.round(khz)} kHz`;
  return `${khz.toFixed(2)} kHz`;
}

function dbToColor(db: number, dbMin: number, dbMax: number): [number, number, number] {
  const span = Math.max(10, dbMax - dbMin);
  const norm = Math.max(0, Math.min(1, (db - dbMin) / span));
  if (norm < 0.25) {
    const t = norm / 0.25;
    return [Math.round(12 + 58 * t), Math.round(8 + 12 * t), Math.round(32 + 95 * t)];
  }
  if (norm < 0.55) {
    const t = (norm - 0.25) / 0.3;
    return [Math.round(70 + 135 * t), Math.round(20 + 45 * t), Math.round(127 - 30 * t)];
  }
  if (norm < 0.85) {
    const t = (norm - 0.55) / 0.3;
    return [Math.round(205 + 48 * t), Math.round(65 + 145 * t), Math.round(97 - 65 * t)];
  }
  const t = (norm - 0.85) / 0.15;
  return [255, Math.round(210 + 45 * t), Math.round(32 + 200 * t)];
}

export function AudioSpectrumAnalyzerModal({ track, onClose }: AudioSpectrumAnalyzerModalProps) {
  const [tab, setTab] = useState<ChartTab>('spectrogram');
  const [fftSize, setFftSize] = useState<number>(4096);
  const [channelMode, setChannelMode] = useState<ChannelMode>('combined');
  const [logScale, setLogScale] = useState<boolean>(false);
  const [audibleFocus, setAudibleFocus] = useState<boolean>(false);
  const [dbMin, setDbMin] = useState<number>(-100);
  const [dbMax, setDbMax] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<number>(0);
  const [hoverText, setHoverText] = useState<string>('');
  const [progress, setProgress] = useState<{ stage: string; percent: number } | null>(null);
  const [report, setReport] = useState<FullSpectrumAnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jobState, setJobState] = useState<AnalyzerJobState>('CLOSED');
  const loading = jobState === 'LOADING_SOURCE' || jobState === 'ANALYZING';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleClose = useCallback(() => {
    cancelledRef.current = true;
    setJobState((prev) =>
      prev === 'LOADING_SOURCE' || prev === 'ANALYZING' ? 'CANCEL_REQUESTED' : 'CLOSED',
    );
    void window.losslessApi?.cancelTrackSpectrumAnalysis?.().catch(() => {});
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!track) {
      setJobState('CLOSED');
      setReport(null);
      setError(null);
      setProgress(null);
      setHoverText('');
      setZoom(1);
      setPan(0);
      return;
    }

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        handleClose();
        return;
      }
      if (e.key === 'Tab' && modalCardRef.current) {
        const focusables = modalCardRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [track, handleClose]);

  useEffect(() => {
    if (!track) return;
    const api = window.losslessApi;
    if (!api?.analyzeTrackSpectrum) {
      setError('Trình phân tích phổ âm thanh chưa khả dụng trên runtime hiện tại.');
      setJobState('ERROR');
      return;
    }

    cancelledRef.current = false;
    setJobState('LOADING_SOURCE');
    setError(null);
    setProgress({ stage: 'starting', percent: 5 });

    const unsub = api.onAudioAnalyzeProgress?.((ev) => {
      if (!cancelledRef.current && ev.trackId === track.id) {
        setJobState('ANALYZING');
        setProgress({ stage: ev.stage, percent: ev.percent });
      }
    });

    void api
      .analyzeTrackSpectrum(track.id, { fftSize, channelMode })
      .then((res) => {
        if (!cancelledRef.current) {
          setReport(res);
          setJobState('COMPLETE');
          setProgress(null);
        }
      })
      .catch((err) => {
        if (!cancelledRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('ANALYSIS_CANCELLED')) {
            setJobState('CANCELLED');
          } else {
            setError(msg);
            setJobState('ERROR');
          }
          setProgress(null);
        }
      });

    return () => {
      cancelledRef.current = true;
      unsub?.();
      void api.cancelTrackSpectrumAnalysis?.().catch(() => {});
    };
  }, [track, fftSize, channelMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !report) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);

    const padL = 70;
    const padR = tab === 'spectrogram' ? 84 : 20;
    const padT = 16;
    const padB = 32;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxDisplayHz =
      audibleFocus && report.nyquistHz > 22050 ? 20000 : report.nyquistHz;

    if (tab === 'spectrogram') {
      const frames = report.spectrogramFrames;
      const bins = report.spectrogramBins;
      const viewStart = Math.max(0, Math.min(1 - 1 / zoom, pan));
      const f0 = Math.floor(viewStart * frames);
      const fCount = Math.max(1, Math.floor(frames / zoom));
      const freqFractionCap = Math.min(1, maxDisplayHz / Math.max(1, report.nyquistHz));

      const img = ctx.createImageData(plotW, plotH);
      for (let x = 0; x < plotW; x++) {
        const fi = Math.min(frames - 1, f0 + Math.floor((x / plotW) * fCount));
        const col = report.spectrogramMatrixDb[fi] ?? [];
        for (let y = 0; y < plotH; y++) {
          const frac = (1 - y / Math.max(1, plotH - 1)) * freqFractionCap;
          const bi = Math.min(bins - 1, Math.floor(frac * (bins - 1)));
          const db = col[bi] ?? dbMin;
          const [r, g, b] = dbToColor(db, dbMin, dbMax);
          const idx = (y * plotW + x) * 4;
          img.data[idx] = r;
          img.data[idx + 1] = g;
          img.data[idx + 2] = b;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, padL, padT);

      // Color legend bar on the right
      const legX = padL + plotW + 12;
      const legW = 14;
      const legImg = ctx.createImageData(legW, plotH);
      for (let y = 0; y < plotH; y++) {
        const t = 1 - y / Math.max(1, plotH - 1);
        const db = dbMin + t * (dbMax - dbMin);
        const [r, g, b] = dbToColor(db, dbMin, dbMax);
        for (let x = 0; x < legW; x++) {
          const idx = (y * legW + x) * 4;
          legImg.data[idx] = r;
          legImg.data[idx + 1] = g;
          legImg.data[idx + 2] = b;
          legImg.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(legImg, legX, padT);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.strokeRect(legX, padT, legW, plotH);

      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '10px monospace';
      const ticks = 5;
      for (let i = 0; i <= ticks; i++) {
        const y = padT + (i / ticks) * plotH;
        const dbVal = Math.round(dbMax - (i / ticks) * (dbMax - dbMin));
        ctx.fillText(`${dbVal} dB`, legX + legW + 5, Math.min(padT + plotH - 2, Math.max(padT + 9, y + 3)));
      }
    } else if (tab === 'spectrum') {
      const bins = report.spectrumBinsDb;
      const peak = report.peakSpectrumBinsDb;
      const n = bins.length;
      const nyq = report.nyquistHz;

      const drawCurve = (arr: number[], stroke: string) => {
        ctx.beginPath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        for (let x = 0; x < plotW; x++) {
          const frac = x / Math.max(1, plotW - 1);
          const freq = logScale
            ? 20 * Math.pow(Math.max(1, maxDisplayHz / 20), frac)
            : frac * maxDisplayHz;
          const idx = Math.min(n - 1, Math.max(0, Math.round((freq / nyq) * (n - 1))));
          const db = Math.max(-120, Math.min(0, arr[idx] ?? -120));
          const y = padT + ((0 - db) / 120) * plotH;
          if (x === 0) ctx.moveTo(padL + x, y);
          else ctx.lineTo(padL + x, y);
        }
        ctx.stroke();
      };
      drawCurve(peak, 'rgba(245, 158, 11, 0.45)');
      drawCurve(bins, '#38bdf8');
    } else {
      const wf = report.waveformBins;
      const n = wf.length;
      const midY = padT + plotH / 2;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      for (let i = 0; i < n; i++) {
        const x = padL + (i / Math.max(1, n - 1)) * plotW;
        const barW = Math.max(1, plotW / Math.max(1, n));
        const yMax = midY - wf[i].max * (plotH / 2);
        const yMin = midY - wf[i].min * (plotH / 2);
        ctx.fillRect(x, yMax, barW, Math.max(1, yMin - yMax));
      }
    }

    // Axes & gridlines
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '11px monospace';

    if (tab === 'spectrogram') {
      for (let i = 0; i <= 4; i++) {
        const y = padT + (i / 4) * plotH;
        const hz = maxDisplayHz * (1 - i / 4);
        ctx.fillText(formatFreqTick(hz), 6, Math.min(padT + plotH, Math.max(padT + 10, y + 4)));
      }
      const startSec = Math.max(0, Math.min(1 - 1 / zoom, pan)) * report.durationSec;
      const spanSec = report.durationSec / zoom;
      const subSec = spanSec < 30;
      for (let i = 0; i <= 4; i++) {
        const x = padL + (i / 4) * plotW;
        const sec = startSec + (i / 4) * spanSec;
        const label = formatClock(sec, subSec);
        ctx.fillText(label, Math.min(padL + plotW - 36, x), h - 8);
      }
    } else if (tab === 'spectrum') {
      for (let i = 0; i <= 6; i++) {
        const y = padT + (i / 6) * plotH;
        ctx.fillText(`${-i * 20} dBFS`, 6, Math.min(padT + plotH, Math.max(padT + 10, y + 4)));
      }
      ctx.fillText(logScale ? '20 Hz (Log)' : '0 Hz', padL, h - 8);
      ctx.fillText(formatFreqTick(maxDisplayHz), padL + plotW - 64, h - 8);
    } else {
      ctx.fillText('+1.0 FS', 8, padT + 10);
      ctx.fillText('0.0', 22, padT + plotH / 2 + 4);
      ctx.fillText('-1.0 FS', 8, padT + plotH);
      ctx.fillText('0:00', padL, h - 8);
      ctx.fillText(formatClock(report.durationSec), padL + plotW - 42, h - 8);
    }
  }, [report, tab, zoom, pan, logScale, audibleFocus, dbMin, dbMax]);

  const metricsSummary = useMemo(() => {
    if (!report) return [];
    return [
      {
        label: 'Sample Peak',
        val: `${report.samplePeakDbfs.toFixed(2)} dBFS`,
        tip: 'Mức đỉnh mẫu PCM lớn nhất (0 dBFS = Full Scale).',
      },
      {
        label: 'True Peak (4x)',
        val: `${report.truePeakDbtp.toFixed(2)} dBTP`,
        tip: 'Đỉnh liên mẫu ước lượng bằng 4x oversampling (khác Sample Peak).',
      },
      {
        label: 'Integrated LUFS',
        val: typeof report.integratedLoudnessLufs === 'number' ? `${report.integratedLoudnessLufs.toFixed(2)} LUFS` : '—',
        tip: 'Độ lớn âm lượng tích hợp ước lượng theo BS.1770 (không thay thế đo kiểm chuẩn phần cứng).',
      },
      {
        label: 'LRA',
        val: typeof report.loudnessRangeLu === 'number' ? `${report.loudnessRangeLu.toFixed(2)} LU` : '—',
        tip: 'Dải động âm lượng (Loudness Range), đo biến thiên độ lớn theo thời gian.',
      },
      {
        label: 'Crest Factor',
        val: `${report.crestFactorDb.toFixed(2)} dB`,
        tip: 'Tỉ số Peak / RMS (đặc trưng độ động tức thời, khác LRA).',
      },
      {
        label: 'Full-Scale Samples',
        val: `${report.clippedSamples}`,
        tip: 'Số mẫu chạm ngưỡng Full Scale (>= 1.0 FS); không tự khẳng định méo nghe được.',
      },
    ];
  }, [report]);

  if (!track) return null;

  return (
    <OverlayPortal layer="modal">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Phân tích phổ âm thanh · ${track.title}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
        className="not-modal-backdrop-enter pointer-events-auto fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
        data-testid="audio-spectrum-analyzer-modal"
      >
        <div
          ref={modalCardRef}
          className="lp-glass-panel not-modal-enter flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <img
                src={track.artworkUrl || DEFAULT_DOREMI_ARTWORK_URL}
                alt={track.title}
                onError={(e) => {
                  if (e.currentTarget.src !== DEFAULT_DOREMI_ARTWORK_URL) {
                    e.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                  }
                }}
                className="h-12 w-12 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h2 className="truncate text-[16px] font-bold text-[var(--text-primary)]">
                    Phân tích phổ âm thanh · {track.title}
                  </h2>
                </div>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                  {track.artist} · {report?.codec.toUpperCase() ?? track.codec ?? '—'} ·{' '}
                  {report ? `${report.validBitDepth}-bit / ${(report.sampleRateHz / 1000).toFixed(1)} kHz` : 'Đang chuẩn bị'} ·{' '}
                  {formatMiB(report?.sourceFileSizeBytes ?? track.fileSizeBytes)}
                </p>
              </div>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              data-testid="analyzer-close-btn"
              aria-label="Đóng trình phân tích phổ âm"
              className="lp-btn-ghost flex h-9 w-9 items-center justify-center rounded-full"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-6 py-2.5 text-[12px]">
            <div className="flex items-center gap-1.5">
              {(['spectrogram', 'spectrum', 'waveform'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                    tab === t
                      ? 'bg-[var(--text-primary)] text-[var(--bg-deep)]'
                      : 'lp-btn-ghost text-[var(--text-secondary)]'
                  }`}
                >
                  {t === 'spectrogram' ? 'Spectrogram' : t === 'spectrum' ? 'Frequency Spectrum' : 'Waveform'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={channelMode}
                onChange={(e) => setChannelMode(e.target.value as ChannelMode)}
                className="lp-surface-input h-8 rounded-full px-3 text-[12px]"
                aria-label="Chọn kênh phân tích"
              >
                <option value="combined">Combined (L+R)</option>
                <option value="left">Left (L)</option>
                <option value="right">Right (R)</option>
              </select>

              <select
                value={fftSize}
                onChange={(e) => setFftSize(Number(e.target.value))}
                className="lp-surface-input h-8 rounded-full px-3 text-[12px]"
                aria-label="Kích thước FFT"
              >
                {[1024, 2048, 4096, 8192].map((sz) => (
                  <option key={sz} value={sz}>
                    FFT {sz}
                  </option>
                ))}
              </select>

              {tab === 'spectrum' && (
                <button
                  type="button"
                  onClick={() => setLogScale((v) => !v)}
                  className="lp-btn-ghost h-8 rounded-full px-3"
                >
                  {logScale ? 'Log Hz' : 'Linear Hz'}
                </button>
              )}

              {tab !== 'waveform' && report && report.nyquistHz > 22050 && (
                <button
                  type="button"
                  onClick={() => setAudibleFocus((v) => !v)}
                  className="lp-btn-ghost h-8 rounded-full px-3"
                >
                  {audibleFocus ? '0–20 kHz' : 'Full Nyquist'}
                </button>
              )}

              {tab === 'spectrogram' && (
                <>
                  <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Sàn dB</span>
                    <select
                      value={dbMin}
                      onChange={(e) => setDbMin(Number(e.target.value))}
                      aria-label="Ngưỡng dB tối thiểu"
                      className="lp-surface-input h-8 rounded-full px-2 text-[11.5px]"
                    >
                      {[-120, -100, -80, -60].map((v) => (
                        <option key={v} value={v}>
                          {v} dB
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(8, z * 2))}
                    className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
                    title="Phóng to hiển thị"
                    aria-label="Phóng to hiển thị"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom((z) => Math.max(1, z / 2));
                      setPan(0);
                    }}
                    className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
                    title="Thu nhỏ hiển thị"
                    aria-label="Thu nhỏ hiển thị"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  {zoom > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPan((p) => Math.max(0, p - 0.5 / zoom))}
                        className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
                        title="Cuộn trái"
                        aria-label="Cuộn trái"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPan((p) => Math.min(1 - 1 / zoom, p + 0.5 / zoom))}
                        className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
                        title="Cuộn phải"
                        aria-label="Cuộn phải"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setPan(0);
                      setDbMin(-100);
                      setDbMax(0);
                    }}
                    className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
                    title="Đặt lại góc nhìn & thang dB"
                    aria-label="Đặt lại góc nhìn"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Chart Area */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            {loading && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-[var(--text-primary)]">
                    Đang giải mã và phân tích file gốc ({progress?.percent ?? 0}%)...
                  </span>
                  <button
                    type="button"
                    onClick={() => void window.losslessApi?.cancelTrackSpectrumAnalysis?.()}
                    className="lp-btn-ghost rounded-full px-3 py-1 text-[11.5px]"
                  >
                    Hủy
                  </button>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[var(--accent-primary)] transition-all"
                    style={{ width: `${progress?.percent ?? 10}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-[12.5px] text-rose-300">
                {error}
              </div>
            )}

            {report && (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#090b10]">
                  <canvas
                    ref={canvasRef}
                    width={920}
                    height={360}
                    className="h-[320px] w-full cursor-crosshair"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const padLeftFrac = 70 / 920;
                      const padRightFrac = (tab === 'spectrogram' ? 84 : 20) / 920;
                      const padTopFrac = 16 / 360;
                      const padBottomFrac = 32 / 360;
                      const rx = Math.max(
                        0,
                        Math.min(
                          1,
                          ((e.clientX - rect.left) / rect.width - padLeftFrac) /
                            Math.max(0.01, 1 - padLeftFrac - padRightFrac),
                        ),
                      );
                      const ry = Math.max(
                        0,
                        Math.min(
                          1,
                          1 -
                            ((e.clientY - rect.top) / rect.height - padTopFrac) /
                              Math.max(0.01, 1 - padTopFrac - padBottomFrac),
                        ),
                      );
                      const maxHz = audibleFocus && report.nyquistHz > 22050 ? 20000 : report.nyquistHz;
                      if (tab === 'spectrogram') {
                        const hz = Math.round(ry * maxHz);
                        const viewStart = Math.max(0, Math.min(1 - 1 / zoom, pan));
                        const sec = rx * (report.durationSec / zoom) + viewStart * report.durationSec;
                        const fi = Math.min(
                          report.spectrogramFrames - 1,
                          Math.floor((viewStart + rx / zoom) * report.spectrogramFrames),
                        );
                        const bi = Math.min(
                          report.spectrogramBins - 1,
                          Math.floor((hz / Math.max(1, report.nyquistHz)) * (report.spectrogramBins - 1)),
                        );
                        const dbVal = report.spectrogramMatrixDb[fi]?.[bi];
                        const dbStr = typeof dbVal === 'number' ? `~${dbVal.toFixed(1)} dBFS` : '—';
                        setHoverText(
                          `${formatClock(sec, true)} · ${formatFreqTick(hz)} · ${dbStr} · ${channelMode}`,
                        );
                      } else if (tab === 'spectrum') {
                        const hz = logScale
                          ? 20 * Math.pow(Math.max(1, maxHz / 20), rx)
                          : rx * maxHz;
                        const idx = Math.min(
                          report.spectrumBinsDb.length - 1,
                          Math.max(0, Math.round((hz / Math.max(1, report.nyquistHz)) * (report.spectrumBinsDb.length - 1))),
                        );
                        const avgDb = report.spectrumBinsDb[idx];
                        const pkDb = report.peakSpectrumBinsDb[idx];
                        setHoverText(
                          `${formatFreqTick(hz)} · Avg ${avgDb?.toFixed(1) ?? '—'} / Peak ${pkDb?.toFixed(1) ?? '—'} dBFS · ${channelMode}`,
                        );
                      } else {
                        const sec = rx * report.durationSec;
                        const idx = Math.min(
                          report.waveformBins.length - 1,
                          Math.max(0, Math.floor(rx * report.waveformBins.length)),
                        );
                        const bin = report.waveformBins[idx];
                        setHoverText(
                          `${formatClock(sec, true)} · [${bin?.min.toFixed(3) ?? '0'}, ${bin?.max.toFixed(3) ?? '0'}] FS · ${channelMode}`,
                        );
                      }
                    }}
                    onMouseLeave={() => setHoverText('')}
                  />
                  {hoverText && (
                    <div className="pointer-events-none absolute right-3 top-2 rounded-lg bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white">
                      {hoverText}
                    </div>
                  )}
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {metricsSummary.map((m) => (
                    <div
                      key={m.label}
                      title={m.tip}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3 py-2.5"
                    >
                      <div className="text-[10.5px] text-[var(--text-muted)] uppercase">{m.label}</div>
                      <div className="font-mono-tabular mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">
                        {m.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer / Provenance */}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-4 py-2.5 text-[11.5px] text-[var(--text-secondary)]">
                  <p>
                    <strong>Nguồn phân tích:</strong> File gốc ({report.sourcePath}) · FFT {report.fftSize} (Hann) · Kênh{' '}
                    {report.channelMode} · Nyquist {formatFreqTick(report.nyquistHz)} · Ma trận tổng quan {report.spectrogramFrames}×{report.spectrogramBins}
                    {zoom > 1 ? ` · Zoom hiển thị ${zoom}x` : ''}
                    {report.cached ? ' · (Đã đọc từ cache)' : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Phổ tần giúp quan sát đặc điểm của nguồn âm thanh, nhưng không thể tự xác nhận nguồn gốc lossless của bản thu (Source provenance: Unverified).
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
