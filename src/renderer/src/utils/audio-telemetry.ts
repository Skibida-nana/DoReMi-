/**
 * Read-only Audio Telemetry Foundation for NVE visualizers (Now Playing horizontal,
 * Focus Vinyl visible-arc, Orbital Vinyl 360-degree).
 *
 * Strictly non-blocking, bounded, and isolated from real-time audio execution:
 * - Never generates synthetic spectrum data when telemetry is unavailable.
 * - Never alters output PCM, DSP, or Pure Audio state.
 * - Respects Pure Audio mode, disabled spectrum, paused state, hidden window, and Reduced Motion.
 * - Matches backend buffer-size expectations (e.g., WebAudio frequencyBinCount = 512/1024
 *   and Native NALI_SPECTRUM_BINS) via bounded raw read + perceptual aggregation into <= 256 bins.
 */

export const MAX_TELEMETRY_SPECTRUM_BINS = 256;
export const MAX_RAW_BACKEND_BINS = 2048;

export type TelemetryUnavailableReason =
  | 'pure-audio'
  | 'spectrum-disabled'
  | 'paused'
  | 'hidden'
  | 'reduced-motion'
  | 'unavailable';

export interface AudioSpectrumSource {
  readSpectrumData(target: Uint8Array): boolean;
  getAnalyserBinCount(): number;
}

export interface AudioTelemetrySampleContext {
  isPlaying: boolean;
  spectrumEnabled: boolean;
  pureAudioRequested: boolean;
  isHidden: boolean;
  reducedMotion: boolean;
}

export interface AudioTelemetrySampleResult {
  available: boolean;
  binCount: number;
  rawBinCount: number;
  reason: TelemetryUnavailableReason | null;
}

export type NveSpectrumRingVariant = 'horizontal' | 'arc' | 'orbital' | 'orbital-horizontal';

export interface AdaptiveWaveformColorResult {
  strokeHex: string;
  glowRgb: string;
  contrastRatio: number;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrast(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Resolves background-aware waveform foreground color targeting >= 3:1 contrast
 * while preserving hue identity. Memoizable per track/theme/mode (zero per-frame cost).
 */
export function resolveAdaptiveWaveformColor(input: {
  accentHex: string;
  themeMode: 'dark' | 'light';
  bgHex?: string;
}): AdaptiveWaveformColorResult {
  const baseRgb = parseHexRgb(input.accentHex) ?? [139, 92, 246];
  const bgRgb =
    (input.bgHex ? parseHexRgb(input.bgHex) : null) ??
    (input.themeMode === 'light' ? [242, 244, 248] : [14, 16, 22]);
  const bgLum = relLuminance(bgRgb[0], bgRgb[1], bgRgb[2]);

  let [r, g, b] = baseRgb;
  let ratio = contrast(relLuminance(r, g, b), bgLum);

  // Nudge luminance away from representative background until >= 3.2:1 or clamped
  for (let step = 0; step < 10 && ratio < 3.2; step += 1) {
    if (bgLum < 0.35) {
      // Dark background -> brighten waveform preserving hue ratio
      r = clampByte(r + (255 - r) * 0.2);
      g = clampByte(g + (255 - g) * 0.2);
      b = clampByte(b + (255 - b) * 0.2);
    } else {
      // Light background -> deepen waveform preserving hue ratio
      r = clampByte(r * 0.8);
      g = clampByte(g * 0.8);
      b = clampByte(b * 0.8);
    }
    ratio = contrast(relLuminance(r, g, b), bgLum);
  }

  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return {
    strokeHex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    glowRgb: `${r}, ${g}, ${b}`,
    contrastRatio: Number(ratio.toFixed(2)),
  };
}

export function computeSpectrumRingGeometry(
  variant: NveSpectrumRingVariant,
  discRadiusPx: number,
) {
  if (variant === 'arc') {
    // Detached external soundwave: sits 30px+ outside the circular progress arc
    // (progress arc is ~discRadiusPx + 14..24px), with generous 84px peak displacement (R19-05).
    return {
      baseRadiusPx: discRadiusPx + 54,
      maxExtendPx: 84,
      startAngle: -Math.PI * 0.55,
      endAngle: Math.PI * 0.55,
    };
  }
  // Orbital: dedicated outer lane for enlarged record + expressive Fluid Wave (15-26% radius deformation)
  return {
    baseRadiusPx: Math.round(discRadiusPx * 1.14 + 14),
    maxExtendPx: Math.max(54, Math.round(discRadiusPx * 0.24)),
    startAngle: -Math.PI / 2,
    endAngle: Math.PI * 1.5,
  };
}

export class BoundedAudioTelemetrySession {
  private outputBuffer: Uint8Array;
  private rawBuffer: Uint8Array;
  private disposed = false;

  constructor(outputBins: number = MAX_TELEMETRY_SPECTRUM_BINS) {
    const safeBins = Math.max(16, Math.min(MAX_TELEMETRY_SPECTRUM_BINS, Math.floor(outputBins)));
    this.outputBuffer = new Uint8Array(safeBins);
    this.rawBuffer = new Uint8Array(Math.max(512, safeBins));
  }

  getBuffer(): Uint8Array {
    return this.outputBuffer;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  sample(
    source: AudioSpectrumSource,
    context: AudioTelemetrySampleContext,
  ): AudioTelemetrySampleResult {
    if (this.disposed) {
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'unavailable' };
    }
    if (context.isHidden) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'hidden' };
    }
    if (context.reducedMotion) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'reduced-motion' };
    }
    if (context.pureAudioRequested) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'pure-audio' };
    }
    if (!context.spectrumEnabled) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'spectrum-disabled' };
    }
    if (!context.isPlaying) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'paused' };
    }

    const rawBinCount = Math.min(MAX_RAW_BACKEND_BINS, Math.max(0, source.getAnalyserBinCount()));
    if (rawBinCount <= 0) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount: 0, reason: 'unavailable' };
    }

    if (this.rawBuffer.length < rawBinCount) {
      this.rawBuffer = new Uint8Array(rawBinCount);
    }

    const ok = source.readSpectrumData(this.rawBuffer);
    if (!ok) {
      this.outputBuffer.fill(0);
      return { available: false, binCount: 0, rawBinCount, reason: 'unavailable' };
    }

    const outCount = Math.min(this.outputBuffer.length, rawBinCount);
    if (rawBinCount <= this.outputBuffer.length) {
      for (let i = 0; i < outCount; i += 1) {
        this.outputBuffer[i] = this.rawBuffer[i] ?? 0;
      }
      for (let i = outCount; i < this.outputBuffer.length; i += 1) {
        this.outputBuffer[i] = 0;
      }
      return { available: true, binCount: outCount, rawBinCount, reason: null };
    }

    // Perceptual peak-preserving downsampling from rawBinCount -> outputBuffer.length
    const ratio = rawBinCount / this.outputBuffer.length;
    for (let i = 0; i < this.outputBuffer.length; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.max(start + 1, Math.min(rawBinCount, Math.floor((i + 1) * ratio)));
      let peak = 0;
      for (let j = start; j < end; j += 1) {
        const val = this.rawBuffer[j] ?? 0;
        if (val > peak) peak = val;
      }
      this.outputBuffer[i] = peak;
    }

    return { available: true, binCount: this.outputBuffer.length, rawBinCount, reason: null };
  }

  dispose(): void {
    this.outputBuffer.fill(0);
    this.rawBuffer.fill(0);
    this.disposed = true;
  }
}

const SPECTRUM_LOG_MIN_HZ = Math.log10(36);
const SPECTRUM_LOG_MAX_HZ = Math.log10(16000);
const SPECTRUM_ASSUMED_NYQUIST_HZ = 24000;

/**
 * Samples an expressive, normalized `[0..1]` magnitude for a logarithmic spectrum bar `[normStart..normEnd]`
 * from real FFT byte bins (`0..255`). Uses fractional linear interpolation when a bar maps to `< 1.5` FFT bins
 * (eliminating low-frequency flat plateaus / staircase artifacts) and a weighted peak+average blend for wider
 * upper-frequency bands, with gentle perceptual HF balance and zero synthetic/random data.
 */
export function sampleInterpolatedSpectrumBar(
  raw: Uint8Array,
  binCount: number,
  normStart: number,
  normEnd: number,
  intensity: number,
): { normalized: number; rawPeak: number } {
  if (binCount <= 0 || raw.length === 0) {
    return { normalized: 0, rawPeak: 0 };
  }

  const t0 = Math.max(0, Math.min(1, normStart));
  const t1 = Math.max(t0, Math.min(1, normEnd));
  const tCenter = (t0 + t1) * 0.5;

  let sampledByte: number;
  let rawPeak: number;

  if (binCount <= 64) {
    // Input is already logarithmically mapped (e.g. Rust 64-band perceptual spectrum).
    // Sample linearly in band-index space with Catmull-Rom interpolation — NO double-log warp!
    const exactIdx = tCenter * Math.max(0, binCount - 1);
    const i1 = Math.max(0, Math.min(binCount - 1, Math.floor(exactIdx)));
    const i0 = Math.max(0, i1 - 1);
    const i2 = Math.min(binCount - 1, i1 + 1);
    const i3 = Math.min(binCount - 1, i1 + 2);
    const u = exactIdx - i1;
    const p0 = raw[i0] ?? 0;
    const p1 = raw[i1] ?? 0;
    const p2 = raw[i2] ?? p1;
    const p3 = raw[i3] ?? p2;
    const u2 = u * u;
    const u3 = u2 * u;
    const catmull =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * u +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
    sampledByte = Math.max(0, Math.min(255, catmull));
    rawPeak = Math.max(p1, p2);
  } else {
    // Legacy WebAudio linear FFT bins: map logarithmically from 36 Hz..16 kHz
    const f0 = Math.pow(10, SPECTRUM_LOG_MIN_HZ + t0 * (SPECTRUM_LOG_MAX_HZ - SPECTRUM_LOG_MIN_HZ));
    const f1 = Math.pow(10, SPECTRUM_LOG_MIN_HZ + t1 * (SPECTRUM_LOG_MAX_HZ - SPECTRUM_LOG_MIN_HZ));
    const fCenter = Math.sqrt(f0 * f1);

    const exactB0 = (f0 / SPECTRUM_ASSUMED_NYQUIST_HZ) * binCount;
    const exactB1 = (f1 / SPECTRUM_ASSUMED_NYQUIST_HZ) * binCount;
    const exactCenter = Math.max(0, Math.min(binCount - 1, (fCenter / SPECTRUM_ASSUMED_NYQUIST_HZ) * binCount));

    if (exactB1 - exactB0 < 1.5) {
      const lo = Math.max(0, Math.min(binCount - 1, Math.floor(exactCenter)));
      const hi = Math.max(0, Math.min(binCount - 1, lo + 1));
      const frac = Math.max(0, Math.min(1, exactCenter - lo));
      const vLo = raw[lo] ?? 0;
      const vHi = raw[hi] ?? vLo;
      sampledByte = vLo + (vHi - vLo) * frac;
      rawPeak = Math.max(vLo, vHi);
    } else {
      const b0 = Math.max(0, Math.min(binCount - 1, Math.floor(exactB0)));
      const b1 = Math.max(b0, Math.min(binCount - 1, Math.ceil(exactB1)));
      let sum = 0;
      let count = 0;
      let localPeak = 0;
      for (let b = b0; b <= b1; b += 1) {
        const v = raw[b] ?? 0;
        if (v > localPeak) localPeak = v;
        sum += v;
        count += 1;
      }
      const avg = count > 0 ? sum / count : 0;
      sampledByte = 0.62 * localPeak + 0.38 * avg;
      rawPeak = localPeak;
    }
  }

  const clampedIntensity = Math.max(0.15, Math.min(1, intensity));
  if (sampledByte < 6) {
    return { normalized: 0, rawPeak };
  }
  const hfBalance = 1 + tCenter * 0.26;
  const scaled = Math.min(255, sampledByte * hfBalance);
  // v1.2.0 concave perceptual curve with smooth crest-preserving knee above 0.84
  const rawLift = Math.pow(scaled / 255, 0.82) * clampedIntensity * 1.24;
  const normalized =
    rawLift <= 0.84
      ? Math.max(0, rawLift)
      : Math.min(0.99, 0.84 + 0.15 * Math.tanh((rawLift - 0.84) / 0.22));
  return { normalized, rawPeak };
}

/**
 * Computes an organic, spatially continuous contour for Sound Fluid from real spectrum energy,
 * using 3 passes of 3-tap binomial smoothing and resampling to `knotCount` spline knots
 * without fabricating energy on silence or creating a 12 o'clock seam in circular mode.
 */
export function computeFluidWaveContour(
  values: Float32Array | readonly number[],
  knotCount: number,
  circular: boolean,
): number[] {
  const n = values.length;
  const safeKnots = Math.max(4, Math.floor(knotCount));
  if (n === 0) return new Array<number>(safeKnots).fill(0);

  let buf = new Float32Array(n);
  let hasSignal = false;
  for (let i = 0; i < n; i += 1) {
    const v = Number.isFinite(values[i]) ? Math.max(0, Math.min(1, values[i])) : 0;
    buf[i] = v;
    if (v > 0) hasSignal = true;
  }
  if (!hasSignal) return new Array<number>(safeKnots).fill(0);

  let next = new Float32Array(n);
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < n; i += 1) {
      const prevIdx = i === 0 ? (circular ? n - 1 : 0) : i - 1;
      const nextIdx = i === n - 1 ? (circular ? 0 : n - 1) : i + 1;
      next[i] = 0.25 * buf[prevIdx] + 0.5 * buf[i] + 0.25 * buf[nextIdx];
    }
    const tmp = buf;
    buf = next;
    next = tmp;
  }

  const out = new Array<number>(safeKnots);
  const step = n / safeKnots;
  for (let k = 0; k < safeKnots; k += 1) {
    const center = k * step;
    const radius = Math.max(1, Math.floor(step * 0.65));
    let sum = 0;
    let weightSum = 0;
    for (let d = -radius; d <= radius; d += 1) {
      const rawIdx = Math.round(center) + d;
      const idx = circular
        ? ((rawIdx % n) + n) % n
        : Math.max(0, Math.min(n - 1, rawIdx));
      const w = radius + 1 - Math.abs(d);
      sum += buf[idx] * w;
      weightSum += w;
    }
    out[k] = weightSum > 0 ? sum / weightSum : 0;
  }
  return out;
}

/**
 * Computes left-right symmetric `[t0, t1]` normalized frequency ranges around the horizontal center,
 * ensuring identical baseline geometry and energy distribution on both sides for odd or even bar counts.
 */
export function computeMirroredSpectrumNormRange(
  index: number,
  barCount: number,
): { t0: number; t1: number } {
  const safeCount = Math.max(1, barCount);
  if (safeCount === 1) return { t0: 0, t1: 1 };
  const mid = (safeCount - 1) / 2;
  const distFromCenter = Math.abs(index - mid) / mid;
  const span = 1 / Math.max(1, safeCount / 2);
  const t0 = Math.max(0, Math.min(1, distFromCenter));
  const t1 = Math.max(t0, Math.min(1, distFromCenter + span));
  return { t0, t1 };
}

export interface HorizontalBarLayout {
  renderBars: number;
  barWidth: number;
  gap: number;
  lastBarRightEdgePx: number;
}

/**
 * Computes adaptive bar count & width so horizontal spectrum bars always span
 * the full canvas width edge-to-edge without right-edge gaps or clipping.
 */
export function computeHorizontalBarLayout(
  width: number,
  maxBarCount: number,
  gap: number,
  minBarWidth: number,
  minBars = 36,
): HorizontalBarLayout {
  const safeWidth = Math.max(1, width);
  const safeMax = Math.max(1, Math.floor(maxBarCount));
  const safeMinBars = Math.min(safeMax, Math.max(1, Math.floor(minBars)));
  const renderBars = Math.min(
    safeMax,
    Math.max(safeMinBars, Math.floor((safeWidth + gap) / (minBarWidth + gap))),
  );
  const barWidth = Math.max(1, (safeWidth - gap * Math.max(0, renderBars - 1)) / renderBars);
  const lastBarRightEdgePx =
    renderBars > 0 ? (renderBars - 1) * (barWidth + gap) + barWidth : 0;
  return { renderBars, barWidth, gap, lastBarRightEdgePx };
}

/** Telemetry is pulled by visible canvases. Keep its buffers through brief layout handoffs. */
export class ContinuousSpectrumStateStore {
  smoothedBands = new Float32Array(0);
  fluidSmoothedBands = new Float32Array(0);
  peakHold = 0;
  trackId: string | null = null;
  lastActiveAtMs = 0;
  private variant: NveSpectrumRingVariant = 'horizontal';
  private session: BoundedAudioTelemetrySession | null = null;
  private subscribers = 0;
  private retirement?: ReturnType<typeof setTimeout>;

  syncPlayback(trackId: string | null, stopped: boolean) {
    if (this.trackId !== trackId || stopped) {
      this.smoothedBands.fill(0);
      this.fluidSmoothedBands.fill(0);
      this.peakHold = 0;
      this.lastActiveAtMs = 0;
      this.trackId = trackId;
    }
  }

  acquire() {
    clearTimeout(this.retirement);
    const session = this.session ??= new BoundedAudioTelemetrySession();
    this.subscribers++;
    let released = false;
    return { session, release: () => {
      if (released) return;
      released = true;
      if (--this.subscribers === 0) {
        this.retirement = setTimeout(() => {
          session.dispose();
          this.session = null;
        }, 150);
      }
    } };
  }

  seed(count: number, variant: NveSpectrumRingVariant) {
    const remap = (source: Float32Array) => {
      if (!source.length) return new Float32Array(count);
      if (variant === this.variant && source.length === count) return source.slice();
      return Float32Array.from({ length: count }, (_, i) => {
        const t = i / Math.max(1, count - 1);
        const frequency = variant === 'orbital-horizontal' ? Math.abs(2 * t - 1)
          : variant === 'orbital' ? 1 - Math.abs(2 * t - 1) : t;
        const pos = this.variant === 'orbital-horizontal' ? (1 - frequency) / 2
          : this.variant === 'orbital' ? frequency / 2 : frequency;
        const idx = pos * (source.length - 1);
        const lo = Math.floor(idx);
        return source[lo] + (source[Math.ceil(idx)] - source[lo]) * (idx - lo);
      });
    };
    return { bands: remap(this.smoothedBands), fluid: remap(this.fluidSmoothedBands) };
  }

  publish(variant: NveSpectrumRingVariant, bands: Float32Array<ArrayBuffer>,
    fluid: Float32Array<ArrayBuffer>, peak: number, now: number) {
    this.variant = variant;
    this.smoothedBands = bands;
    this.fluidSmoothedBands = fluid;
    this.peakHold = Math.max(peak, this.peakHold * 0.9);
    if (peak > 0) this.lastActiveAtMs = now;
    else if (!bands.some(Boolean) && !fluid.some(Boolean)) this.peakHold = 0;
  }
}

export const continuousSpectrumState = new ContinuousSpectrumStateStore();
