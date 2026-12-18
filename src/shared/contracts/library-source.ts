import { isGdriveTrackId } from './cloud-drive';
import { parseRemoteTrackId } from './connect-api';
import type { ConnectClientSnapshot } from '../types/connect';

export type LibrarySourceId = 'all' | 'local' | `connect:${string}` | 'gdrive';
export type LibrarySourceStatus = 'ready' | 'offline' | 'unavailable' | 'revoked' | 'connecting';
export type SourceProviderKind = 'aggregate' | 'local' | 'gdrive' | 'connect_host';
export type SourceTransportKind = 'local_disk' | 'gdrive_https' | 'lan_direct' | 'remote_https' | 'tunnel' | 'multi';
export type SourceCategoryKind = 'all' | 'local' | 'online';

export function inferConnectTransport(
  snapshot: ConnectClientSnapshot | null,
  hostId: string,
): SourceTransportKind {
  if (snapshot?.activeHost?.hostId === hostId && snapshot.activeTransport) {
    if (snapshot.activeTransport === 'lan-direct') return 'lan_direct';
    const endpoint = snapshot.activeEndpointDisplay ?? '';
    if (/trycloudflare\.com|\.ts\.net|ngrok|tunnel/i.test(endpoint)) {
      return 'tunnel';
    }
    return 'remote_https';
  }
  return 'remote_https';
}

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
  const local = {
    id: 'local' as const,
    name: 'Máy tính này',
    status: 'ready' as const,
    category: 'local' as SourceCategoryKind,
    providerKind: 'local' as SourceProviderKind,
    activeTransport: 'local_disk' as SourceTransportKind,
    capabilities: localCapabilities,
  };
  const hosts = new Map((snapshot?.rememberedHosts ?? []).map((host) => [host.hostId, host]));
  if (snapshot?.activeHost) hosts.set(snapshot.activeHost.hostId, snapshot.activeHost);
  const items: Array<{
    id: LibrarySourceId;
    name: string;
    status: LibrarySourceStatus;
    category: SourceCategoryKind;
    providerKind: SourceProviderKind;
    activeTransport: SourceTransportKind;
    capabilities: typeof localCapabilities;
  }> = [
    local,
    ...Array.from(hosts.values(), (host) => ({
      id: `connect:${host.hostId}` as const,
      name: host.displayName,
      status: hostLibraryStatus(snapshot, host.hostId),
      category: 'online' as SourceCategoryKind,
      providerKind: 'connect_host' as SourceProviderKind,
      activeTransport: inferConnectTransport(snapshot, host.hostId),
      capabilities: hostCapabilities,
    })),
  ];
  if (options?.gdriveAvailable) {
    items.push({
      id: 'gdrive',
      name: 'Google Drive',
      status: 'ready',
      category: 'online',
      providerKind: 'gdrive',
      activeTransport: 'gdrive_https',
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
    {
      id: 'all' as const,
      name: 'Tất cả nguồn',
      status: 'ready' as const,
      category: 'all' as SourceCategoryKind,
      providerKind: 'aggregate' as SourceProviderKind,
      activeTransport: 'multi' as SourceTransportKind,
      capabilities: localCapabilities,
    },
    ...base,
  ];
}
