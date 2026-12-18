import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { UpdateChannel, UpdateStatus } from '../../../../shared/types/update';
import { useUpdateState, updateStore } from '../../stores/update-store';
import { uiStore } from '../../stores/ui-store';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function formatStatusLabel(status: UpdateStatus): string {
  switch (status) {
    case 'idle':
      return 'Chưa kiểm tra';
    case 'checking':
      return 'Đang kiểm tra...';
    case 'up-to-date':
      return 'Đã là phiên bản mới nhất';
    case 'update-available':
      return 'Có bản cập nhật mới';
    case 'downloading':
      return 'Đang tải xuống...';
    case 'download-interrupted':
      return 'Tải xuống bị gián đoạn';
    case 'verifying':
      return 'Đang xác minh toàn vẹn...';
    case 'ready-to-install':
      return 'Sẵn sàng cài đặt';
    case 'installing':
      return 'Đang cài đặt...';
    case 'failed':
      return 'Kiểm tra thất bại';
  }
}

const CHANNEL_OPTIONS: ReadonlyArray<{ id: UpdateChannel; label: string; desc: string }> = [
  { id: 'stable', label: 'Stable', desc: 'Phiên bản ổn định (Khuyến nghị)' },
  { id: 'beta', label: 'Beta', desc: 'Trải nghiệm sớm tính năng mới' },
  { id: 'dev', label: 'Dev / Internal', desc: 'Kênh thử nghiệm nội bộ' },
];

export function UpdateSettingsSection() {
  const state = useUpdateState();
  const userAccent = uiStore.getUserAccentPalette();
  const [showReleaseNotes, setShowReleaseNotes] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const isElectron = typeof window !== 'undefined' && Boolean(window.losslessApi?.updateGetState);

  const available = state.availableUpdate;
  const progress = state.progress;
  const isBusy =
    busyAction ||
    state.status === 'checking' ||
    state.status === 'downloading' ||
    state.status === 'verifying' ||
    state.status === 'installing';

  const handleCheck = async () => {
    setBusyAction(true);
    try {
      await updateStore.checkForUpdates();
    } finally {
      setBusyAction(false);
    }
  };

  const handleChannelChange = async (channel: UpdateChannel) => {
    if (channel === state.channel || state.status === 'downloading' || state.status === 'installing') {
      return;
    }
    await updateStore.setChannel(channel);
  };

  const handleDownload = async (confirmFullUpdate = false) => {
    setBusyAction(true);
    try {
      await updateStore.startDownload({ confirmFullUpdate });
    } finally {
      setBusyAction(false);
    }
  };

  const handleInstallNow = async () => {
    setBusyAction(true);
    try {
      await updateStore.installNow();
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="settings-updates-section">
      {/* Header Card: Version + Status + Check Action */}
      <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                Cập nhật ứng dụng
              </h2>
              <span
                data-testid="update-current-version"
                style={{
                  backgroundColor: `rgba(${userAccent.glowRgb}, 0.14)`,
                  borderColor: `rgba(${userAccent.glowRgb}, 0.32)`,
                  color: userAccent.activeHex,
                }}
                className="font-mono-tabular rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold"
              >
                v{state.currentVersion}
              </span>
              <span
                data-testid="update-status-badge"
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-glass-strong)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)]"
              >
                {formatStatusLabel(state.status)}
              </span>
            </div>

            <p className="text-[12.5px] text-[var(--text-muted)]">
              {available
                ? `Phiên bản mới nhất: v${available.version} (${available.channel.toUpperCase()})`
                : state.lastCheckedAt
                  ? `Kiểm tra lần cuối: ${new Date(state.lastCheckedAt).toLocaleString('vi-VN')}`
                  : 'Phân phối qua GitHub Releases · Ưu tiên tải vi sai tiết kiệm băng thông.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="update-open-whats-new-btn"
              disabled={!isElectron}
              onClick={() => void updateStore.openWhatsNew()}
              className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-medium transition disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
              <span>Có gì mới</span>
            </button>
            <button
              type="button"
              data-testid="update-check-btn"
              disabled={!isElectron || isBusy}
              onClick={() => void handleCheck()}
              className="lp-btn-ghost inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[12.5px] font-semibold transition disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${state.status === 'checking' ? 'animate-spin' : ''}`}
                style={{ color: userAccent.activeHex }}
              />
              <span>Kiểm tra cập nhật</span>
            </button>
          </div>
        </div>

        {/* Channel Selector */}
        <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Kênh cập nhật (Release Channel)
              </p>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Mặc định dùng Stable. Không tự động hạ cấp hoặc chuyển sang kênh thử nghiệm.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-strong)] p-1">
              {CHANNEL_OPTIONS.map((opt) => {
                const active = state.channel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`update-channel-${opt.id}`}
                    title={opt.desc}
                    disabled={state.status === 'downloading' || state.status === 'installing'}
                    onClick={() => void handleChannelChange(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
                      active
                        ? 'text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: `rgba(${userAccent.glowRgb}, 0.18)`,
                            color: userAccent.activeHex,
                          }
                        : undefined
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Available Update / Download / Ready to Install Card */}
      {(available ||
        state.status === 'downloading' ||
        state.status === 'download-interrupted' ||
        state.status === 'verifying' ||
        state.status === 'ready-to-install' ||
        state.status === 'failed') && (
        <div
          data-testid="update-action-card"
          className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-6 space-y-4"
        >
          {state.errorMessage && (
            <div
              data-testid="update-error-banner"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[12.5px] text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{state.errorMessage}</p>
                {state.errorCode && (
                  <p className="font-mono-tabular mt-0.5 text-[11px] opacity-75">
                    Mã trạng thái: {state.errorCode}
                  </p>
                )}
              </div>
            </div>
          )}

          {available && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4" style={{ color: userAccent.activeHex }} />
                  <span className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    NỐT v{available.version}
                  </span>
                  {available.differentialAvailable ? (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      Hỗ trợ tải vi sai (Delta)
                    </span>
                  ) : (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      Cần tải bản đầy đủ
                    </span>
                  )}
                </div>
                {available.fullInstallerBytes > 0 && (
                  <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    Dung lượng bộ cài đầy đủ: {formatBytes(available.fullInstallerBytes)}
                  </p>
                )}
              </div>

              {state.status === 'update-available' && (
                <div className="flex flex-wrap items-center gap-2">
                  {available.requiresFullUpdateConfirmation ? (
                    <button
                      type="button"
                      data-testid="update-confirm-full-btn"
                      disabled={isBusy}
                      onClick={() => void handleDownload(true)}
                      style={{
                        backgroundColor: userAccent.activeHex,
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[12.5px] font-semibold text-[#0B0C10] transition hover:brightness-110 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Xác nhận tải bản đầy đủ</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="update-download-btn"
                      disabled={isBusy}
                      onClick={() => void handleDownload(false)}
                      style={{
                        backgroundColor: userAccent.activeHex,
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[12.5px] font-semibold text-[#0B0C10] transition hover:brightness-110 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Tải bản cập nhật</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="update-defer-btn"
                    onClick={() => void updateStore.deferUpdate()}
                    className="lp-btn-ghost inline-flex h-9 items-center rounded-xl px-3 text-[12px] font-medium"
                  >
                    Để sau
                  </button>
                </div>
              )}

              {state.status === 'download-interrupted' && (
                <button
                  type="button"
                  data-testid="update-retry-btn"
                  onClick={() =>
                    void handleDownload(Boolean(available.requiresFullUpdateConfirmation))
                  }
                  className="lp-btn-ghost inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[12.5px] font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Thử tải lại</span>
                </button>
              )}
            </div>
          )}

          {/* Download Progress */}
          {(state.status === 'downloading' || state.status === 'ready-to-install') && progress && (
            <div className="space-y-2" data-testid="update-progress-block">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  Đã tải {formatBytes(progress.transferredBytes)}
                  {progress.totalBytes > 0 ? ` / ${formatBytes(progress.totalBytes)}` : ''}
                  {progress.bytesPerSecond > 0
                    ? ` · ${formatBytes(progress.bytesPerSecond)}/s`
                    : ''}
                </span>
                <div className="flex items-center gap-2">
                  {progress.mode === 'differential' && progress.savingsPercent !== null && (
                    <span className="font-mono-tabular rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      Delta · Tiết kiệm {progress.savingsPercent}%
                    </span>
                  )}
                  <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {Math.round(progress.percent)}%
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-glass-strong)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.min(100, Math.max(0, progress.percent))}%`,
                    backgroundColor: userAccent.activeHex,
                  }}
                />
              </div>
              {state.status === 'downloading' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="update-cancel-btn"
                    onClick={() => void updateStore.cancelDownload()}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Hủy tải xuống</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Ready to Install */}
          {state.status === 'ready-to-install' && (
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    Bản cập nhật v{state.downloadedVersion} đã xác minh SHA-512 và sẵn sàng cài đặt
                  </span>
                </div>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {state.isAudioPlaying
                    ? 'Nhạc đang phát — NỐT sẽ không tự khởi động lại cho đến khi bạn xác nhận.'
                    : 'Toàn bộ thư viện, playlist, cài đặt và phiên nghe nhạc sẽ được bảo toàn.'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  data-testid="update-install-now-btn"
                  disabled={busyAction}
                  onClick={() => void handleInstallNow()}
                  style={{ backgroundColor: userAccent.activeHex }}
                  className="inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[12.5px] font-semibold text-[#0B0C10] transition hover:brightness-110 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Cài đặt &amp; Khởi động lại</span>
                </button>
              </div>
            </div>
          )}

          {/* Release Notes (Sanitized Plain Text, zero HTML execution) */}
          {available?.releaseNotes && (
            <div className="border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setShowReleaseNotes((v) => !v)}
                className="text-[12.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showReleaseNotes ? '▾ Ẩn ghi chú phát hành' : '▸ Xem ghi chú phát hành'}
              </button>
              {showReleaseNotes && (
                <pre
                  data-testid="update-release-notes"
                  className="mt-2.5 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-strong)] p-3.5 font-sans text-[12.5px] leading-relaxed text-[var(--text-secondary)]"
                >
                  {available.releaseNotes.markdown}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recovery & Integrity Status (IUR-10) */}
      {(state.recovery.hasPreviousBackup || !state.recovery.startupHealthy) && (
        <div
          data-testid="update-recovery-card"
          className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-5 text-[12.5px]"
        >
          <div className="flex items-start gap-2.5">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <div className="space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">
                Khôi phục &amp; An toàn phiên bản
              </p>
              {!state.recovery.startupHealthy && state.recovery.lastFailureReason && (
                <p className="text-amber-300">{state.recovery.lastFailureReason}</p>
              )}
              {state.recovery.hasPreviousBackup && state.recovery.previousVersion && (
                <p className="text-[var(--text-muted)]">
                  Đã lưu bản sao bộ cài khôi phục v{state.recovery.previousVersion} (
                  {formatBytes(state.recovery.backupSizeBytes)}) tại thư mục dữ liệu người dùng.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
