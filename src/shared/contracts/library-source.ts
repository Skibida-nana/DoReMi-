import { isGdriveTrackId } from './cloud-drive';
import { parseRemoteTrackId } from './connect-api';
import type { ConnectClientSnapshot } from '../types/connect';

export type LibrarySourceId = 'all' | 'local' | `connect:${string}` | 'gdrive';
export type LibrarySourceStatus = 'ready' | 'offline' | 'unavailable' | 'revoked' | 'connecting';

const localCapabilities = {
  songs: true, albums: true, artists: true, folders: true, playlists: true, favorites: true,
  search: true, metadata: true, artwork: true, lyrics: true, playback: true, edit: true,
};

const hostCapabilities = {
  ...localCapabilities, folders: false, playlists: false, favorites: false, edit: false,
};

export function trackLibrarySource(trackId: string): LibrarySourceId {
  if (isGdriveTrackId(trackId)) return 'gdrive';
  const remote = parseRemoteTrackId(trackId);
  return remote ? `connect:${remote.hostId}` : 'local';
}

export function hostLibraryStatus(snapshot: ConnectClientSnapshot | null, hostId: string): LibrarySourceStatus {
  if (!snapshot || (snapshot.activeHost?.hostId ?? snapshot.intendedHostId) !== hostId) return 'unavailable';
  if (snapshot.smartState === 'ACCESS_REVOKED' || snapshot.smartState === 'SECURITY_BLOCKED' ||
      snapshot.smartState === 'AUTHORIZATION_REQUIRED' || snapshot.lastErrorCode === 'ACCESS_REVOKED' ||
      snapshot.lastErrorCode === 'AUTH_FAILED' || snapshot.lastErrorCode === 'HOST_IDENTITY_MISMATCH') {
    return 'revoked';
  }
  if (snapshot.status === 'connected' && snapshot.activeHost?.hostId === hostId) return 'ready';
  if (snapshot.smartState === 'HOST_UNAVAILABLE' || snapshot.smartState === 'NETWORK_UNAVAILABLE') return 'offline';
  return snapshot.status === 'connecting' || snapshot.status === 'reconnecting' ? 'connecting' : 'unavailable';
}

export function librarySources(
  snapshot: ConnectClientSnapshot | null,
  options?: { gdriveAvailable?: boolean },
) {
  const local = { id: 'local' as const, name: 'Máy tính này', status: 'ready' as const, capabilities: localCapabilities };
  const hosts = new Map((snapshot?.rememberedHosts ?? []).map((host) => [host.hostId, host]));
  if (snapshot?.activeHost) hosts.set(snapshot.activeHost.hostId, snapshot.activeHost);
  const items: Array<{
    id: LibrarySourceId;
    name: string;
    status: LibrarySourceStatus;
    capabilities: typeof localCapabilities;
  }> = [
    local,
    ...Array.from(hosts.values(), (host) => ({
      id: `connect:${host.hostId}` as const,
      name: host.displayName,
      status: hostLibraryStatus(snapshot, host.hostId),
      capabilities: hostCapabilities,
    })),
  ];
  if (options?.gdriveAvailable) {
    items.push({
      id: 'gdrive',
      name: 'Google Drive',
      status: 'ready',
      capabilities: hostCapabilities,
    });
  }
  return items;
}

export function unifiedLibrarySources(
  snapshot: ConnectClientSnapshot | null,
  options?: { gdriveAvailable?: boolean },
) {
  const base = librarySources(snapshot, options);
  if (base.length < 2) return base;
  return [
    { id: 'all' as const, name: 'Tất cả nguồn', status: 'ready' as const, capabilities: localCapabilities },
    ...base,
  ];
}
