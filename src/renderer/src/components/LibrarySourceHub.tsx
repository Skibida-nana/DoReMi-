import { Cloud, Download, HardDrive, Layers, LogIn, Plus, RefreshCw, Server, Settings } from 'lucide-react';
import type { LibrarySourceId } from '../../../shared/contracts/library-source';
import { cloudStore, useCloudDriveSnapshot } from '../stores/cloud-store';
import { useConnectClientSnapshot } from '../stores/connect-store';
import { uiStore } from '../stores/ui-store';

export function LibrarySourceHub({
  activeSourceId,
  onOpenDownloadManager,
}: {
  activeSourceId: LibrarySourceId;
  onOpenDownloadManager: () => void;
}) {
  const cloud = useCloudDriveSnapshot();
  const connect = useConnectClientSnapshot();

  const activeAccount =
    cloud.accounts.find((a) => a.accountId === cloud.activeAccountId) ?? cloud.accounts[0] ?? null;
  const gdriveConnected = activeAccount?.status === 'connected' || activeAccount?.status === 'refreshing';
  const gdriveExpired = activeAccount?.status === 'reauth_required';
  const activeDownloadsCount = (cloud.downloadJobs ?? []).filter((j) =>
    ['queued', 'resolving', 'downloading', 'verifying'].includes(j.status),
  ).length;

  const hosts = new Map((connect?.rememberedHosts ?? []).map((h) => [h.hostId, h]));
  if (connect?.activeHost) hosts.set(connect.activeHost.hostId, connect.activeHost);

  const handleConnectGoogleDrive = async () => {
    if (!cloud.configured) {
      uiStore.showToast('Cần cấu hình OAuth Client Google Drive trong Cài đặt trước khi kết nối.');
      uiStore.navigate('settings');
      return;
    }
    try {
      await cloudStore.connect();
      uiStore.setLibrarySource('gdrive');
      uiStore.showToast('Đã kết nối Google Drive.');
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Không thể kết nối Google Drive.');
    }
  };

  return (
    <div
      data-testid="library-source-hub"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="source-hub-local"
          onClick={() => uiStore.setLibrarySource('local')}
          className={`not-btn-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition ${
            activeSourceId === 'local'
              ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)]'
              : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
          }`}
        >
          <HardDrive className="h-3.5 w-3.5" />
          <span>Máy tính này</span>
        </button>

        <button
          type="button"
          data-testid="source-hub-gdrive"
          onClick={() => uiStore.setLibrarySource('gdrive')}
          className={`not-btn-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition ${
            activeSourceId === 'gdrive'
              ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)]'
              : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
          }`}
        >
          <Cloud className="h-3.5 w-3.5" />
          <span>Google Drive</span>
          {cloud.isScanning ? (
            <RefreshCw className="h-3 w-3 animate-spin" />
          ) : gdriveConnected ? (
            <span className="rounded-full bg-black/20 px-1.5 py-0.2 text-[10px]">
              {cloud.tracks.length}
            </span>
          ) : null}
        </button>

        {!gdriveConnected && (
          <button
            type="button"
            data-testid="source-hub-gdrive-connect"
            onClick={() => void handleConnectGoogleDrive()}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-glass)] px-2.5 text-[11.5px] font-medium text-[var(--user-accent)] hover:bg-white/10"
          >
            <LogIn className="h-3 w-3" />
            <span>{gdriveExpired ? 'Kết nối lại' : 'Kết nối Google Drive'}</span>
          </button>
        )}

        {Array.from(hosts.values()).map((host) => {
          const id: LibrarySourceId = `connect:${host.hostId}`;
          const isActiveHost = connect?.activeHost?.hostId === host.hostId && connect?.status === 'connected';
          const transportTag = isActiveHost
            ? connect?.activeTransport === 'lan-direct'
              ? 'LAN'
              : /trycloudflare\.com|\.ts\.net|ngrok|tunnel/i.test(connect?.activeEndpointDisplay ?? '')
                ? 'Tunnel'
                : 'HTTPS'
            : null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => uiStore.setLibrarySource(id)}
              className={`not-btn-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition ${
                activeSourceId === id
                  ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)]'
                  : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              <span>{host.displayName}</span>
              {transportTag && (
                <span className="rounded-full bg-black/20 px-1.5 text-[10px]">{transportTag}</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          data-testid="source-hub-all"
          onClick={() => uiStore.setLibrarySource('all')}
          className={`not-btn-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition ${
            activeSourceId === 'all'
              ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)]'
              : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Tất cả nguồn</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="source-hub-downloads-btn"
          onClick={onOpenDownloadManager}
          className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-glass)] px-3 text-[11.5px] font-medium"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Tải xuống</span>
          {activeDownloadsCount > 0 && (
            <span className="rounded-full bg-[var(--user-accent)] px-1.5 text-[10px] font-semibold text-[var(--user-accent-on)]">
              {activeDownloadsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          data-testid="source-hub-add-source-btn"
          onClick={() => uiStore.navigate('settings')}
          className="lp-btn-ghost inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11.5px] text-[var(--text-secondary)]"
          title="Cài đặt nguồn nhạc & lưu trữ"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Thêm nguồn</span>
          <Settings className="h-3 w-3 opacity-70 sm:hidden" />
        </button>
      </div>
    </div>
  );
}
