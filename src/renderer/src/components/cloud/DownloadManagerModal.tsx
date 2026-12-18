import { useMemo, useState } from 'react';
import { FolderOpen, RefreshCw, Trash2, X, XCircle } from 'lucide-react';
import type { CloudDownloadJobRecord } from '../../../../shared/contracts/cloud-drive';
import { cloudStore, useCloudDriveSnapshot } from '../../stores/cloud-store';
import { uiStore } from '../../stores/ui-store';

type FilterTab = 'all' | 'offline' | 'export' | 'active' | 'completed' | 'failed';

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

function statusLabel(job: CloudDownloadJobRecord): string {
  switch (job.status) {
    case 'queued':
      return 'Đang chờ';
    case 'resolving':
      return 'Đang chuẩn bị';
    case 'downloading':
      return 'Đang tải';
    case 'paused':
      return 'Tạm dừng';
    case 'verifying':
      return 'Đang kiểm tra';
    case 'completed':
      return 'Hoàn tất';
    case 'failed':
      return 'Lỗi';
    case 'cancelled':
      return 'Đã hủy';
    case 'removing':
      return 'Đang xóa';
    case 'removed':
      return 'Đã xóa bản offline';
  }
}

export function DownloadManagerModal({ onClose }: { onClose: () => void }) {
  const cloud = useCloudDriveSnapshot();
  const [filter, setFilter] = useState<FilterTab>('all');
  const jobs = cloud.downloadJobs ?? [];

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (filter === 'offline') return job.mode === 'offline';
      if (filter === 'export') return job.mode === 'export';
      if (filter === 'active') {
        return ['queued', 'resolving', 'downloading', 'verifying'].includes(job.status);
      }
      if (filter === 'completed') return job.status === 'completed';
      if (filter === 'failed') return job.status === 'failed' || job.status === 'cancelled';
      return true;
    });
  }, [jobs, filter]);

  return (
    <div
      data-testid="download-manager-modal"
      className="not-modal-backdrop-enter fixed inset-0 z-[135] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="not-modal-enter lp-glass-panel flex max-h-[82vh] w-full max-w-2xl flex-col gap-3 rounded-[24px] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Quản lý tải xuống
            </h3>
            <p className="text-[12px] text-[var(--text-muted)]">
              Theo dõi tiến độ tải offline trong NỐT và xuất file nhạc gốc.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Tất cả'],
              ['offline', 'Offline'],
              ['export', 'Xuất file gốc'],
              ['active', 'Đang tải'],
              ['completed', 'Hoàn tất'],
              ['failed', 'Lỗi / Hủy'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                filter === id
                  ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)]'
                  : 'border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-[160px] flex-1 space-y-2 overflow-y-auto pr-1">
          {filteredJobs.length === 0 ? (
            <div className="flex h-36 items-center justify-center text-[12.5px] text-[var(--text-muted)]">
              Chưa có lượt tải nào trong mục này.
            </div>
          ) : (
            filteredJobs.map((job) => {
              const hasTotal = Boolean(job.expectedSizeBytes && job.expectedSizeBytes > 0);
              const pct = hasTotal
                ? Math.min(100, Math.round((job.downloadedBytes / job.expectedSizeBytes!) * 100))
                : null;
              const isActive = ['queued', 'resolving', 'downloading', 'verifying'].includes(job.status);

              return (
                <div
                  key={job.jobId}
                  data-testid={`download-job-${job.jobId}`}
                  className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          {job.title}
                        </span>
                        <span className="shrink-0 rounded-full border border-[var(--border-glass)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {job.mode === 'offline' ? 'Offline NỐT' : 'File gốc'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>{job.artist ?? 'Google Drive'}</span>
                        <span>·</span>
                        <span>{statusLabel(job)}</span>
                        <span>·</span>
                        <span>
                          {formatBytes(job.downloadedBytes)}
                          {hasTotal ? ` / ${formatBytes(job.expectedSizeBytes)}` : ''}
                        </span>
                        {job.speedBytesPerSec ? (
                          <>
                            <span>·</span>
                            <span>{formatBytes(job.speedBytesPerSec)}/s</span>
                          </>
                        ) : null}
                      </div>
                      {job.finalPath && job.mode === 'export' && (
                        <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                          {job.finalPath}
                        </div>
                      )}
                      {job.errorMessage && (
                        <div className="mt-1 text-[11px] text-rose-400">{job.errorMessage}</div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {isActive && (
                        <button
                          type="button"
                          onClick={() => void cloudStore.cancelDownload(job.jobId)}
                          className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Hủy</span>
                        </button>
                      )}
                      {(job.status === 'failed' || job.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => void cloudStore.retryDownload(job.jobId)}
                          className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Thử lại</span>
                        </button>
                      )}
                      {job.mode === 'offline' && job.status === 'completed' && (
                        <button
                          type="button"
                          data-testid={`remove-offline-job-${job.trackId}`}
                          onClick={() =>
                            void cloudStore.removeOffline(job.trackId).catch((err) => {
                              uiStore.showToast(err instanceof Error ? err.message : 'Không thể xóa bản offline.');
                            })
                          }
                          className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-amber-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa bản tải xuống</span>
                        </button>
                      )}
                      {job.mode === 'export' && job.status === 'completed' && job.finalPath && (
                        <button
                          type="button"
                          onClick={() => void cloudStore.openExportFolder(job.finalPath!)}
                          className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px]"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Mở thư mục</span>
                        </button>
                      )}
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => void cloudStore.removeDownloadJob(job.jobId)}
                          aria-label="Xóa khỏi lịch sử"
                          className="lp-btn-ghost flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isActive && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/25">
                      {pct !== null ? (
                        <div
                          className="h-full rounded-full bg-[var(--user-accent)] transition-all duration-150"
                          style={{ width: `${pct}%` }}
                        />
                      ) : (
                        <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--user-accent)]" />
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
