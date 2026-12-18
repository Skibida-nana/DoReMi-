import { useState } from 'react';
import { Download, FolderOpen, HardDrive, X } from 'lucide-react';
import type {
  CloudDownloadCollisionPolicy,
  CloudDownloadMode,
  CloudTrackRecord,
} from '../../../../shared/contracts/cloud-drive';
import { cloudStore, useCloudDriveSnapshot } from '../../stores/cloud-store';
import { uiStore } from '../../stores/ui-store';

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'Không rõ';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export function DownloadDestinationModal({
  track,
  onClose,
  onStarted,
}: {
  track: CloudTrackRecord;
  onClose: () => void;
  onStarted?: () => void;
}) {
  const cloud = useCloudDriveSnapshot();
  const prefs = cloud.downloadPreferences;
  const breakdown = cloud.storageBreakdown;

  const [mode, setMode] = useState<CloudDownloadMode>(prefs?.defaultMode ?? 'offline');
  const [exportDir, setExportDir] = useState<string>(prefs?.defaultExportDir ?? '');
  const [collisionPolicy, setCollisionPolicy] = useState<CloudDownloadCollisionPolicy>('rename');
  const [importToLocal, setImportToLocal] = useState<boolean>(
    Boolean(prefs?.autoImportExportedToLocal),
  );
  const [rememberPref, setRememberPref] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);

  const handleBrowse = async () => {
    const res = await cloudStore.pickDestinationFolder('Chọn thư mục lưu file nhạc gốc');
    if (!res.canceled && res.folderPath) {
      setExportDir(res.folderPath);
    }
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      if (rememberPref) {
        await cloudStore.updateDownloadPreferences({
          defaultMode: mode,
          defaultExportDir: exportDir || prefs?.defaultExportDir,
          autoImportExportedToLocal: importToLocal,
        });
      }
      await cloudStore.startDownload({
        trackId: track.trackId,
        mode,
        destinationDir: mode === 'export' ? exportDir : undefined,
        collisionPolicy,
        importToLocal: mode === 'export' ? importToLocal : false,
      });
      uiStore.showToast(
        mode === 'offline'
          ? `Đã thêm "${track.title}" vào hàng đợi tải offline.`
          : `Đã bắt đầu tải file gốc "${track.title}".`,
      );
      onStarted?.();
      onClose();
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Không thể bắt đầu tải xuống.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="download-destination-modal"
      className="not-modal-backdrop-enter fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="not-modal-enter lp-glass-panel w-full max-w-md space-y-4 rounded-[24px] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">Tải xuống</h3>
            <p className="truncate text-[12.5px] text-[var(--text-secondary)]">
              {track.title} {track.artist ? `— ${track.artist}` : ''}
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

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="download-mode-offline"
            onClick={() => setMode('offline')}
            className={`rounded-2xl border p-3 text-left transition ${
              mode === 'offline'
                ? 'border-[var(--user-accent)] bg-[var(--surface-glass-light)]'
                : 'border-[var(--border-subtle)] opacity-75 hover:opacity-100'
            }`}
          >
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Tải để nghe offline
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
              Lưu riêng trong NỐT, giữ nguyên nguồn Google Drive.
            </div>
          </button>
          <button
            type="button"
            data-testid="download-mode-export"
            onClick={() => setMode('export')}
            className={`rounded-2xl border p-3 text-left transition ${
              mode === 'export'
                ? 'border-[var(--user-accent)] bg-[var(--surface-glass-light)]'
                : 'border-[var(--border-subtle)] opacity-75 hover:opacity-100'
            }`}
          >
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Tải file nhạc gốc
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
              Xuất file nguyên bản ra thư mục bạn chọn.
            </div>
          </button>
        </div>

        {mode === 'offline' ? (
          <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-3 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">Thư mục offline NỐT</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  uiStore.navigate('settings');
                }}
                className="text-[11.5px] font-medium text-[var(--user-accent)] hover:underline"
              >
                Cài đặt lưu trữ
              </button>
            </div>
            <div className="truncate font-mono text-[11.5px] text-[var(--text-primary)]">
              {prefs?.offlineStorageDir ?? 'Mặc định (AppData)'}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--text-secondary)]">
              <span>Dung lượng ước tính: {formatBytes(track.fileSizeBytes)}</span>
              {breakdown?.freeSpaceBytes !== null && breakdown?.freeSpaceBytes !== undefined && (
                <span>Còn trống: {formatBytes(breakdown.freeSpaceBytes)}</span>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-3 text-[12px]">
            <div>
              <div className="mb-1 text-[var(--text-muted)]">Thư mục lưu file gốc</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={exportDir}
                  onChange={(e) => setExportDir(e.target.value)}
                  className="lp-surface-input h-8 min-w-0 flex-1 rounded-lg px-2.5 text-[11.5px]"
                />
                <button
                  type="button"
                  data-testid="download-browse-folder-btn"
                  onClick={() => void handleBrowse()}
                  className="lp-btn-ghost inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-glass)] px-2.5 text-[11.5px]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Chọn</span>
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="text-[var(--text-muted)]">Khi trùng tên file</span>
              <select
                value={collisionPolicy}
                onChange={(e) => setCollisionPolicy(e.target.value as CloudDownloadCollisionPolicy)}
                className="lp-surface-input h-7 rounded-lg px-2 text-[11.5px]"
              >
                <option value="rename">Tự động đổi tên</option>
                <option value="skip">Bỏ qua</option>
                <option value="replace">Ghi đè</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={importToLocal}
                onChange={(e) => setImportToLocal(e.target.checked)}
              />
              <span>Thêm bản xuất vào Thư viện máy sau khi tải xong</span>
            </label>
            <div className="text-[11px] text-[var(--text-muted)]">
              Dung lượng file: {formatBytes(track.fileSizeBytes)}
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={rememberPref}
            onChange={(e) => setRememberPref(e.target.checked)}
          />
          <span>Ghi nhớ lựa chọn này</span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="lp-btn-ghost h-9 rounded-xl px-4 text-[12.5px]"
          >
            Hủy
          </button>
          <button
            type="button"
            data-testid="download-confirm-btn"
            disabled={submitting || (mode === 'export' && !exportDir.trim())}
            onClick={() => void handleConfirm()}
            className="not-btn-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--user-accent)] px-4 text-[12.5px] font-semibold text-[var(--user-accent-on)] disabled:opacity-45"
          >
            {mode === 'offline' ? <HardDrive className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
            <span>{submitting ? 'Đang tạo...' : 'Tải xuống'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
