import { useState } from 'react';
import { Cloud, Download, FolderOpen, FolderPlus, HardDrive, LogIn, LogOut, RefreshCw, Trash2, Upload } from 'lucide-react';
import { parseGoogleDriveFolderInput, type CloudTrackRecord } from '../../../../shared/contracts/cloud-drive';
import { cloudStore, useCloudDriveSnapshot } from '../../stores/cloud-store';
import { uiStore } from '../../stores/ui-store';
import { DownloadDestinationModal } from './DownloadDestinationModal';
import { DownloadManagerModal } from './DownloadManagerModal';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export function GoogleDriveSettingsSection() {
  const cloud = useCloudDriveSnapshot();
  const [folderIdInput, setFolderIdInput] = useState('');
  const [folderNameInput, setFolderNameInput] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [downloadTarget, setDownloadTarget] = useState<CloudTrackRecord | null>(null);
  const [showDownloads, setShowDownloads] = useState(false);

  const activeAccount =
    cloud.accounts.find((a) => a.accountId === cloud.activeAccountId) ?? cloud.accounts[0] ?? null;

  const runAction = async (key: string, fn: () => Promise<void>, okToast?: string) => {
    setBusy(key);
    try {
      await fn();
      if (okToast) uiStore.showToast(okToast);
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Thao tác Google Drive thất bại.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      data-testid="settings-google-drive-section"
      className="lp-glass-panel space-y-4 rounded-[24px] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cloud className="h-5 w-5 text-[var(--user-accent)]" />
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Google Drive (Nhạc Đám mây Cá nhân)
            </h3>
            <p className="text-[12px] text-[var(--text-muted)]">
              Chỉ đọc, lưu token mã hóa qua Windows safeStorage, phát trực tiếp byte gốc.
            </p>
          </div>
        </div>
        <span
          data-testid="gdrive-status-badge"
          className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass-light)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
        >
          {!cloud.configured
            ? 'Chưa nhập OAuth JSON'
            : activeAccount
              ? `${activeAccount.email ?? activeAccount.accountId} (${activeAccount.status})`
              : 'Chưa kết nối'}
        </span>
      </div>

      {/* OAuth Client Import + Connect/Disconnect */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="gdrive-import-oauth-btn"
          disabled={busy !== null}
          onClick={() =>
            void runAction('import', async () => {
              const res = await cloudStore.importOAuthClient();
              if (!res.canceled) uiStore.showToast('Đã nhập cấu hình OAuth Client an toàn.');
            })
          }
          className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-glass)] px-3.5 text-[12.5px] font-medium"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{cloud.configured ? `Đổi OAuth JSON (${cloud.clientIdPreview})` : 'Nhập OAuth Client JSON'}</span>
        </button>

        {(!activeAccount || activeAccount.status !== 'connected') && (
          <button
            type="button"
            data-testid="gdrive-connect-btn"
            disabled={!cloud.configured || busy !== null}
            onClick={() =>
              void runAction('connect', () => cloudStore.connect(), 'Đã kết nối Google Drive.')
            }
            className="not-btn-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--user-accent)] px-4 text-[12.5px] font-semibold text-[var(--user-accent-on)] disabled:opacity-45"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{activeAccount?.status === 'reauth_required' ? 'Đăng nhập lại Google Drive' : 'Kết nối Google Drive'}</span>
          </button>
        )}

        {activeAccount && activeAccount.status !== 'disconnected' && (
          <button
            type="button"
            data-testid="gdrive-disconnect-btn"
            disabled={busy !== null}
            onClick={() =>
              void runAction(
                'disconnect',
                () => cloudStore.disconnect(activeAccount.accountId),
                'Đã ngắt kết nối và thu hồi token Google Drive.',
              )
            }
            className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-400/40 px-3.5 text-[12.5px] font-medium text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Ngắt kết nối</span>
          </button>
        )}
      </div>

      {/* Folder selection & scan */}
      {activeAccount && activeAccount.status === 'connected' && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              data-testid="gdrive-folder-id-input"
              value={folderIdInput}
              onChange={(e) => setFolderIdInput(e.target.value)}
              placeholder="Dán link thư mục Google Drive hoặc Folder ID (hoặc root)"
              className="lp-surface-input h-9 min-w-[200px] flex-1 rounded-xl px-3 text-[12.5px]"
            />
            <input
              type="text"
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              placeholder="Tên hiển thị (tùy chọn)"
              className="lp-surface-input h-9 w-48 rounded-xl px-3 text-[12.5px]"
            />
            <button
              type="button"
              data-testid="gdrive-add-folder-btn"
              disabled={!folderIdInput.trim() || busy !== null}
              onClick={() =>
                void runAction('add-folder', async () => {
                  const normalizedFolderId = parseGoogleDriveFolderInput(folderIdInput);
                  await cloudStore.addFolder(
                    activeAccount.accountId,
                    normalizedFolderId,
                    folderNameInput.trim() || normalizedFolderId,
                  );
                  setFolderIdInput('');
                  setFolderNameInput('');
                }, 'Đã thêm thư mục Google Drive.')
              }
              className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-glass)] px-3 text-[12.5px]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Thêm thư mục</span>
            </button>
            <button
              type="button"
              data-testid="gdrive-scan-btn"
              disabled={cloud.folders.length === 0 || busy !== null}
              onClick={() =>
                void runAction('scan', () => cloudStore.scanFolders(activeAccount.accountId))
              }
              className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-glass)] px-3 text-[12.5px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${cloud.isScanning ? 'animate-spin' : ''}`} />
              <span>Quét thư mục</span>
            </button>
          </div>

          {cloud.lastScanSummary && (
            <p className="text-[11.5px] text-[var(--text-muted)]">{cloud.lastScanSummary}</p>
          )}

          {cloud.folders.length > 0 && (
            <div className="space-y-1.5">
              {cloud.folders.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-xl bg-[var(--surface-glass-light)] px-3 py-2 text-[12px]">
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {f.folderName} <span className="text-[var(--text-muted)]">({f.folderId})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(`rm-${f.id}`, () =>
                        cloudStore.removeFolder(f.accountId, f.folderId),
                      )
                    }
                    className="lp-btn-ghost rounded-lg p-1 text-red-400"
                    aria-label="Gỡ thư mục"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {cloud.tracks.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
              <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                Bài hát Google Drive đã lập chỉ mục ({cloud.tracks.length})
              </p>
              <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                {cloud.tracks.slice(0, 50).map((t) => (
                  <div key={t.trackId} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-glass-light)] px-3 py-1.5 text-[12px]">
                    <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                      {t.title} {t.artist ? `— ${t.artist}` : ''}
                    </span>
                    {t.isPinnedOffline ? (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            `unpin-${t.trackId}`,
                            () => cloudStore.removeOffline(t.trackId),
                            `Đã xóa bản tải xuống của "${t.title}".`,
                          )
                        }
                        className="lp-btn-ghost shrink-0 rounded-lg px-2 py-1 text-[11px] text-amber-300"
                      >
                        Xóa bản tải xuống
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDownloadTarget(t)}
                        className="lp-btn-ghost inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Tải xuống</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cache & Storage Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-[12px]">
        <div className="flex items-center gap-2 text-[var(--text-secondary)]">
          <HardDrive className="h-4 w-4 text-[var(--text-muted)]" />
          <span>
            Cache tạm: <strong>{formatBytes(cloud.cacheStats.tempCacheBytes)}</strong> /{' '}
            {formatBytes(cloud.cacheStats.maxTempCacheBytes)} · Offline đã ghim:{' '}
            <strong>{formatBytes(cloud.cacheStats.offlinePinnedBytes)}</strong> ({cloud.cacheStats.pinnedTrackCount} bài)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Giới hạn cache tạm Google Drive"
            value={cloud.cacheStats.maxTempCacheBytes}
            onChange={(e) =>
              void runAction('limit', () => cloudStore.setCacheLimitBytes(Number(e.target.value)))
            }
            className="lp-surface-input h-8 rounded-lg px-2 text-[11.5px]"
          >
            <option value={512 * 1024 * 1024}>512 MiB</option>
            <option value={1024 * 1024 * 1024}>1 GiB</option>
            <option value={2 * 1024 * 1024 * 1024}>2 GiB</option>
            <option value={5 * 1024 * 1024 * 1024}>5 GiB</option>
            <option value={10 * 1024 * 1024 * 1024}>10 GiB</option>
          </select>
          <button
            type="button"
            data-testid="gdrive-clear-cache-btn"
            disabled={cloud.cacheStats.tempCacheBytes === 0 || busy !== null}
            onClick={() =>
              void runAction('clear-cache', () => cloudStore.clearTempCache(), 'Đã xóa cache tạm Google Drive.')
            }
            className="lp-btn-ghost h-8 rounded-lg border border-[var(--border-glass)] px-2.5 text-[11.5px] disabled:opacity-45"
          >
            Xóa cache tạm
          </button>
          <button
            type="button"
            data-testid="gdrive-open-downloads-btn"
            onClick={() => setShowDownloads(true)}
            className="lp-btn-ghost inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-glass)] px-2.5 text-[11.5px]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Quản lý tải xuống</span>
          </button>
        </div>
      </div>

      {/* Storage & Downloads Settings */}
      <div
        data-testid="storage-and-downloads-settings"
        className="space-y-3 border-t border-[var(--border-subtle)] pt-3 text-[12px]"
      >
        <div className="font-semibold text-[var(--text-primary)]">Lưu trữ và tải xuống</div>
        <div className="grid gap-2.5 md:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-3">
            <div className="text-[11.5px] text-[var(--text-muted)]">Thư mục lưu nhạc offline của NỐT</div>
            <div className="truncate font-mono text-[11px] text-[var(--text-primary)]">
              {cloud.downloadPreferences?.offlineStorageDir ?? 'Mặc định (AppData)'}
            </div>
            <button
              type="button"
              data-testid="migrate-offline-storage-btn"
              disabled={busy !== null}
              onClick={() =>
                void runAction('migrate-offline', async () => {
                  const res = await cloudStore.pickDestinationFolder('Chọn thư mục mới cho nhạc offline NỐT');
                  if (!res.canceled && res.folderPath) {
                    await cloudStore.migrateOfflineStorage(res.folderPath);
                    uiStore.showToast('Đã di chuyển thư mục lưu trữ offline an toàn.');
                  }
                })
              }
              className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-glass)] px-2.5 text-[11px]"
            >
              <FolderOpen className="h-3 w-3" />
              <span>Đổi &amp; di chuyển thư mục offline</span>
            </button>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-3">
            <div className="text-[11.5px] text-[var(--text-muted)]">Thư mục mặc định khi tải file nhạc gốc</div>
            <div className="truncate font-mono text-[11px] text-[var(--text-primary)]">
              {cloud.downloadPreferences?.defaultExportDir ?? 'Music/NOT Downloads'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="change-export-dir-btn"
                disabled={busy !== null}
                onClick={() =>
                  void runAction('change-export-dir', async () => {
                    const res = await cloudStore.pickDestinationFolder('Chọn thư mục mặc định cho file nhạc gốc');
                    if (!res.canceled && res.folderPath) {
                      await cloudStore.updateDownloadPreferences({ defaultExportDir: res.folderPath });
                      uiStore.showToast('Đã cập nhật thư mục tải file gốc.');
                    }
                  })
                }
                className="lp-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-glass)] px-2.5 text-[11px]"
              >
                <FolderOpen className="h-3 w-3" />
                <span>Chọn thư mục</span>
              </button>
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={cloud.downloadPreferences?.askForDestination ?? true}
                  onChange={(e) =>
                    void cloudStore.updateDownloadPreferences({ askForDestination: e.target.checked })
                  }
                />
                <span>Hỏi mỗi lần tải</span>
              </label>
            </div>
          </div>
        </div>

        {cloud.storageBreakdown && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
            <span>Nhạc offline: <strong>{formatBytes(cloud.storageBreakdown.offlineMusicBytes)}</strong></span>
            <span>Cache stream: <strong>{formatBytes(cloud.storageBreakdown.tempCacheBytes)}</strong></span>
            <span>Artwork: <strong>{formatBytes(cloud.storageBreakdown.artworkBytes)}</strong></span>
            <span>Lyrics/Meta: <strong>{formatBytes(cloud.storageBreakdown.metadataLyricsBytes)}</strong></span>
            {cloud.storageBreakdown.freeSpaceBytes !== null && (
              <span>Trống trên ổ đĩa: <strong>{formatBytes(cloud.storageBreakdown.freeSpaceBytes)}</strong></span>
            )}
          </div>
        )}
      </div>

      {downloadTarget && (
        <DownloadDestinationModal
          track={downloadTarget}
          onClose={() => setDownloadTarget(null)}
          onStarted={() => setShowDownloads(true)}
        />
      )}
      {showDownloads && <DownloadManagerModal onClose={() => setShowDownloads(false)} />}
    </section>
  );
}
