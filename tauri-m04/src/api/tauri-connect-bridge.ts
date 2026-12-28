import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import QRCode from 'qrcode';
import type {
  AuthorizedDeviceRecord,
  ConnectClientSnapshot,
  EnrollmentInvitationSummary,
  HostRemoteAccessSnapshot,
  HostSnapshot,
  PendingEnrollmentRequest,
  RemoteProviderStatusSnapshot,
} from '../../../src/shared/types/connect';
import type { LosslessDesktopApi } from '../../../src/shared/types/ipc';

interface RustDeviceSummaryDto {
  deviceId: string;
  clientInstallationId: string | null;
  deviceName: string;
  platform: string;
  authState: 'authorized' | 'revoked';
  pairedAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
}

interface RustPendingEnrollmentDto {
  requestId: string;
  deviceName: string;
  platform: string;
  clientInstallationId: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  createdAtMs: number;
  expiresAtMs: number;
}

interface RustHostStatusDto {
  running: boolean;
  hostId: string;
  displayName: string;
  port: number;
  lanIps: string[];
  baseUrls: string[];
  fingerprintSha256: string;
  shortFingerprint: string;
  pairingMode: 'oneTimeInvite' | 'manualApproval';
  activeInviteCode: string | null;
  inviteExpiresAtMs: number | null;
  devices: RustDeviceSummaryDto[];
  pendingEnrollments: RustPendingEnrollmentDto[];
  qrPayload: Record<string, unknown> | null;
  mdnsActive: boolean;
  remoteAccessFrozen: boolean;
  certSanIps?: string[];
  certNotAfter?: string | null;
  certRenewedCount?: number;
}

interface RustConnectHostConfigSnapshot {
  running: boolean;
  status: RustHostStatusDto | null;
  identityPath: string;
  lastError: string | null;
}

let cachedAutoStart = false;
let cachedPort = 48620;
let cachedDisplayName = 'NỐT Desktop Host';

function buildFrozenProviderStatus(): RemoteProviderStatusSnapshot {
  return {
    providerId: 'tailscale-funnel',
    detectionStatus: 'not_installed',
    executableDetected: false,
    cliVersion: null,
    backendState: null,
    dnsName: null,
    magicDnsEnabled: false,
    httpsCertEnabled: false,
    funnelAllowed: false,
    availablePublicPorts: [],
    conflictingRoutes: [],
    downloadUrl: 'https://tailscale.com/download',
    message: 'Remote WAN access is frozen in M05 (LAN Direct only).',
  };
}

function buildFrozenRemoteSnapshot(): HostRemoteAccessSnapshot {
  return {
    state: 'DISABLED',
    readinessStage: 'disabled',
    userAcknowledgedExposure: false,
    preferredPublicPort: 443,
    mountPath: '/',
    endpointGeneration: 0,
    gatewayListeningPort: null,
    publicEndpointUrl: null,
    activeDescriptor: null,
    providerStatus: buildFrozenProviderStatus(),
    staleRouteWarning: null,
    securityGatePassed: false,
    securityGateIssues: ['WAN_FEATURE_FROZEN_M05'],
    lastError: null,
    externalUatVerified: false,
  };
}

function mapStatusToHostSnapshot(
  dto: RustHostStatusDto | null,
  lastError: string | null,
): HostSnapshot {
  const nowIso = new Date().toISOString();
  const running = Boolean(dto?.running);
  const hostState = running ? 'ACTIVE' : 'STOPPED';
  const authorizedDevices: AuthorizedDeviceRecord[] = (dto?.devices ?? []).map((d) => ({
    deviceId: d.deviceId,
    displayName: d.deviceName,
    platform: d.platform,
    authState: d.authState,
    enrolledAt: d.pairedAt,
    lastActivityAt: d.lastSeenAt,
    lastIp: null,
    revokedAt: d.revokedAt,
    remoteAccessEnabled: false,
    remoteGrantedAt: null,
    isConnected: d.authState === 'authorized',
    activeSessionCount: 0,
  }));

  const pendingEnrollments: PendingEnrollmentRequest[] = (dto?.pendingEnrollments ?? []).map((p) => ({
    requestId: p.requestId,
    invitationId: 'active',
    deviceName: p.deviceName,
    platform: p.platform,
    remoteAddress: 'lan',
    requestedAt: new Date(p.createdAtMs).toISOString(),
    expiresAt: new Date(p.expiresAtMs).toISOString(),
    status: p.status,
  }));

  const activeInvitation: EnrollmentInvitationSummary | null =
    dto && dto.activeInviteCode
      ? {
          invitationId: `inv-${dto.activeInviteCode}`,
          inviteCode: dto.activeInviteCode,
          shortFingerprint: dto.shortFingerprint,
          fullFingerprint: dto.fingerprintSha256,
          hostId: dto.hostId,
          hostDisplayName: dto.displayName,
          listenAddresses: dto.lanIps,
          port: dto.port,
          createdAt: nowIso,
          expiresAt: new Date(dto.inviteExpiresAtMs ?? Date.now() + 900_000).toISOString(),
          autoApproveSingleUse: dto.pairingMode === 'oneTimeInvite',
          used: false,
          lifecycleState: 'ACTIVE',
          pairingPayload: JSON.stringify(dto.qrPayload ?? {}),
          qrDataUrl: null,
        }
      : null;

  return {
    config: {
      enabled: running,
      autoStart: cachedAutoStart,
      displayName: dto?.displayName ?? cachedDisplayName,
      port: dto?.port ?? cachedPort,
      bindAddress: 'auto-private',
      resourceLimits: {
        maxActiveClients: 8,
        maxRequestsPerDevice: 32,
        maxGlobalRequests: 64,
      },
      updatedAt: nowIso,
    },
    state: hostState,
    lastError,
    identity: dto
      ? {
          hostId: dto.hostId,
          fingerprintSha256: dto.fingerprintSha256,
          shortFingerprint: dto.shortFingerprint,
          createdAt: nowIso,
          storageBackend: 'file-fallback',
        }
      : null,
    listenAddresses: dto?.lanIps ?? [],
    listeningPort: dto ? dto.port : null,
    sharedSources: [],
    sharedTrackCount: 0,
    authorizedDevices,
    activeSessions: [],
    activeInvitation,
    pendingEnrollments,
    remoteAccess: buildFrozenRemoteSnapshot(),
    metrics: {
      sampledAt: nowIso,
      hostMetrics: {
        state: hostState,
        uptimeMs: 0,
        sharedTrackCount: 0,
        authorizedDeviceCount: authorizedDevices.filter((d) => d.authState === 'authorized').length,
        connectedDeviceCount: authorizedDevices.filter((d) => d.isConnected).length,
        activePlaybackSessions: 0,
        activeHttpRequests: 0,
        totalBytesReadByStreamer: 0,
        totalBytesTransmitted: 0,
        currentThroughputBytesPerSec: 0,
        metadataCacheEntries: 0,
        artworkCacheEntries: 0,
      },
      appProcessMetrics: {
        processCpuPercent: null,
        rssBytes: 0,
        heapUsedBytes: 0,
        heapTotalBytes: 0,
        externalBytes: 0,
      },
      systemMetrics: {
        totalMemoryBytes: 0,
        freeMemoryBytes: 0,
        logicalCpuCount: 1,
        loadAverageAvailable: false,
      },
    },
    diagnostics: {
      hostState,
      lastError,
      discoveryActive: Boolean(dto?.mdnsActive),
      discoveryState: dto?.mdnsActive ? 'advertising' : 'stopped',
      networkAvailable: true,
      listenAddresses: dto?.lanIps ?? [],
      listeningPort: dto ? dto.port : null,
      remoteState: 'DISABLED',
      remoteReadinessStage: 'disabled',
      apiVersion: '2',
      recentErrors: [],
      recentStreamTraces: [],
      recentSecurityEvents: [],
      lastInvitationState: activeInvitation ? 'ACTIVE' : null,
      firewallNote: 'LAN Direct TLS 1.2+ (ECDSA P-256 SPKI pinned); WAN frozen in M05.',
    },
  };
}

function defaultClientSnapshot(): ConnectClientSnapshot {
  return {
    status: 'disconnected',
    smartState: 'DISCONNECTED',
    selectedMode: 'automatic',
    activeHost: null,
    intendedHostId: null,
    activeTransport: null,
    alternativeTransportAvailable: null,
    activeEndpointDisplay: null,
    summary: null,
    discoveredHosts: [],
    rememberedHosts: [],
    isDiscovering: false,
    lastError: null,
    lastErrorCode: null,
    reconnectAttempt: 0,
    enrollment: {
      status: 'idle',
    },
  };
}

async function mapStatusToHostSnapshotAsync(
  dto: RustHostStatusDto | null,
  lastError: string | null,
): Promise<HostSnapshot> {
  const snap = mapStatusToHostSnapshot(dto, lastError);
  if (snap.activeInvitation?.pairingPayload) {
    try {
      snap.activeInvitation.qrDataUrl = await QRCode.toDataURL(
        snap.activeInvitation.pairingPayload,
        { errorCorrectionLevel: 'M', margin: 2, width: 280 },
      );
    } catch {
      snap.activeInvitation.qrDataUrl = null;
    }
  }
  return snap;
}

async function fetchHostSnapshot(): Promise<HostSnapshot> {
  const snap = await invoke<RustConnectHostConfigSnapshot>('connect_host_get_status');
  return mapStatusToHostSnapshotAsync(snap.status, snap.lastError);
}

export function buildTauriConnectApi(): Partial<LosslessDesktopApi> {
  return {
    connectGetHostSnapshot: () => fetchHostSnapshot(),
    connectStartHost: async () => {
      const status = await invoke<RustHostStatusDto>('connect_host_start', {
        port: cachedPort,
        displayName: cachedDisplayName,
        enableMdns: true,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectStopHost: async () => {
      const snap = await invoke<RustConnectHostConfigSnapshot>('connect_host_stop');
      return mapStatusToHostSnapshotAsync(snap.status, snap.lastError);
    },
    connectUpdateHostConfig: async (patch) => {
      if (typeof patch.autoStart === 'boolean') cachedAutoStart = patch.autoStart;
      if (typeof patch.port === 'number') cachedPort = patch.port;
      if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
        cachedDisplayName = patch.displayName.trim();
      }
      return fetchHostSnapshot();
    },
    connectAddSharedSource: () => fetchHostSnapshot(),
    connectRemoveSharedSource: () => fetchHostSnapshot(),
    connectCreateInvitation: async (options) => {
      const mode =
        options?.autoApproveSingleUse === false ? 'manualApproval' : 'oneTimeInvite';
      await invoke<RustHostStatusDto>('connect_host_set_pairing_mode', { mode });
      const status = await invoke<RustHostStatusDto>('connect_host_regenerate_invite', {
        ttlMs: 15 * 60 * 1000,
      });
      const mapped = await mapStatusToHostSnapshotAsync(status, null);
      if (!mapped.activeInvitation) {
        throw new Error('Failed to create invitation');
      }
      return mapped.activeInvitation;
    },
    connectRevokeInvitation: async () => {
      const status = await invoke<RustHostStatusDto>('connect_host_revoke_invitation');
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectApproveEnrollment: async (requestId) => {
      const status = await invoke<RustHostStatusDto>('connect_host_approve_enrollment', {
        requestId,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectRejectEnrollment: async (requestId) => {
      const status = await invoke<RustHostStatusDto>('connect_host_reject_enrollment', {
        requestId,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectRevokeDevice: async (deviceId) => {
      const status = await invoke<RustHostStatusDto>('connect_host_revoke_device', {
        deviceId,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectDisconnectDevice: async (deviceId) => {
      const status = await invoke<RustHostStatusDto>('connect_host_disconnect_device', {
        deviceId,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    connectRemoveDevice: async (deviceId) => {
      const status = await invoke<RustHostStatusDto>('connect_host_revoke_device', {
        deviceId,
      });
      return mapStatusToHostSnapshotAsync(status, null);
    },
    onConnectHostStateChanged: (callback) => {
      let unlisten: (() => void) | null = null;
      let disposed = false;
      void listen<RustHostStatusDto>('connect:host-status-changed', (event) => {
        if (disposed) return;
        void mapStatusToHostSnapshotAsync(event.payload, null).then((snap) => {
          if (!disposed) callback(snap);
        });
      }).then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      });
      return () => {
        disposed = true;
        unlisten?.();
      };
    },
    connectCheckRemoteProvider: async () => fetchHostSnapshot(),
    connectEnableRemoteAccess: async () => fetchHostSnapshot(),
    connectDisableRemoteAccess: async () => fetchHostSnapshot(),
    connectGetClientSnapshot: async () => defaultClientSnapshot(),
  };
}
