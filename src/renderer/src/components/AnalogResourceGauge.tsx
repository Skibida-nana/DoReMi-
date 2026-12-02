import type { ConnectResourceMetrics, HostLifecycleState } from '@shared/types/connect';

export interface AnalogGaugeProps {
  testId?: string;
  label: string;
  sublabel: string;
  valueText: string;
  unit?: string;
  /** Ratio in [0, 1] for arc & needle; null when measurement is unavailable. */
  ratio: number | null;
  scaleLabel: string;
  detailLine?: string;
  accentColor?: string;
  reducedMotion?: boolean;
  tone?: 'neutral' | 'active' | 'warn' | 'muted';
}

export function clampGaugeRatio(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.min(1, value));
}

export function formatMetricBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function resolveRamScaleBytes(rssBytes: number): { maxBytes: number; label: string } {
  const MB = 1024 * 1024;
  if (rssBytes <= 512 * MB) return { maxBytes: 512 * MB, label: 'Thang 512 MB' };
  if (rssBytes <= 1024 * MB) return { maxBytes: 1024 * MB, label: 'Thang 1 GB' };
  return { maxBytes: 2048 * MB, label: 'Thang 2 GB' };
}

export function resolveUploadScaleBytesPerSec(
  bytesPerSec: number,
  configuredLimitMbps?: number | null,
): { maxBytesPerSec: number; label: string } {
  if (configuredLimitMbps && Number.isFinite(configuredLimitMbps) && configuredLimitMbps > 0) {
    const maxBps = (configuredLimitMbps * 1_000_000) / 8;
    return {
      maxBytesPerSec: maxBps,
      label: `Giới hạn ${configuredLimitMbps} Mbps`,
    };
  }
  const MB = 1024 * 1024;
  if (bytesPerSec <= 2 * MB) return { maxBytesPerSec: 2 * MB, label: 'Thang 2 MB/s' };
  if (bytesPerSec <= 10 * MB) return { maxBytesPerSec: 10 * MB, label: 'Thang 10 MB/s' };
  return { maxBytesPerSec: 50 * MB, label: 'Thang 50 MB/s' };
}

/**
 * Semicircular analog-inspired SVG gauge (180-degree arc, tick marks, needle).
 */
export function AnalogResourceGauge({
  testId,
  label,
  sublabel,
  valueText,
  unit,
  ratio,
  scaleLabel,
  detailLine,
  accentColor = '#A69B87',
  reducedMotion = false,
  tone = 'neutral',
}: AnalogGaugeProps) {
  const clamped = clampGaugeRatio(ratio);
  const cx = 60;
  const cy = 56;
  const r = 42;
  const arcLength = Math.PI * r; // 180° semicircle length
  const dashOffset = clamped === null ? arcLength : arcLength * (1 - clamped);
  const needleAngleDeg = clamped === null ? -90 : -90 + clamped * 180;

  const strokeColor =
    tone === 'warn'
      ? '#f59e0b'
      : tone === 'muted'
        ? 'var(--text-muted)'
        : accentColor;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const transitionClass = reducedMotion ? '' : 'transition-all duration-500 ease-out';

  return (
    <div
      data-testid={testId}
      className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3.5 py-3 text-center"
    >
      <svg
        viewBox="0 0 120 68"
        className="h-[68px] w-[120px] overflow-visible"
        role="img"
        aria-label={`${label}: ${valueText}${unit ? ` ${unit}` : ''}`}
      >
        {/* Background track semicircle */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--border-glass)"
          strokeWidth="6.5"
          strokeLinecap="round"
        />

        {/* Tick marks */}
        {ticks.map((t) => {
          const angleRad = Math.PI * (1 - t);
          const innerR = r - 7.5;
          const outerR = r - 3;
          const x1 = cx + innerR * Math.cos(angleRad);
          const y1 = cy - innerR * Math.sin(angleRad);
          const x2 = cx + outerR * Math.cos(angleRad);
          const y2 = cy - outerR * Math.sin(angleRad);
          return (
            <line
              key={t}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              stroke="var(--text-muted)"
              strokeWidth={t === 0.5 ? '1.4' : '1'}
              opacity={t === 0 || t === 0.5 || t === 1 ? '0.65' : '0.38'}
            />
          );
        })}

        {/* Active value arc */}
        {clamped !== null && clamped > 0 && (
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={arcLength.toFixed(2)}
            strokeDashoffset={dashOffset.toFixed(2)}
            className={transitionClass}
          />
        )}

        {/* Analog needle */}
        <g
          transform={`rotate(${needleAngleDeg.toFixed(1)} ${cx} ${cy})`}
          className={transitionClass}
        >
          <line
            x1={cx}
            y1={cy}
            x2={cx}
            y2={cy - (r - 9)}
            stroke={clamped === null ? 'var(--text-muted)' : 'var(--text-primary)'}
            strokeWidth="2"
            strokeLinecap="round"
            opacity={clamped === null ? '0.35' : '0.9'}
          />
          <circle
            cx={cx}
            cy={cy}
            r="3.5"
            fill={clamped === null ? 'var(--text-muted)' : strokeColor}
          />
        </g>
      </svg>

      <div className="mt-1 flex items-baseline justify-center gap-1">
        <span className="font-mono-tabular text-[17px] font-bold leading-none text-[var(--text-primary)]">
          {valueText}
        </span>
        {unit && (
          <span className="text-[11px] font-medium text-[var(--text-muted)]">{unit}</span>
        )}
      </div>

      <p className="mt-1 text-[11.5px] font-semibold text-[var(--text-primary)]">{label}</p>
      <p className="text-[10.5px] text-[var(--text-muted)]">{sublabel}</p>
      <p className="mt-0.5 text-[10px] text-[var(--text-muted)] opacity-80">{scaleLabel}</p>
      {detailLine && (
        <p className="font-mono-tabular mt-1 text-[10.5px] text-[var(--text-secondary)]">
          {detailLine}
        </p>
      )}
    </div>
  );
}

export interface HostResourceGaugeGridProps {
  hostState: HostLifecycleState;
  metrics: ConnectResourceMetrics | null | undefined;
  maxActiveClients: number;
  activeSessionsCount: number;
  authorizedDeviceCount: number;
  configuredRemoteLimitMbps?: number | null;
  accentColor: string;
  reducedMotion?: boolean;
  onOpenDetailedResources?: () => void;
}

export function HostResourceGaugeGrid({
  hostState,
  metrics,
  maxActiveClients,
  activeSessionsCount,
  authorizedDeviceCount,
  configuredRemoteLimitMbps,
  accentColor,
  reducedMotion = false,
  onOpenDetailedResources,
}: HostResourceGaugeGridProps) {
  const isStopped = hostState === 'STOPPED';
  const cpuRaw = !isStopped ? (metrics?.appProcessMetrics.processCpuPercent ?? null) : null;
  const cpuRatio = cpuRaw !== null ? Math.min(1, Math.max(0, cpuRaw / 100)) : null;

  const rssBytes = !isStopped && metrics ? metrics.appProcessMetrics.rssBytes : null;
  const ramScale = resolveRamScaleBytes(rssBytes ?? 0);
  const ramRatio = rssBytes !== null ? Math.min(1, rssBytes / ramScale.maxBytes) : null;

  const totalBps = !isStopped && metrics ? metrics.hostMetrics.currentThroughputBytesPerSec : null;
  const lanBps = !isStopped && metrics ? (metrics.hostMetrics.lanThroughputBytesPerSec ?? 0) : 0;
  const remoteBps = !isStopped && metrics ? (metrics.hostMetrics.remoteThroughputBytesPerSec ?? 0) : 0;
  const uploadScale = resolveUploadScaleBytesPerSec(totalBps ?? 0, configuredRemoteLimitMbps);
  const uploadRatio = totalBps !== null ? Math.min(1, totalBps / uploadScale.maxBytesPerSec) : null;

  const connectedCount = !isStopped && metrics ? metrics.hostMetrics.connectedDeviceCount : null;
  const clientLimit = Math.max(1, maxActiveClients);
  const deviceRatio =
    isStopped || connectedCount === null ? null : Math.min(1, activeSessionsCount / clientLimit);

  return (
    <div data-testid="host-resource-gauges" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[12px] font-semibold text-[var(--text-primary)]">
            Đồng hồ tài nguyên NỐT Host
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {isStopped
              ? 'Host đang tắt — chỉ số sẽ hiển thị khi bật chia sẻ.'
              : hostState === 'STANDBY'
                ? 'Host đang chờ (Standby) — chưa có client stream.'
                : 'Đo thực tế tiến trình chính & luồng truyền tải (3 giây/nhịp khi mở trang).'}
          </p>
        </div>
        {onOpenDetailedResources && (
          <button
            type="button"
            onClick={onOpenDetailedResources}
            className="text-[11.5px] font-semibold text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
          >
            Chi tiết tài nguyên
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AnalogResourceGauge
          testId="gauge-cpu"
          label="CPU Tiến trình chính"
          sublabel="Phạm vi: Main Process"
          valueText={cpuRaw !== null ? `${cpuRaw}` : '—'}
          unit={cpuRaw !== null ? '%' : undefined}
          ratio={cpuRatio}
          scaleLabel={cpuRaw !== null && cpuRaw > 100 ? 'Vượt 100% (đa nhân)' : 'Thang 0–100%'}
          accentColor={accentColor}
          reducedMotion={reducedMotion}
          tone={cpuRaw !== null && cpuRaw >= 80 ? 'warn' : isStopped ? 'muted' : 'active'}
        />

        <AnalogResourceGauge
          testId="gauge-ram"
          label="RAM Tiến trình"
          sublabel="Bộ nhớ RSS thực tế"
          valueText={rssBytes !== null ? formatMetricBytes(rssBytes) : '—'}
          ratio={ramRatio}
          scaleLabel={ramScale.label}
          detailLine={
            metrics && !isStopped
              ? `Heap ${formatMetricBytes(metrics.appProcessMetrics.heapUsedBytes)}`
              : undefined
          }
          accentColor={accentColor}
          reducedMotion={reducedMotion}
          tone={isStopped ? 'muted' : 'active'}
        />

        <AnalogResourceGauge
          testId="gauge-upload"
          label="Tốc độ Upload"
          sublabel="LAN + Remote HTTPS"
          valueText={totalBps !== null ? `${formatMetricBytes(totalBps)}/s` : '—'}
          ratio={uploadRatio}
          scaleLabel={uploadScale.label}
          detailLine={
            !isStopped
              ? `LAN ${formatMetricBytes(lanBps)}/s · Remote ${formatMetricBytes(remoteBps)}/s`
              : undefined
          }
          accentColor={accentColor}
          reducedMotion={reducedMotion}
          tone={isStopped ? 'muted' : 'active'}
        />

        <AnalogResourceGauge
          testId="gauge-devices"
          label="Thiết bị & Stream"
          sublabel={`Đã cấp quyền: ${authorizedDeviceCount}`}
          valueText={isStopped ? '—' : `${activeSessionsCount} / ${clientLimit}`}
          ratio={deviceRatio}
          scaleLabel={`Giới hạn ${clientLimit} stream`}
          detailLine={
            !isStopped && connectedCount !== null
              ? `Đang kết nối: ${connectedCount}`
              : undefined
          }
          accentColor={accentColor}
          reducedMotion={reducedMotion}
          tone={isStopped ? 'muted' : 'active'}
        />
      </div>
    </div>
  );
}
