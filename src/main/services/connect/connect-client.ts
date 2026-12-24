import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import type net from 'node:net';
import tls from 'node:tls';
import { ConnectCatalogCache, type CachedHostCatalog } from './catalog-cache';
import {
  CONNECT_API_PREFIX,
  CONNECT_API_VERSION,
  CONNECT_MIN_SUPPORTED_API_VERSION,
  clampConnectPageLimit,
  clampConnectPageOffset,
} from '../../../shared/contracts/connect-api';
import {
  normalizeFullFingerprint,
  parseAndValidatePairingPayload,
} from '../../../shared/contracts/connect-pairing';
import {
  CONNECT_REMOTE_TOKEN_PREFIX,
  validateRemoteEndpointDescriptorShape,
  validateRemoteHttpsOrigin,
} from '../../../shared/contracts/connect-remote';
import {
  parseRemoteArtworkMediaUrl,
  parseRemoteTrackMediaUrl,
} from '../../../shared/contracts/media-protocol';
import type {
  CandidateTransportAvailability,
  ClientConnectionStatus,
  ClientDiagnosticsSnapshot,
  ClientEnrollmentSessionState,
  ClientStreamTraceEntry,
  ConnectClientSnapshot,
  ConnectErrorCode,
  ConnectPlaybackContext,
  ConnectionSelectionMode,
  ConnectTransportMode,
  DiscoveredHostRecord,
  HandoverEventSummary,
  HostCapabilitiesDto,
  HostProbeResult,
  RememberedHostRecord,
  RemoteAlbumDto,
  RemoteArtistDto,
  RemoteEndpointDescriptorV1,
  RemoteHostIdentityProofV1,
  RemoteLibraryPage,
  RemoteLibrarySummaryDto,
  RemoteProvisioningBundleDto,
  RemoteTrackDto,
  SecurityAuditCategory,
  SecurityAuditEvent,
  SmartConnectionState,
} from '../../../shared/types/connect';
import type { ResolvedTrackLyrics } from '../../../shared/types/track';
import {
  buildMediaCorsHeaders,
  isAllowedMediaCorsOrigin,
  parseByteRangeHeader,
} from '../audio-stream-handler';
import {
  hasCachedFlacStreamPlan,
  invalidateFlacPlansByPrefix,
  resolveFlacStreamPlanFromSource,
  SharedMediaWork,
  type FlacStreamPlan,
} from '../flac-stream-sanitizer';
import type { ConnectRepository, StoredRememberedHost } from './connect-repository';
import { ConnectWorkBarrier } from './connect-work-barrier';
import { LanDiscoveryService } from './lan-discovery-service';
import { isEligibleLanSocketAddress } from './network-interfaces';
import { NetworkChangeMonitor } from './network-monitor';
import { RemoteAlacStreamManager, type RemoteByteFetchResult } from './remote-alac-decoder';
import { RemotePlaybackBuffer, validateCacheableAudioRange } from './remote-playback-buffer';
import {
  verifyRemoteEndpointDescriptor,
  verifyRemoteHostIdentityProof,
} from './remote-trust';
import type { ConnectSecretStorage } from './secret-storage';
import {
  classifyConnectFailure,
  SmartConnectionManager,
  type PreparedTransportSession,
  type SmartConnectionPolicyConfig,
  type TransportPrepareResult,
} from './smart-connection-manager';
import { formatSha256Fingerprint } from './x509-cert';

const CLIENT_REQUEST_TIMEOUT_MS = 10_000;
const LAN_PROBE_TIMEOUT_MS = 2_500;
const REMOTE_HTTPS_REQUEST_TIMEOUT_MS = 15_000;

export interface PublicHttpsTlsOptions {
  /**
   * Optional isolated Root CA bundle used ONLY in controlled local HTTPS test profiles.
   * `rejectUnauthorized: true` and `tls.checkServerIdentity` remain strictly enforced in all modes.
   */
  ca?: string | Buffer | Array<string | Buffer>;
  lookup?: net.LookupFunction;
  connectOverridePort?: number;
}
const ENROLL_POLL_INTERVAL_MS = 1_000;
const ENROLL_MAX_WAIT_MS = 120_000;
const MAX_RECOVERY_ATTEMPTS = 3;
const MAX_CLIENT_STREAM_TRACES = 64;
const MAX_CONCURRENT_ARTWORK_REQUESTS = 4;
const MAX_ARTWORK_ENTRY_BYTES = 1536 * 1024;
const WARMUP_METADATA_BYTES = 16 * 1024;
const WARMUP_AUDIO_BYTES = 512 * 1024;
const WARMUP_RANGE_BYTES = 256 * 1024;

interface PreparedTrack {
  hostId: string;
  trackId: string;
  revision: string;
  expiresAt: number;
  metadata: boolean;
  claimed?: boolean;
  codec: 'alac' | 'flac' | null;
  etag?: string;
}

type ArtworkResult =
  | { blob: Blob; headers: Headers; delivered: boolean }
  | { response: Response; claimed: boolean; bindConsumer: (signal: AbortSignal) => void };

interface ArtworkWork {
  work: SharedMediaWork<ArtworkResult>;
  consumers: number;
  dispose?: () => void;
}

const MAX_TRACK_META_CACHE = 1000;
const MAX_CLIENT_LYRICS_CACHE = 32;
const AGENT_MAX_SOCKETS = 6;
const AGENT_MAX_FREE_SOCKETS = 2;
const AGENT_KEEP_ALIVE_MSECS = 15_000;
const STREAM_TRANSIENT_RETRY_DELAYS_MS = [80, 180] as const;

interface CachedClientLyricsEntry {
  sourceRevision: string | null;
  lyrics: ResolvedTrackLyrics;
}

interface UpstreamOpenResult {
  upstream: http.IncomingMessage;
  status: number;
  errorBodyText: string | null;
  errorApiCode: string | null;
}

function isAudioOrMediaContentType(contentType: string | undefined): boolean {
  if (!contentType) return false;
  const lower = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (lower.startsWith('audio/')) return true;
  if (lower === 'application/ogg' || lower === 'application/octet-stream') return true;
  return false;
}

function parseTotalSizeFromContentRange(headerVal: string | undefined): number | null {
  if (!headerVal) return null;
  const slashIdx = headerVal.lastIndexOf('/');
  if (slashIdx < 0) return null;
  const totalPart = headerVal.slice(slashIdx + 1).trim();
  if (!totalPart || totalPart === '*') return null;
  const parsed = Number(totalPart);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export class ConnectClientRequestError extends Error {
  readonly code: ConnectErrorCode;
  readonly httpStatus?: number;

  constructor(code: ConnectErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = 'ConnectClientRequestError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function getPeerCertSpkiSha256(socket: tls.TLSSocket): {
  fingerprintSha256: string;
  shortFingerprint: string;
} | null {
  const peer = socket.getPeerCertificate(true);
  if (!peer || !peer.raw) {
    return null;
  }
  const cert = new crypto.X509Certificate(peer.raw);
  const spkiDer = cert.publicKey.export({ type: 'spki', format: 'der' });
  const digestHex = crypto.createHash('sha256').update(spkiDer).digest('hex');
  return formatSha256Fingerprint(digestHex);
}

function mapNetworkErrorCode(err: unknown): ConnectErrorCode {
  const code = (err as { code?: string } | null)?.code ?? '';
  if (err instanceof ConnectClientRequestError) {
    return err.code;
  }
  if (
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'CERT_HAS_EXPIRED' ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID'
  ) {
    return 'CONNECTION_FAILED';
  }
  if (
    code === 'ECONNREFUSED' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN'
  ) {
    return 'HOST_UNAVAILABLE';
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'EPIPE') {
    return 'NETWORK_INTERRUPTED';
  }
  return 'CONNECTION_FAILED';
}

function isRetryableErrorCode(code: ConnectErrorCode): boolean {
  return code === 'NETWORK_INTERRUPTED' || code === 'HOST_UNAVAILABLE' || code === 'CONNECTION_FAILED';
}

function isValidLanOrLoopbackTarget(address: string, port: number): boolean {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return false;
  }
  const trimmed = address.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || /\s/.test(trimmed)) {
    return false;
  }
  if (trimmed === 'localhost') {
    return true;
  }
  return isEligibleLanSocketAddress(trimmed);
}

function toPublicRememberedHost(row: StoredRememberedHost): RememberedHostRecord {
  const { credentialRef: _ref, remoteCredentialRef: _remRef, ...rest } = row;
  return rest;
}

export class ConnectClientService {
  private readonly connectRepo: ConnectRepository;
  private readonly secrets: ConnectSecretStorage;
  private readonly discovery: LanDiscoveryService;
  private readonly publicHttpsOptions?: PublicHttpsTlsOptions;

  private status: ClientConnectionStatus = 'disconnected';
  private activeHost: StoredRememberedHost | null = null;
  private activeTransport: ConnectTransportMode | null = null;
  private activeRemoteDescriptor: RemoteEndpointDescriptorV1 | null = null;
  private activeToken: string | null = null;
  private activeSummary: RemoteLibrarySummaryDto | null = null;
  private discoveredHosts: DiscoveredHostRecord[] = [];
  private isDiscovering = false;
  private lastError: string | null = null;
  private lastErrorCode: ConnectErrorCode | null = null;
  private reconnectAttempt = 0;
  private enrollmentState: ClientEnrollmentSessionState = { status: 'idle' };
  private activeEnrollmentAbort: AbortController | null = null;
  private readonly remoteBuffer = new RemotePlaybackBuffer();
  private managedReadAbort = new AbortController();
  private playbackContext: (ConnectPlaybackContext & { owner: string }) | null = null;
  private readonly demandCacheEnabled: boolean;
  private readonly backgroundWork = new ConnectWorkBarrier();
  private shuttingDown = false;
  private stateListeners = new Set<(snapshot: ConnectClientSnapshot) => void>();

  private readonly remoteAlac = new RemoteAlacStreamManager();
  private readonly remoteTrackMetaCache = new Map<string, RemoteTrackDto>();
  private readonly inflightTrackMeta = new Map<string, {
    generation: number;
    signal?: AbortSignal;
    work: Promise<RemoteTrackDto | null>;
  }>();
  private readonly remoteLyricsCache = new Map<string, CachedClientLyricsEntry>();
  private readonly inflightLyrics = new Map<string, Promise<ResolvedTrackLyrics>>();
  private readonly scopedAgents = new Map<string, https.Agent>();
  private readonly activeStreamAborts = new Set<AbortController>();
  private readonly pendingBodyRecoveries = new Set<AbortController>();
  private readonly recentTraces: ClientStreamTraceEntry[] = [];
  private readonly securityEvents: SecurityAuditEvent[] = [];
  private lastTrackFailure: ClientStreamTraceEntry | null = null;
  private artworkInflight = 0;
  private readonly artworkWaiters = new Set<() => void>();
  private readonly inflightArtwork = new Map<string, ArtworkWork>();
  private readonly inflightAlacValidation = new Map<string, SharedMediaWork<UpstreamOpenResult>>();
  private readonly artworkStats = {
    artworkRequestsTotal: 0,
    artworkInflightDedupHits: 0,
    artworkCacheHits: 0,
    artworkBytesSaved: 0,
  };
  private foregroundStartups = 0;
  private mediaSessionAbort = new AbortController();
  private warmupAbort: AbortController | null = null;
  private attemptedWarmup: string | null = null;
  private preparedTrack: PreparedTrack | null = null;
  private readonly warmupStats = {
    warmupRequests: 0,
    warmupBytesDownloaded: 0,
    warmupBytesConsumed: 0,
    warmupMetadataHits: 0,
    // Speculative insertions refuse full caches and must reserve work bytes before I/O.
    warmupForegroundEvictions: 0,
    warmupMemoryCapViolations: 0,
  };
  private correlationSeq = 0;
  private rotatingCredential = false;
  readonly smartManager: SmartConnectionManager;
  readonly networkMonitor: NetworkChangeMonitor;
  private readonly catalogCache: ConnectCatalogCache | null;

  constructor(options: {
    connectRepo: ConnectRepository;
    secrets: ConnectSecretStorage;
    discovery?: LanDiscoveryService;
    publicHttpsOptions?: PublicHttpsTlsOptions;
    networkMonitor?: NetworkChangeMonitor;
    smartPolicy?: Partial<SmartConnectionPolicyConfig>;
    nowMs?: () => number;
    demandCacheEnabled?: boolean;
    catalogCacheDir?: string;
  }) {
    this.connectRepo = options.connectRepo;
    this.secrets = options.secrets;
    this.discovery = options.discovery ?? new LanDiscoveryService();
    this.publicHttpsOptions = options.publicHttpsOptions;
    this.demandCacheEnabled = options.demandCacheEnabled !== false;
    this.catalogCache = options.catalogCacheDir ? new ConnectCatalogCache(options.catalogCacheDir) : null;
    this.networkMonitor =
      options.networkMonitor ??
      new NetworkChangeMonitor({
        nowMs: options.nowMs,
      });
    this.smartManager = new SmartConnectionManager({
      driver: {
        findRememberedHost: (hostId) => this.connectRepo.findRememberedHost(hostId),
        setRememberedHostMode: (hostId, mode) =>
          this.connectRepo.setRememberedHostConnectionMode(hostId, mode),
        hasLanCredential: (host) => Boolean(this.secrets.getSecret(host.credentialRef)),
        hasRemoteCredential: (host) =>
          Boolean(host.remoteCredentialRef && this.secrets.getSecret(host.remoteCredentialRef)),
        inspectRemoteDescriptorEligibility: (host) =>
          this.inspectRemoteDescriptorEligibilityInternal(host),
        discoverLanCandidates: async (_hostId, signal) => {
          if (signal.aborted) return [];
          const found = await this.discovery.scanLanHosts(800);
          this.discoveredHosts = found;
          return found;
        },
        prepareLanTransport: (host, signal, overrideEp) =>
          this.backgroundWork.run(() => this.prepareLanTransportInternal(host, signal, overrideEp)),
        prepareRemoteTransport: (host, signal) =>
          this.backgroundWork.run(() => this.prepareRemoteTransportInternal(host, signal)),
        probeActiveTransportHealth: (session, signal) =>
          this.probeSessionHealthInternal(session, signal),
        commitPreparedSession: (session, meta) =>
          this.commitPreparedSessionInternal(session, meta),
        clearActiveSession: (reason) => this.clearActiveSessionInternal(reason),
        onStateUpdated: () => {
          if (this.smartManager.getSmartState() !== 'CONNECTED_REMOTE') this.cancelWarmup();
          this.emitSnapshot();
        },
      },
      networkMonitor: this.networkMonitor,
      policy: options.smartPolicy,
      nowMs: options.nowMs,
    });
  }

  private nextCorrelationId(): string {
    this.correlationSeq += 1;
    return `cl-${Date.now().toString(36)}-${this.correlationSeq.toString(36)}`;
  }

  private recordStreamTrace(entry: ClientStreamTraceEntry): void {
    const enriched: ClientStreamTraceEntry = {
      ...entry,
      transport: entry.transport ?? this.activeTransport ?? 'lan-direct',
    };
    this.recentTraces.unshift(enriched);
    if (this.recentTraces.length > MAX_CLIENT_STREAM_TRACES) {
      this.recentTraces.length = MAX_CLIENT_STREAM_TRACES;
    }
    if (
      enriched.errorCode !== null &&
      enriched.errorCode !== 'CANCELLED' &&
      enriched.errorCode !== 'ABORTED' &&
      enriched.kind !== 'artwork' && !enriched.speculative
    ) {
      this.lastTrackFailure = enriched;
      if (entry.trackId === this.playbackContext?.trackId) this.cancelWarmup();
    }
  }

  private cacheRemoteTrackDto(hostId: string, dto: RemoteTrackDto): void {
    const key = `${hostId.toLowerCase()}::${dto.trackId.toLowerCase()}`;
    const previous = this.remoteTrackMetaCache.get(key);
    if (previous?.sourceRevision && previous.sourceRevision !== dto.sourceRevision) {
      this.remoteAlac.invalidateTrack(hostId, dto.trackId);
    }
    if (previous && (previous.sourceRevision !== dto.sourceRevision ||
        (previous.artworkHash != null && previous.artworkHash !== dto.artworkHash))) {
      const matches = (artworkKey: string) => {
        const [cachedHost, , , cachedTrack] = artworkKey.split('::');
        return cachedHost === hostId.toLowerCase() && cachedTrack === dto.trackId.toLowerCase();
      };
      for (const [artworkKey, work] of this.inflightArtwork) {
        if (!matches(artworkKey)) continue;
        this.inflightArtwork.delete(artworkKey);
        work.work.controller.abort();
      }
    }
    if (previous) {
      if (!dto.flacPlanHint && previous.flacPlanHint && dto.sourceRevision === previous.sourceRevision) {
        dto = { ...dto, flacPlanHint: previous.flacPlanHint };
      }
      this.remoteTrackMetaCache.delete(key);
    }
    this.remoteTrackMetaCache.set(key, dto);
    while (this.remoteTrackMetaCache.size > MAX_TRACK_META_CACHE) {
      const oldest = this.remoteTrackMetaCache.keys().next().value;
      if (oldest === undefined) break;
      this.remoteTrackMetaCache.delete(oldest);
    }
  }

  private abortActiveUpstreamStreams(): number {
    const count = this.activeStreamAborts.size;
    if (count === 0) {
      return 0;
    }
    for (const ctrl of Array.from(this.activeStreamAborts)) {
      this.activeStreamAborts.delete(ctrl);
      try {
        ctrl.abort();
      } catch {
        // Ignore abort errors
      }
    }
    return count;
  }

  private getScopedLanAgent(
    hostId: string,
    address: string,
    port: number,
    normalizedPinnedFp: string,
  ): https.Agent {
    const key = `lan::${hostId.toLowerCase()}::${address.trim().toLowerCase()}:${port}::${normalizedPinnedFp}`;
    let agent = this.scopedAgents.get(key);
    if (!agent) {
      agent = new https.Agent({
        keepAlive: true,
        keepAliveMsecs: AGENT_KEEP_ALIVE_MSECS,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
        // Fresh LAN sockets need a peer certificate for the pinned SPKI check.
        // TLS session resumption can omit it, while keep-alive socket reuse still works.
        maxCachedSessions: 0,
      });
      this.scopedAgents.set(key, agent);
    }
    return agent;
  }

  private getScopedRemoteAgent(descriptor: RemoteEndpointDescriptorV1, canonicalOrigin: string): https.Agent {
    const key = `remote::${descriptor.hostId.toLowerCase()}::${canonicalOrigin.toLowerCase()}::gen${descriptor.endpointGeneration}`;
    let agent = this.scopedAgents.get(key);
    if (!agent) {
      agent = new https.Agent({
        keepAlive: true,
        keepAliveMsecs: AGENT_KEEP_ALIVE_MSECS,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
        ...(this.publicHttpsOptions?.ca ? { ca: this.publicHttpsOptions.ca } : {}),
      });
      this.scopedAgents.set(key, agent);
    }
    return agent;
  }

  destroyScopedAgents(filter?: { hostId?: string; transport?: ConnectTransportMode }): void {
    const hostToken = filter?.hostId ? `::${filter.hostId.toLowerCase()}::` : null;
    const transportPrefix = filter?.transport
      ? filter.transport === 'remote-https'
        ? 'remote::'
        : 'lan::'
      : null;

    for (const [key, agent] of [...this.scopedAgents.entries()]) {
      if (hostToken && !key.includes(hostToken)) {
        continue;
      }
      if (transportPrefix && !key.startsWith(transportPrefix)) {
        continue;
      }
      this.scopedAgents.delete(key);
      try {
        agent.destroy();
      } catch {
        // Ignore agent teardown errors
      }
    }
  }

  getPooledSocketCounts(): { agentCount: number; activeSockets: number; freeSockets: number } {
    let activeSockets = 0;
    let freeSockets = 0;
    for (const agent of this.scopedAgents.values()) {
      for (const list of Object.values(agent.sockets)) {
        activeSockets += list?.length ?? 0;
      }
      for (const list of Object.values(agent.freeSockets)) {
        freeSockets += list?.length ?? 0;
      }
    }
    return {
      agentCount: this.scopedAgents.size,
      activeSockets,
      freeSockets,
    };
  }

  private resetStreamingSessionCaches(options?: {
    preserveValidHostCache?: boolean;
    gracefulDrainMs?: number;
  }): number {
    this.clearManagedBuffer();
    this.attemptedWarmup = null;
    this.clearPreparedMedia();
    if (!options?.preserveValidHostCache) this.playbackContext = null;
    let cancelled = 0;
    if (options?.gracefulDrainMs && options.gracefulDrainMs > 0) {
      const draining = Array.from(this.activeStreamAborts);
      cancelled = draining.length;
      this.activeStreamAborts.clear();
      if (draining.length > 0) {
        const timer = setTimeout(() => {
          for (const ctrl of draining) {
            try {
              ctrl.abort();
            } catch {
              // ignore
            }
          }
        }, options.gracefulDrainMs);
        timer.unref?.();
      }
    } else {
      cancelled = this.abortActiveUpstreamStreams();
    }
    if (!options?.preserveValidHostCache) {
      this.remoteAlac.clear();
      this.remoteTrackMetaCache.clear();
      this.inflightTrackMeta.clear();
      this.remoteLyricsCache.clear();
      this.inflightLyrics.clear();
      invalidateFlacPlansByPrefix('remote::');
    }
    this.lastTrackFailure = null;
    return cancelled;
  }

  private recordSecurityEvent(
    category: SecurityAuditCategory,
    outcome: 'success' | 'blocked' | 'error',
    detail: string,
    statusCode: number | null = null,
  ): void {
    this.securityEvents.unshift({
      timestamp: new Date().toISOString(),
      category,
      correlationId: null,
      deviceId: this.activeHost?.deviceId ?? null,
      statusCode,
      outcome,
      detail: detail.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 240),
    });
    if (this.securityEvents.length > 64) {
      this.securityEvents.length = 64;
    }
  }

  private getActiveEndpointDisplay(): string | null {
    if (!this.activeHost || this.status !== 'connected') {
      return null;
    }
    if (this.activeTransport === 'remote-https' && this.activeRemoteDescriptor) {
      return `${this.activeRemoteDescriptor.publicOrigin}${this.activeRemoteDescriptor.mountPath}`;
    }
    return `${this.activeHost.lastAddress}:${this.activeHost.port}`;
  }

  getClientDiagnosticsSnapshot(): ClientDiagnosticsSnapshot {
    return {
      sampledAt: new Date().toISOString(),
      activeHostId: this.activeHost?.hostId ?? null,
      activeHostName: this.activeHost?.displayName ?? null,
      activeHostAddress: this.activeHost?.lastAddress ?? null,
      activeHostPort: this.activeHost?.port ?? null,
      activeTransport: this.activeTransport,
      activeEndpointDisplay: this.getActiveEndpointDisplay(),
      status: this.status,
      lastError: this.lastError,
      lastErrorCode: this.lastErrorCode,
      lastTrackFailure: this.lastTrackFailure ? { ...this.lastTrackFailure } : null,
      recentTraces: this.recentTraces.map((item) => ({ ...item })),
      recentSecurityEvents: this.securityEvents.map((ev) => ({ ...ev })),
      smartConnection: this.smartManager.getDiagnosticsSnapshot(),
      remoteBuffer: this.remoteBuffer.snapshot(),
      ...this.artworkStats,
      ...this.warmupStats,
    };
  }

  subscribe(listener: (snapshot: ConnectClientSnapshot) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  applyResourceBudgets(rawBudgetBytes: number, workBudgetBytes: number): void {
    this.remoteBuffer.setByteBudgets(rawBudgetBytes, workBudgetBytes);
  }

  reclaimBufferOnPressure(targetBytes: number): number {
    return this.remoteBuffer.reclaimToBudget(targetBytes);
  }

  getRemoteBufferSnapshot() {
    return this.remoteBuffer.snapshot();
  }

  getSnapshot(): ConnectClientSnapshot {
    const remembered = this.connectRepo.listRememberedHosts().map(toPublicRememberedHost);
    return {
      status: this.status,
      smartState: this.smartManager.getSmartState(),
      selectedMode: this.smartManager.getSelectedMode(),
      activeHost: this.activeHost ? toPublicRememberedHost(this.activeHost) : null,
      intendedHostId: this.smartManager.getIntendedHostId(),
      activeTransport: this.activeTransport,
      alternativeTransportAvailable: this.smartManager.getAlternativeTransportAvailable(),
      activeEndpointDisplay: this.getActiveEndpointDisplay(),
      summary: this.activeSummary,
      discoveredHosts: [...this.discoveredHosts],
      rememberedHosts: remembered,
      isDiscovering: this.isDiscovering,
      lastError: this.lastError,
      lastErrorCode: this.lastErrorCode,
      failureCategory: this.smartManager.getFailureCategory(),
      reconnectAttempt: this.reconnectAttempt,
      connectionGeneration: this.smartManager.getConnectionGeneration(),
      handoverSignal: this.smartManager.getLastHandoverSignal(),
      enrollment: { ...this.enrollmentState },
    };
  }

  async discoverHosts(timeoutMs = 1500): Promise<DiscoveredHostRecord[]> {
    this.isDiscovering = true;
    this.emitSnapshot();
    try {
      const found = await this.discovery.scanLanHosts(timeoutMs);
      this.discoveredHosts = found;
      return found;
    } finally {
      this.isDiscovering = false;
      this.emitSnapshot();
    }
  }

  /**
   * Probes a Host address:port over TLS to inspect its SPKI certificate fingerprint and `/api/v1/capabilities`.
   * Checks whether any remembered Host ID experienced an unexpected identity key change.
   */
  async probeHost(address: string, port: number): Promise<HostProbeResult> {
    const cleanAddr = address.trim();
    if (!isValidLanOrLoopbackTarget(cleanAddr, port)) {
      return {
        reachable: false,
        address: cleanAddr,
        port,
        capabilities: null,
        observedFingerprintSha256: null,
        observedShortFingerprint: null,
        pinnedFingerprintMismatch: false,
        expectedFingerprintSha256: null,
        errorCode: 'CONNECTION_FAILED',
        errorMessage: 'Địa chỉ Host phải là IP mạng LAN nội bộ (hoặc localhost) với cổng hợp lệ (1024-65535).',
      };
    }

    try {
      const inspected = await this.inspectTlsPeerFingerprint(cleanAddr, port);
      const capResp = await this.pinnedJsonRequest<HostCapabilitiesDto>({
        address: cleanAddr,
        port,
        pinnedFingerprint: inspected.fingerprintSha256,
        method: 'GET',
        apiPath: '/capabilities',
      });

      const apiMajor = Number.parseInt(String(capResp.apiVersion), 10);
      const minMajor = Number.parseInt(capResp.minSupportedApiVersion, 10);
      const clientMajor = Number.parseInt(CONNECT_API_VERSION, 10);
      const clientMin = Number.parseInt(CONNECT_MIN_SUPPORTED_API_VERSION, 10);
      if (
        !Number.isFinite(apiMajor) ||
        apiMajor < clientMin ||
        (Number.isFinite(minMajor) && minMajor > clientMajor)
      ) {
        return {
          reachable: true,
          address: cleanAddr,
          port,
          capabilities: capResp,
          observedFingerprintSha256: inspected.fingerprintSha256,
          observedShortFingerprint: inspected.shortFingerprint,
          pinnedFingerprintMismatch: false,
          expectedFingerprintSha256: null,
          errorCode: 'UNSUPPORTED_API_VERSION',
          errorMessage: `Phiên bản API của Host (v${capResp.apiVersion}) không tương thích với Client (v${CONNECT_API_VERSION}).`,
        };
      }

      const remembered = this.connectRepo.findRememberedHost(capResp.hostId);
      const mismatch = Boolean(
        remembered && remembered.pinnedFingerprint !== inspected.fingerprintSha256,
      );

      return {
        reachable: true,
        address: cleanAddr,
        port,
        capabilities: capResp,
        observedFingerprintSha256: inspected.fingerprintSha256,
        observedShortFingerprint: inspected.shortFingerprint,
        pinnedFingerprintMismatch: mismatch,
        expectedFingerprintSha256: remembered?.pinnedFingerprint ?? null,
        ...(mismatch
          ? {
              errorCode: 'HOST_IDENTITY_MISMATCH',
              errorMessage:
                'Chứng chỉ định danh của Host đã thay đổi so với lần ghép nối trước. Vui lòng xác minh lại vân tay trước khi kết nối.',
            }
          : {}),
      };
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      return {
        reachable: false,
        address: cleanAddr,
        port,
        capabilities: null,
        observedFingerprintSha256: null,
        observedShortFingerprint: null,
        pinnedFingerprintMismatch: false,
        expectedFingerprintSha256: null,
        errorCode: code,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Parses and validates a versioned offline pairing payload (`doremi-pair` v1), verifies
   * the candidate LAN endpoint TLS certificate & Host ID, and completes enrollment.
   */
  async enrollFromPairingPayload(input: {
    rawPayload: string;
    deviceName: string;
    pollIntervalMs?: number;
    maxWaitMs?: number;
  }): Promise<ConnectClientSnapshot> {
    const parsed = parseAndValidatePairingPayload(input.rawPayload);
    if (!parsed.ok) {
      const code: ConnectErrorCode =
        parsed.code === 'INVITATION_EXPIRED' ? 'ENROLLMENT_EXPIRED' : 'CONNECTION_FAILED';
      this.enrollmentState = {
        status: 'error',
        errorCode: code,
        message: parsed.message,
      };
      this.recordSecurityEvent('auth_failed', 'blocked', parsed.message);
      this.emitSnapshot();
      return this.getSnapshot();
    }

    const payload = parsed.payload;
    let selectedAddress: string | null = null;
    let observedFormattedFp: string | null = null;
    let lastProbeErr: ConnectErrorCode = 'HOST_UNAVAILABLE';
    let lastProbeMsg = 'Không thể kết nối tới địa chỉ Host trong mã ghép nối.';

    for (const endpoint of payload.endpoints) {
      const candidateAddr = endpoint.address;
      const candidatePort = endpoint.port;
      if (!isValidLanOrLoopbackTarget(candidateAddr, candidatePort)) {
        continue;
      }
      try {
        const inspected = await this.inspectTlsPeerFingerprint(candidateAddr, candidatePort);
        if (normalizeFullFingerprint(inspected.fingerprintSha256) !== payload.identityFingerprint) {
          this.recordSecurityEvent(
            'identity_mismatch',
            'blocked',
            `Từ chối ghép nối QR do chứng chỉ TLS của Host tại ${candidateAddr}:${candidatePort} không khớp vân tay trong mã ghép nối.`,
          );
          this.enrollmentState = {
            status: 'error',
            errorCode: 'HOST_IDENTITY_MISMATCH',
            message:
              'Vân tay chứng chỉ TLS của Host không khớp với mã QR/Pairing Payload. Đã chặn kết nối để phòng chống giả mạo.',
          };
          this.emitSnapshot();
          return this.getSnapshot();
        }

        const caps = await this.pinnedJsonRequest<HostCapabilitiesDto>({
          address: candidateAddr,
          port: candidatePort,
          pinnedFingerprint: inspected.fingerprintSha256,
          method: 'GET',
          apiPath: '/capabilities',
        });

        if (caps.hostId.toLowerCase() !== payload.hostId) {
          this.recordSecurityEvent(
            'identity_mismatch',
            'blocked',
            `Từ chối ghép nối QR do Host ID không khớp (${caps.hostId}).`,
          );
          this.enrollmentState = {
            status: 'error',
            errorCode: 'HOST_IDENTITY_MISMATCH',
            message: 'Host ID không khớp với mã ghép nối. Đã hủy yêu cầu.',
          };
          this.emitSnapshot();
          return this.getSnapshot();
        }

        selectedAddress = candidateAddr;
        observedFormattedFp = inspected.fingerprintSha256;
        return this.enrollWithHost({
          address: selectedAddress,
          port: candidatePort,
          expectedFingerprintSha256: observedFormattedFp,
          inviteCode: payload.invitation,
          deviceName: input.deviceName,
          pollIntervalMs: input.pollIntervalMs,
          maxWaitMs: input.maxWaitMs,
        });
      } catch (err) {
        lastProbeErr = mapNetworkErrorCode(err);
        lastProbeMsg = err instanceof Error ? err.message : String(err);
      }
    }

    this.enrollmentState = {
      status: 'error',
      errorCode: lastProbeErr,
      message: lastProbeMsg,
    };
    this.emitSnapshot();
    return this.getSnapshot();
  }

  /**
   * Executes secure device enrollment against a verified Host fingerprint,
   * waits for Host approval (or instant approval if Host enabled single-use auto-approve),
   * persists encrypted credentials in `safeStorage`, and connects automatically on success.
   */
  async enrollWithHost(input: {
    address: string;
    port: number;
    expectedFingerprintSha256: string;
    inviteCode: string;
    deviceName: string;
    pollIntervalMs?: number;
    maxWaitMs?: number;
  }): Promise<ConnectClientSnapshot> {
    const cleanAddr = input.address.trim();
    if (!isValidLanOrLoopbackTarget(cleanAddr, input.port)) {
      this.enrollmentState = {
        status: 'error',
        errorCode: 'CONNECTION_FAILED',
        message: 'Địa chỉ Host không nằm trong mạng LAN hợp lệ.',
      };
      this.emitSnapshot();
      return this.getSnapshot();
    }

    this.activeEnrollmentAbort?.abort();
    const abort = new AbortController();
    this.activeEnrollmentAbort = abort;

    this.enrollmentState = {
      status: 'submitting',
      message: 'Đang xác minh danh tính Host và gửi yêu cầu ghép nối...',
    };
    this.emitSnapshot();

    try {
      const caps = await this.pinnedJsonRequest<HostCapabilitiesDto>({
        address: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        method: 'GET',
        apiPath: '/capabilities',
        signal: abort.signal,
      });

      const clientNonce = crypto.randomBytes(16).toString('hex');
      const enrollResp = await this.pinnedJsonRequest<{
        status: 'pending' | 'approved';
        requestId: string;
        pollToken: string;
        deviceId?: string;
        deviceToken?: string;
      }>({
        address: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        method: 'POST',
        apiPath: '/enrollment/requests',
        body: {
          inviteCode: input.inviteCode,
          deviceName: input.deviceName,
          platform: process.platform,
          clientNonce,
        },
        signal: abort.signal,
      });

      let deviceId = enrollResp.deviceId;
      let deviceToken = enrollResp.deviceToken;

      if (enrollResp.status === 'pending') {
        this.enrollmentState = {
          status: 'pending_approval',
          requestId: enrollResp.requestId,
          hostId: caps.hostId,
          hostDisplayName: caps.hostDisplayName,
          message: `Đang chờ máy Host "${caps.hostDisplayName}" xác nhận chấp thuận thiết bị...`,
        };
        this.emitSnapshot();

        const pollInterval = Math.max(150, input.pollIntervalMs ?? ENROLL_POLL_INTERVAL_MS);
        const deadline = Date.now() + Math.max(2000, input.maxWaitMs ?? ENROLL_MAX_WAIT_MS);

        while (Date.now() < deadline && !abort.signal.aborted) {
          await new Promise((r) => setTimeout(r, pollInterval));
          if (abort.signal.aborted) {
            break;
          }
          const polled = await this.pinnedJsonRequest<{
            status: 'pending' | 'approved' | 'rejected' | 'expired';
            deviceId?: string;
            deviceToken?: string;
          }>({
            address: cleanAddr,
            port: input.port,
            pinnedFingerprint: input.expectedFingerprintSha256,
            method: 'GET',
            apiPath: `/enrollment/requests/${enrollResp.requestId}?pollToken=${encodeURIComponent(enrollResp.pollToken)}`,
            signal: abort.signal,
          });

          if (polled.status === 'approved' && polled.deviceId && polled.deviceToken) {
            deviceId = polled.deviceId;
            deviceToken = polled.deviceToken;
            break;
          }
          if (polled.status === 'rejected') {
            throw new ConnectClientRequestError(
              'ENROLLMENT_REJECTED',
              'Yêu cầu ghép nối đã bị từ chối trên máy Host.',
            );
          }
          if (polled.status === 'expired') {
            throw new ConnectClientRequestError(
              'ENROLLMENT_EXPIRED',
              'Yêu cầu ghép nối đã hết hạn.',
            );
          }
        }
      }

      if (!deviceId || !deviceToken) {
        throw new ConnectClientRequestError(
          'ENROLLMENT_EXPIRED',
          'Hết thời gian chờ chấp thuận từ máy Host.',
        );
      }

      const credentialRef = `client.host.${caps.hostId}.token`;
      await this.secrets.setSecret(credentialRef, deviceToken);

      this.connectRepo.upsertRememberedHost({
        hostId: caps.hostId,
        displayName: caps.hostDisplayName,
        lastAddress: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        shortFingerprint: caps.shortFingerprint,
        deviceId,
        apiVersion: String(caps.apiVersion),
        credentialRef,
      });

      this.enrollmentState = {
        status: 'approved',
        hostId: caps.hostId,
        hostDisplayName: caps.hostDisplayName,
        message: 'Ghép nối thành công!',
      };
      this.recordSecurityEvent(
        'enrollment_approved',
        'success',
        `Đã ghép nối thành công và ghim chứng chỉ TLS cho Host "${caps.hostDisplayName}".`,
      );

      return this.connectToRememberedHost(caps.hostId, cleanAddr, input.port);
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      this.enrollmentState = {
        status: code === 'ENROLLMENT_REJECTED' ? 'rejected' : 'error',
        errorCode: code,
        message: err instanceof Error ? err.message : String(err),
      };
      this.emitSnapshot();
      return this.getSnapshot();
    }
  }

  async setConnectionMode(
    hostId: string,
    mode: ConnectionSelectionMode,
  ): Promise<ConnectClientSnapshot> {
    await this.smartManager.setConnectionMode(hostId, mode);
    if (this.activeHost?.hostId === hostId.toLowerCase()) {
      this.activeHost = this.connectRepo.findRememberedHost(hostId) ?? this.activeHost;
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }

  async setPreferredTransport(
    hostId: string,
    mode: ConnectTransportMode,
  ): Promise<ConnectClientSnapshot> {
    return this.setConnectionMode(
      hostId,
      mode === 'remote-https' ? 'remote-only' : 'lan-only',
    );
  }

  async manualReconnect(): Promise<ConnectClientSnapshot> {
    await this.smartManager.manualRetry();
    return this.getSnapshot();
  }

  notifyNetworkHint(hint: 'online' | 'offline' | 'recheck'): void {
    if (hint !== 'online') this.cancelWarmup();
    this.smartManager.notifyExternalNetworkHint(hint);
  }

  recordHandoverPlaybackOutcome(params: {
    handoverSeq: number;
    positionBeforeSec: number | null;
    positionAfterSec: number | null;
  }): void {
    this.smartManager.recordHandoverPlaybackOutcome(params);
  }

  async verifyTrackSourceConsistency(params: {
    hostId: string;
    trackId: string;
    expectedFileSize?: number | null;
    expectedSourceRevision?: string | null;
  }): Promise<{
    ok: boolean;
    sourceConsistent: boolean;
    missingOrUnshared: boolean;
    updatedTrack: RemoteTrackDto | null;
  }> {
    const cleanHostId = params.hostId.toLowerCase();
    const cleanTrackId = params.trackId.toLowerCase();
    if (!this.activeHost || !this.activeToken || this.activeHost.hostId !== cleanHostId) {
      return {
        ok: false,
        sourceConsistent: false,
        missingOrUnshared: false,
        updatedTrack: null,
      };
    }

    try {
      const host = this.activeHost;
      const token = this.activeToken;
      const dto =
        this.activeTransport === 'remote-https' && this.activeRemoteDescriptor
          ? await this.publicHttpsJsonRequest<RemoteTrackDto>({
              descriptor: this.activeRemoteDescriptor,
              method: 'GET',
              apiPath: `/library/tracks/${cleanTrackId}`,
              bearerToken: token,
            })
          : await this.pinnedJsonRequest<RemoteTrackDto>({
              hostId: host.hostId,
              address: host.lastAddress,
              port: host.port,
              pinnedFingerprint: host.pinnedFingerprint,
              method: 'GET',
              apiPath: `/library/tracks/${cleanTrackId}`,
              bearerToken: token,
            });

      const prevCached = this.remoteTrackMetaCache.get(`${cleanHostId}::${cleanTrackId}`) ?? null;
      const expectedSize = params.expectedFileSize ?? prevCached?.fileSizeBytes ?? null;
      const expectedRev = params.expectedSourceRevision ?? prevCached?.sourceRevision ?? null;

      let liveRev: string | null = dto.sourceRevision ?? null;
      try {
        const openedHead = await this.openPinnedUpstreamWithRetry({
          host,
          token,
          apiSubPath: `/stream/${cleanTrackId}`,
          method: 'HEAD',
          correlationId: this.nextCorrelationId(),
        });
        const hdrRev = openedHead.upstream.headers['x-doremi-source-revision'];
        if (typeof hdrRev === 'string' && hdrRev.length > 0) {
          liveRev = hdrRev;
        }
        openedHead.upstream.resume();
        if (openedHead.status === 404 || openedHead.status === 403) {
          this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
          return {
            ok: false,
            sourceConsistent: false,
            missingOrUnshared: true,
            updatedTrack: null,
          };
        }
      } catch {
        // Fallback to DTO metadata revision if HEAD failed transiently
      }

      const enrichedDto: RemoteTrackDto = liveRev ? { ...dto, sourceRevision: liveRev } : dto;
      this.cacheRemoteTrackDto(cleanHostId, enrichedDto);

      const sizeChanged =
        expectedSize !== null &&
        enrichedDto.fileSizeBytes !== null &&
        expectedSize !== enrichedDto.fileSizeBytes;
      let revChanged = false;
      if (expectedRev && liveRev && expectedRev !== liveRev) {
        const [expSizeStr, expMtimeStr] = expectedRev.split(':');
        const [liveSizeStr, liveMtimeStr] = liveRev.split(':');
        const expSize = Number(expSizeStr);
        const liveSize = Number(liveSizeStr);
        const expMtime = Number(expMtimeStr);
        const liveMtime = Number(liveMtimeStr);
        if (
          Number.isFinite(expSize) &&
          Number.isFinite(liveSize) &&
          Number.isFinite(expMtime) &&
          Number.isFinite(liveMtime)
        ) {
          // Tolerate <= 2ms NTFS fractional stat rounding when byte size is identical
          revChanged = expSize !== liveSize || Math.abs(expMtime - liveMtime) > 2;
        } else {
          revChanged = true;
        }
      }

      if (sizeChanged || revChanged) {
        this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
        this.remoteLyricsCache.delete(`${cleanHostId}::${cleanTrackId}`);
        invalidateFlacPlansByPrefix(`remote::${cleanHostId}::${cleanTrackId}::`);
        return {
          ok: true,
          sourceConsistent: false,
          missingOrUnshared: false,
          updatedTrack: enrichedDto,
        };
      }

      return {
        ok: true,
        sourceConsistent: true,
        missingOrUnshared: false,
        updatedTrack: enrichedDto,
      };
    } catch (err) {
      if (err instanceof ConnectClientRequestError && (err.httpStatus === 404 || err.httpStatus === 403)) {
        this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
        return {
          ok: false,
          sourceConsistent: false,
          missingOrUnshared: true,
          updatedTrack: null,
        };
      }
      return {
        ok: false,
        sourceConsistent: false,
        missingOrUnshared: false,
        updatedTrack: null,
      };
    }
  }

  /**
   * Synchronizes verified signed Remote Endpoint Descriptor and scoped Remote Bearer credential
   * over the trusted SPKI-pinned LAN connection (`POST /api/v1/remote/provision`).
   */
  async syncRemoteAccessOverLan(
    hostId: string,
    options?: { silent?: boolean },
  ): Promise<ConnectClientSnapshot> {
    const remembered = this.connectRepo.findRememberedHost(hostId);
    if (!remembered) {
      if (!options?.silent) {
        this.lastErrorCode = 'HOST_UNAVAILABLE';
        this.lastError = 'Không tìm thấy Host đã lưu để đồng bộ Remote HTTPS.';
        this.emitSnapshot();
      }
      return this.getSnapshot();
    }

    const lanToken = this.secrets.getSecret(remembered.credentialRef);
    if (!lanToken) {
      if (!options?.silent) {
        this.lastErrorCode = 'AUTH_FAILED';
        this.lastError = 'Thiếu LAN token để đồng bộ thông tin Remote từ Host.';
        this.emitSnapshot();
      }
      return this.getSnapshot();
    }

    try {
      const bundle = await this.pinnedJsonRequest<RemoteProvisioningBundleDto>({
        address: remembered.lastAddress,
        port: remembered.port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: 'POST',
        apiPath: '/remote/provision',
        bearerToken: lanToken,
        body: {},
      });

      if (bundle.hostId.toLowerCase() !== remembered.hostId.toLowerCase()) {
        throw new ConnectClientRequestError(
          'HOST_IDENTITY_MISMATCH',
          'Host ID phản hồi khi đồng bộ Remote không khớp.',
        );
      }

      let verifiedDescriptor: RemoteEndpointDescriptorV1 | null = remembered.remoteEndpoint ?? null;
      if (bundle.descriptor) {
        const minGen = remembered.remoteEndpoint?.endpointGeneration ?? 1;
        const verified = verifyRemoteEndpointDescriptor(
          bundle.descriptor,
          remembered.hostId,
          remembered.pinnedFingerprint,
          { minGeneration: minGen },
        );
        if (!verified.ok) {
          this.recordSecurityEvent('identity_mismatch', 'blocked', verified.message);
          throw new ConnectClientRequestError('HOST_IDENTITY_MISMATCH', verified.message);
        }
        verifiedDescriptor = verified.descriptor;
      }

      const remoteCredRef = `client.host.${remembered.hostId}.remoteToken`;
      if (bundle.remoteAccessEnabled && bundle.remoteCredential) {
        if (!bundle.remoteCredential.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${remembered.deviceId}.`)) {
          throw new ConnectClientRequestError(
            'AUTH_FAILED',
            'Host trả về Remote credential sai định dạng.',
          );
        }
        await this.secrets.setSecret(remoteCredRef, bundle.remoteCredential);
        this.connectRepo.saveRememberedHostRemoteAssociation({
          hostId: remembered.hostId,
          descriptor: verifiedDescriptor,
          remoteCredentialRef: remoteCredRef,
        });
        if (this.activeHost?.hostId === remembered.hostId && this.activeTransport === 'remote-https') {
          if (this.activeToken !== bundle.remoteCredential) {
            this.clearPreparedMedia();
            this.clearManagedBuffer();
          }
          this.activeToken = bundle.remoteCredential;
          this.activeRemoteDescriptor = verifiedDescriptor;
        }
      } else {
        await this.secrets.deleteSecret(remoteCredRef);
        this.connectRepo.saveRememberedHostRemoteAssociation({
          hostId: remembered.hostId,
          descriptor: verifiedDescriptor,
          remoteCredentialRef: null,
        });
      }

      if (this.activeHost?.hostId === remembered.hostId) {
        this.activeHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;
      }
      this.emitSnapshot();
      return this.getSnapshot();
    } catch (err) {
      if (!options?.silent) {
        const code = mapNetworkErrorCode(err);
        this.lastErrorCode = code;
        this.lastError = err instanceof Error ? err.message : String(err);
        this.emitSnapshot();
      }
      try {
        return this.getSnapshot();
      } catch {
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
          failureCategory: 'none',
          reconnectAttempt: 0,
          connectionGeneration: this.smartManager.getConnectionGeneration(),
          handoverSignal: null,
          enrollment: { status: 'idle' },
        };
      }
    }
  }

  async connectToRememberedHost(
    hostId: string,
    overrideAddress?: string,
    overridePort?: number,
    explicitMode?: ConnectTransportMode,
  ): Promise<ConnectClientSnapshot> {
    await this.smartManager.connect(hostId, {
      overrideAddress,
      overridePort,
      oneShotExplicitTransport: explicitMode,
      preserveActiveForHandover: Boolean(
        this.activeHost && this.activeHost.hostId === hostId.toLowerCase(),
      ),
    });
    return this.getSnapshot();
  }

  private inspectRemoteDescriptorEligibilityInternal(host: StoredRememberedHost): {
    eligible: boolean;
    availability: CandidateTransportAvailability;
    errorCode?: ConnectErrorCode;
    category?: 'authorization' | 'security';
    message?: string;
  } {
    if (!host.remoteEndpoint) {
      const hasRemToken = Boolean(
        host.remoteCredentialRef && this.secrets.getSecret(host.remoteCredentialRef),
      );
      if (!hasRemToken) {
        return {
          eligible: false,
          availability: 'permission_not_granted',
          errorCode: 'REMOTE_ACCESS_NOT_GRANTED',
          category: 'authorization',
          message:
            'Thiết bị này chưa được cấp quyền Truy cập từ xa (Remote HTTPS) hoặc chưa đồng bộ Remote token.',
        };
      }
      return {
        eligible: false,
        availability: 'unavailable',
        errorCode: 'REMOTE_ENDPOINT_NOT_CONFIGURED',
        category: 'authorization',
        message:
          'Chưa có thông tin Remote HTTPS Endpoint được xác minh cho Host này. Hãy kết nối mạng LAN tại nhà và bấm "Đồng bộ Remote" trước khi đi xa.',
      };
    }

    const shapeCheck = validateRemoteEndpointDescriptorShape(host.remoteEndpoint, {
      allowExpired: false,
    });
    if (!shapeCheck.ok) {
      if (shapeCheck.code === 'DESCRIPTOR_EXPIRED') {
        return {
          eligible: false,
          availability: 'descriptor_expired',
          errorCode: 'REMOTE_ENDPOINT_EXPIRED',
          category: 'authorization',
          message: shapeCheck.message,
        };
      }
      this.recordSecurityEvent('identity_mismatch', 'blocked', shapeCheck.message);
      return {
        eligible: false,
        availability: 'security_blocked',
        errorCode: 'HOST_IDENTITY_MISMATCH',
        category: 'security',
        message: shapeCheck.message,
      };
    }

    const verifiedDesc = verifyRemoteEndpointDescriptor(
      host.remoteEndpoint,
      host.hostId,
      host.pinnedFingerprint,
    );
    if (!verifiedDesc.ok) {
      if (verifiedDesc.code === 'DESCRIPTOR_EXPIRED') {
        return {
          eligible: false,
          availability: 'descriptor_expired',
          errorCode: 'REMOTE_ENDPOINT_EXPIRED',
          category: 'authorization',
          message: verifiedDesc.message,
        };
      }
      this.recordSecurityEvent('identity_mismatch', 'blocked', verifiedDesc.message);
      return {
        eligible: false,
        availability: 'security_blocked',
        errorCode: 'HOST_IDENTITY_MISMATCH',
        category: 'security',
        message: verifiedDesc.message,
      };
    }

    return {
      eligible: true,
      availability: 'eligible',
    };
  }

  private async prepareLanTransportInternal(
    remembered: StoredRememberedHost,
    signal: AbortSignal,
    overrideEndpoint?: { address: string; port: number },
  ): Promise<TransportPrepareResult> {
    const startedMs = Date.now();
    const address = (overrideEndpoint?.address ?? remembered.lastAddress).trim();
    const port = overrideEndpoint?.port ?? remembered.port;
    if (!isValidLanOrLoopbackTarget(address, port)) {
      return {
        ok: false,
        errorCode: 'CONNECTION_FAILED',
        category: 'security',
        message: 'Địa chỉ hoặc cổng kết nối LAN của Host không nằm trong dải mạng nội bộ hợp lệ.',
        latencyMs: Date.now() - startedMs,
      };
    }

    const token = this.secrets.getSecret(remembered.credentialRef);
    if (!token) {
      this.recordSecurityEvent(
        'auth_failed',
        'blocked',
        `Thiếu hoặc không giải mã được credential cho Host "${remembered.displayName}".`,
      );
      return {
        ok: false,
        errorCode: 'AUTH_FAILED',
        category: 'authorization',
        message: 'Không tìm thấy thông tin xác thực đã mã hóa cho Host này. Hãy ghép nối lại.',
        latencyMs: Date.now() - startedMs,
      };
    }

    try {
      const caps = await this.pinnedJsonRequest<HostCapabilitiesDto>({
        hostId: remembered.hostId,
        address,
        port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: 'GET',
        apiPath: '/capabilities',
        signal,
        timeoutMs: LAN_PROBE_TIMEOUT_MS,
      });

      if (caps.hostId.toLowerCase() !== remembered.hostId.toLowerCase()) {
        this.destroyScopedAgents({ hostId: remembered.hostId, transport: 'lan-direct' });
        this.recordSecurityEvent(
          'identity_mismatch',
          'blocked',
          `Host ID tại ${address}:${port} không khớp với Host đã lưu.`,
        );
        return {
          ok: false,
          errorCode: 'HOST_IDENTITY_MISMATCH',
          category: 'security',
          message: 'Host ID tại địa chỉ này không khớp với Host đã lưu.',
          latencyMs: Date.now() - startedMs,
        };
      }

      const summary = await this.pinnedJsonRequest<RemoteLibrarySummaryDto>({
        hostId: remembered.hostId,
        address,
        port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: 'GET',
        apiPath: '/library/summary',
        bearerToken: token,
        signal,
      });

      this.connectRepo.touchRememberedHostEndpoint(remembered.hostId, address, port);
      const updatedHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;

      return {
        ok: true,
        session: {
          host: updatedHost,
          transport: 'lan-direct',
          token,
          summary,
          remoteDescriptor: null,
          verifiedAddress: address,
          verifiedPort: port,
          latencyMs: Date.now() - startedMs,
        },
      };
    } catch (err) {
      this.destroyScopedAgents({ hostId: remembered.hostId, transport: 'lan-direct' });
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        errorCode: code,
        category: classifyConnectFailure(code, msg),
        message: msg,
        latencyMs: Date.now() - startedMs,
      };
    }
  }

  private async prepareRemoteTransportInternal(
    remembered: StoredRememberedHost,
    signal: AbortSignal,
  ): Promise<TransportPrepareResult> {
    const startedMs = Date.now();
    if (!remembered.remoteEndpoint) {
      return {
        ok: false,
        errorCode: 'REMOTE_ENDPOINT_NOT_CONFIGURED',
        category: 'authorization',
        message:
          'Chưa có thông tin Remote HTTPS Endpoint được xác minh cho Host này. Hãy kết nối mạng LAN tại nhà và bấm "Đồng bộ Remote" trước khi đi xa.',
        latencyMs: Date.now() - startedMs,
      };
    }

    const verifiedDesc = verifyRemoteEndpointDescriptor(
      remembered.remoteEndpoint,
      remembered.hostId,
      remembered.pinnedFingerprint,
    );
    if (!verifiedDesc.ok) {
      const isExpired = verifiedDesc.code === 'DESCRIPTOR_EXPIRED';
      if (!isExpired) {
        this.recordSecurityEvent('identity_mismatch', 'blocked', verifiedDesc.message);
      }
      return {
        ok: false,
        errorCode: isExpired ? 'REMOTE_ENDPOINT_EXPIRED' : 'HOST_IDENTITY_MISMATCH',
        category: isExpired ? 'authorization' : 'security',
        message: verifiedDesc.message,
        latencyMs: Date.now() - startedMs,
      };
    }

    const remoteToken = remembered.remoteCredentialRef
      ? this.secrets.getSecret(remembered.remoteCredentialRef)
      : null;
    if (
      !remoteToken ||
      !remoteToken.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${remembered.deviceId}.`)
    ) {
      return {
        ok: false,
        errorCode: 'REMOTE_ACCESS_NOT_GRANTED',
        category: 'authorization',
        message:
          'Thiết bị này chưa được cấp quyền Truy cập từ xa (Remote HTTPS) hoặc chưa đồng bộ Remote token từ Host.',
        latencyMs: Date.now() - startedMs,
      };
    }

    try {
      const descriptor = verifiedDesc.descriptor;
      const originInfo = validateRemoteHttpsOrigin(descriptor.publicOrigin, descriptor.providerId);
      if (!originInfo.ok) {
        return {
          ok: false,
          errorCode: 'HOST_IDENTITY_MISMATCH',
          category: 'security',
          message: originInfo.message,
          latencyMs: Date.now() - startedMs,
        };
      }

      // Step 1: Verify Host Identity Proof BEFORE transmitting any Remote Bearer credential!
      const clientNonce = crypto.randomBytes(24).toString('base64url');
      const rawProof = await this.publicHttpsJsonRequest<RemoteHostIdentityProofV1>({
        descriptor,
        method: 'POST',
        apiPath: '/remote/verify-host',
        body: {
          protocolVersion: 1,
          clientNonce,
          expectedHostId: remembered.hostId,
          expectedOrigin: descriptor.publicOrigin,
          expectedGeneration: descriptor.endpointGeneration,
        },
        signal,
      });

      const proofCheck = verifyRemoteHostIdentityProof(rawProof, {
        hostId: remembered.hostId,
        publicOrigin: descriptor.publicOrigin,
        apiBasePath: descriptor.apiBasePath,
        minGeneration: descriptor.endpointGeneration,
        clientNonce,
        pinnedFingerprintSha256: remembered.pinnedFingerprint,
      });

      if (!proofCheck.ok) {
        this.destroyScopedAgents({ hostId: remembered.hostId, transport: 'remote-https' });
        this.recordSecurityEvent('identity_mismatch', 'blocked', proofCheck.message);
        return {
          ok: false,
          errorCode: 'HOST_IDENTITY_MISMATCH',
          category: 'security',
          message: proofCheck.message,
          latencyMs: Date.now() - startedMs,
        };
      }

      // Step 2: Public TLS + Endpoint Descriptor + Signed Challenge-Response ALL verified;
      // now safe to transmit the scoped Remote Bearer token.
      const summary = await this.publicHttpsJsonRequest<RemoteLibrarySummaryDto>({
        descriptor,
        method: 'GET',
        apiPath: '/library/summary',
        bearerToken: remoteToken,
        signal,
      });

      this.connectRepo.touchRememberedHostRemoteConnected(remembered.hostId);
      const updatedHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;

      return {
        ok: true,
        session: {
          host: updatedHost,
          transport: 'remote-https',
          token: remoteToken,
          summary,
          remoteDescriptor: descriptor,
          verifiedAddress: originInfo.hostname,
          verifiedPort: originInfo.port,
          latencyMs: Date.now() - startedMs,
        },
      };
    } catch (err) {
      this.destroyScopedAgents({ hostId: remembered.hostId, transport: 'remote-https' });
      const rawSysCode = (err as { code?: string } | null)?.code ?? '';
      const isTlsSecurityFailure =
        rawSysCode === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
        rawSysCode === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
        rawSysCode === 'SELF_SIGNED_CERT_IN_CHAIN' ||
        rawSysCode === 'CERT_HAS_EXPIRED' ||
        rawSysCode === 'ERR_TLS_CERT_ALTNAME_INVALID';
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      if (isTlsSecurityFailure) {
        this.recordSecurityEvent('identity_mismatch', 'blocked', `Public TLS verification failed: ${msg}`);
      }
      return {
        ok: false,
        errorCode: code,
        category: isTlsSecurityFailure ? 'security' : classifyConnectFailure(code, msg),
        message: msg,
        latencyMs: Date.now() - startedMs,
      };
    }
  }

  private async probeSessionHealthInternal(
    session: PreparedTransportSession,
    signal: AbortSignal,
  ): Promise<{
    ok: boolean;
    errorCode?: ConnectErrorCode;
    category?: 'recoverable_network' | 'authorization' | 'security' | 'content';
    message?: string;
  }> {
    try {
      if (session.transport === 'remote-https' && session.remoteDescriptor) {
        await this.publicHttpsJsonRequest<RemoteLibrarySummaryDto>({
          descriptor: session.remoteDescriptor,
          method: 'GET',
          apiPath: '/library/summary',
          bearerToken: session.token,
          signal,
        });
      } else {
        await this.pinnedJsonRequest<RemoteLibrarySummaryDto>({
          hostId: session.host.hostId,
          address: session.verifiedAddress,
          port: session.verifiedPort,
          pinnedFingerprint: session.host.pinnedFingerprint,
          method: 'GET',
          apiPath: '/library/summary',
          bearerToken: session.token,
          signal,
        });
      }
      return { ok: true };
    } catch (err) {
      this.destroyScopedAgents({ hostId: session.host.hostId, transport: session.transport });
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      const cat = classifyConnectFailure(code, msg);
      return {
        ok: false,
        errorCode: code,
        category: cat === 'none' ? 'recoverable_network' : cat,
        message: msg,
      };
    }
  }

  private commitPreparedSessionInternal(
    session: PreparedTransportSession,
    meta: {
      isHandover: boolean;
      fromTransport: ConnectTransportMode | null;
      strategy: 'make-before-break' | 'break-before-make';
      reason: string;
      handoverEvent?: HandoverEventSummary | null;
    },
  ): { streamsCancelled: number } {
    const prevHostId = this.activeHost?.hostId ?? null;
    if (prevHostId && prevHostId !== session.host.hostId) {
      this.destroyScopedAgents({ hostId: prevHostId });
    }
    if (meta.isHandover && meta.fromTransport && meta.fromTransport !== session.transport) {
      if (meta.strategy === 'make-before-break') {
        const oldHostId = session.host.hostId;
        const oldTransport = meta.fromTransport;
        const drainTimer = setTimeout(() => {
          if (this.activeTransport !== oldTransport) {
            this.destroyScopedAgents({ hostId: oldHostId, transport: oldTransport });
          }
        }, 650);
        drainTimer.unref?.();
      } else {
        this.destroyScopedAgents({ hostId: session.host.hostId, transport: meta.fromTransport });
      }
    }
    const cancelled = this.resetStreamingSessionCaches({
      preserveValidHostCache: meta.isHandover,
      gracefulDrainMs: meta.isHandover && meta.strategy === 'make-before-break' ? 600 : 0,
    });
    this.activeHost = session.host;
    this.activeTransport = session.transport;
    this.activeRemoteDescriptor = session.remoteDescriptor;
    this.activeToken = session.token;
    this.activeSummary = session.summary;
    this.status = 'connected';
    this.lastError = null;
    this.lastErrorCode = null;
    this.reconnectAttempt = 0;

    if (session.transport === 'lan-direct' && session.host.remoteEndpoint) {
      const expMs = Date.parse(session.host.remoteEndpoint.expiresAt);
      const needsRefresh = !Number.isFinite(expMs) || expMs - Date.now() < 7 * 86_400_000;
      if (needsRefresh) {
        // Best-effort background refresh of expiring/expired signed Remote Endpoint Descriptor while on trusted LAN
        void this.backgroundWork.run(async () => {
          await this.syncRemoteAccessOverLan(session.host.hostId, { silent: true });
          if (this.activeHost?.hostId === session.host.hostId) {
            this.activeHost = this.connectRepo.findRememberedHost(session.host.hostId) ?? this.activeHost;
            this.emitSnapshot();
          }
        })
          .catch(() => {});
      }
    }

    return { streamsCancelled: cancelled };
  }

  private clearActiveSessionInternal(reason: {
    smartState: SmartConnectionState;
    errorCode: ConnectErrorCode | null;
    category: 'none' | 'recoverable_network' | 'authorization' | 'security' | 'content';
    message: string | null;
  }): { streamsCancelled: number } {
    const isTransientReconnect =
      reason.smartState === 'RECONNECTING' ||
      reason.smartState === 'HANDOVER_PENDING' ||
      reason.smartState === 'HANDOVER_IN_PROGRESS' ||
      reason.smartState === 'CHECKING_NETWORK';

    const cancelled = this.resetStreamingSessionCaches({
      preserveValidHostCache: isTransientReconnect,
    });
    this.destroyScopedAgents();

    this.activeToken = null;
    this.activeTransport = null;
    this.activeRemoteDescriptor = null;

    if (reason.smartState === 'DISCONNECTED') {
      this.status = 'disconnected';
      this.activeHost = null;
      this.activeSummary = null;
      this.lastError = null;
      this.lastErrorCode = null;
      this.reconnectAttempt = 0;
    } else if (isTransientReconnect) {
      this.status = reason.smartState === 'CHECKING_NETWORK' ? 'connecting' : 'reconnecting';
      this.lastErrorCode = reason.errorCode;
      this.lastError = reason.message;
      this.reconnectAttempt = this.smartManager.getRetryCount();
    } else {
      this.status = 'error';
      this.lastErrorCode = reason.errorCode;
      this.lastError = reason.message;
      this.reconnectAttempt = this.smartManager.getRetryCount();
      if (reason.category === 'security' || reason.category === 'authorization') {
        this.activeHost = null;
        this.activeSummary = null;
      }
    }

    return { streamsCancelled: cancelled };
  }

  async disconnect(): Promise<ConnectClientSnapshot> {
    this.activeEnrollmentAbort?.abort();
    const host = this.activeHost;
    const token = this.activeToken;
    const prevTransport = this.activeTransport;
    const prevRemoteDesc = this.activeRemoteDescriptor;

    this.smartManager.disconnect('User disconnected');
    this.status = 'disconnected';
    this.resetStreamingSessionCaches();
    this.activeHost = null;
    this.activeTransport = null;
    this.activeRemoteDescriptor = null;
    this.activeToken = null;
    this.activeSummary = null;
    this.lastError = null;
    this.lastErrorCode = null;
    this.reconnectAttempt = 0;
    this.emitSnapshot();

    if (host && token) {
      if (prevTransport === 'remote-https' && prevRemoteDesc) {
        await this.publicHttpsJsonRequest({
          descriptor: prevRemoteDesc,
          method: 'POST',
          apiPath: '/auth/disconnect',
          bearerToken: token,
          body: {},
          poolSockets: false,
        }).catch(() => {});
      } else {
        await this.pinnedJsonRequest({
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: 'POST',
          apiPath: '/auth/disconnect',
          bearerToken: token,
          body: {},
        }).catch(() => {});
      }
    }
    this.destroyScopedAgents();

    return this.getSnapshot();
  }

  beginShutdown(): void {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    this.backgroundWork.close();
    this.activeEnrollmentAbort?.abort();
    this.abortActiveUpstreamStreams();
    this.smartManager.shutdown();
  }

  async shutdown(): Promise<void> {
    this.beginShutdown();
    await this.disconnect().catch(() => {});
    await this.backgroundWork.drain();
    this.destroyScopedAgents();
  }

  handleSystemSuspend(): void {
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    this.abortActiveUpstreamStreams();
    this.destroyScopedAgents();
    this.smartManager.handleSystemSuspend();
  }

  handleSystemResume(): void {
    this.smartManager.handleSystemResume();
  }

  async removeRememberedHost(hostId: string): Promise<ConnectClientSnapshot> {
    if (this.activeHost?.hostId === hostId) {
      await this.disconnect();
    }
    const removed = this.connectRepo.removeRememberedHost(hostId);
    this.catalogCache?.remove(hostId);
    if (removed) {
      await this.secrets.deleteSecret(removed.credentialRef);
      if (removed.remoteCredentialRef) {
        await this.secrets.deleteSecret(removed.remoteCredentialRef);
      }
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }

  /**
   * Rotates the Bearer credential with the currently connected Host (LAN `POST /auth/rotate-token`
   * or Remote HTTPS `POST /auth/rotate-remote-token`) and atomically updates encrypted storage.
   */
  async rotateActiveHostCredential(): Promise<ConnectClientSnapshot> {
    if (!this.activeHost || !this.activeToken || this.status !== 'connected') {
      throw new ConnectClientRequestError(
        'CONNECTION_FAILED',
        'Cần đang kết nối với máy Host để xoay vòng (rotate) token xác thực.',
      );
    }
    if (this.rotatingCredential) {
      throw new ConnectClientRequestError(
        'CONNECTION_FAILED',
        'Đang thực hiện xoay vòng token cho Host hiện tại.',
      );
    }

    this.rotatingCredential = true;
    try {
      const host = this.activeHost;
      if (this.activeTransport === 'remote-https' && this.activeRemoteDescriptor) {
        const rotated = await this.publicHttpsJsonRequest<{
          deviceId: string;
          remoteToken: string;
          issuedAt: string;
        }>({
          descriptor: this.activeRemoteDescriptor,
          method: 'POST',
          apiPath: '/auth/rotate-remote-token',
          bearerToken: this.activeToken,
          body: {},
        });
        if (
          typeof rotated.remoteToken !== 'string' ||
          !rotated.remoteToken.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${host.deviceId}.`)
        ) {
          throw new ConnectClientRequestError(
            'AUTH_FAILED',
            'Host trả về Remote token mới không hợp lệ.',
          );
        }
        const remRef = host.remoteCredentialRef ?? `client.host.${host.hostId}.remoteToken`;
        await this.secrets.setSecret(remRef, rotated.remoteToken);
        this.clearPreparedMedia();
        this.clearManagedBuffer();
        this.activeToken = rotated.remoteToken;
        this.destroyScopedAgents({ hostId: host.hostId, transport: 'remote-https' });
      } else {
        const rotated = await this.pinnedJsonRequest<{
          deviceId: string;
          deviceToken: string;
          rotatedAt: string;
        }>({
          hostId: host.hostId,
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: 'POST',
          apiPath: '/auth/rotate-token',
          bearerToken: this.activeToken,
          body: {},
        });

        if (
          typeof rotated.deviceToken !== 'string' ||
          !rotated.deviceToken.startsWith(`${host.deviceId}.`)
        ) {
          throw new ConnectClientRequestError(
            'AUTH_FAILED',
            'Host trả về token mới không hợp lệ trong quá trình xoay vòng credential.',
          );
        }

        await this.secrets.setSecret(host.credentialRef, rotated.deviceToken);
        this.clearPreparedMedia();
        this.clearManagedBuffer();
        this.activeToken = rotated.deviceToken;
        this.destroyScopedAgents({ hostId: host.hostId, transport: 'lan-direct' });
      }

      this.recordSecurityEvent(
        'credential_rotated',
        'success',
        `Đã xoay vòng token xác thực an toàn với Host "${host.displayName}".`,
        200,
      );
      this.emitSnapshot();
      return this.getSnapshot();
    } catch (err) {
      if (this.activeHost) {
        this.destroyScopedAgents({ hostId: this.activeHost.hostId });
      }
      const code = mapNetworkErrorCode(err);
      this.lastErrorCode = code;
      this.lastError = err instanceof Error ? err.message : String(err);
      if (
        code === 'ACCESS_REVOKED' ||
        code === 'AUTH_FAILED' ||
        code === 'REMOTE_ACCESS_NOT_GRANTED'
      ) {
        this.resetStreamingSessionCaches();
        this.status = 'error';
        this.activeToken = null;
        this.activeTransport = null;
        this.activeRemoteDescriptor = null;
        this.activeHost = null;
      }
      this.recordSecurityEvent('auth_failed', 'error', this.lastError);
      this.emitSnapshot();
      throw err;
    } finally {
      this.rotatingCredential = false;
    }
  }

  async listRemoteTracks(options?: import('../../../shared/types/connect').RemoteBrowseTrackOptions): Promise<RemoteLibraryPage<RemoteTrackDto>> {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit)),
    });
    if (options?.query) params.set('q', options.query.slice(0, 120));
    if (options?.albumKey) params.set('albumKey', options.albumKey.slice(0, 48));
    if (options?.artist) params.set('artist', options.artist.slice(0, 120));
    if (options?.sort) params.set('sort', options.sort);
    if (options?.descending) params.set('desc', '1');
    const hostId = this.activeHost?.hostId;
    const page = await this.requestActiveHostWithRecovery<RemoteLibraryPage<RemoteTrackDto>>(
      `/library/tracks?${params.toString()}`,
      options?.expectedHostId,
    );
    if (hostId && this.activeHost?.hostId === hostId) {
      for (const dto of page.items) {
        this.cacheRemoteTrackDto(hostId, dto);
      }
    }
    return page;
  }

  async listRemoteAlbums(options?: import('../../../shared/types/connect').RemoteBrowsePageOptions): Promise<RemoteLibraryPage<RemoteAlbumDto>> {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit)),
    });
    if (options?.query) params.set('q', options.query.slice(0, 120));
    return this.requestActiveHostWithRecovery<RemoteLibraryPage<RemoteAlbumDto>>(
      `/library/albums?${params.toString()}`,
      options?.expectedHostId,
    );
  }

  async listRemoteArtists(options?: import('../../../shared/types/connect').RemoteBrowsePageOptions): Promise<RemoteLibraryPage<RemoteArtistDto>> {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit)),
    });
    if (options?.query) params.set('q', options.query.slice(0, 120));
    return this.requestActiveHostWithRecovery<RemoteLibraryPage<RemoteArtistDto>>(
      `/library/artists?${params.toString()}`,
      options?.expectedHostId,
    );
  }

  async getRemoteLyrics(hostId: string, trackId: string): Promise<ResolvedTrackLyrics> {
    const cleanHostId = hostId.toLowerCase();
    const cleanTrackId = trackId.toLowerCase();
    if (!this.activeHost || this.activeHost.hostId !== cleanHostId) {
      return {
        trackId,
        source: 'none',
        format: 'none',
        rawContent: '',
        timedLines: [],
        plainLines: [],
        hasCustomLyrics: false,
        sidecarPath: null,
      };
    }

    const cacheKey = `${cleanHostId}::${cleanTrackId}`;
    const currentRev = this.remoteTrackMetaCache.get(cacheKey)?.sourceRevision ?? null;
    const cached = this.remoteLyricsCache.get(cacheKey);
    if (cached && cached.sourceRevision === currentRev) {
      this.remoteLyricsCache.delete(cacheKey);
      this.remoteLyricsCache.set(cacheKey, cached);
      return cached.lyrics;
    }

    const pending = this.inflightLyrics.get(cacheKey);
    if (pending) {
      return pending;
    }

    const work = this.requestActiveHostWithRecovery<ResolvedTrackLyrics>(
      `/library/tracks/${cleanTrackId}/lyrics`,
    )
      .then((lyrics) => {
        if (this.activeHost?.hostId === cleanHostId) {
          if (this.remoteLyricsCache.has(cacheKey)) {
            this.remoteLyricsCache.delete(cacheKey);
          }
          while (this.remoteLyricsCache.size >= MAX_CLIENT_LYRICS_CACHE) {
            const oldest = this.remoteLyricsCache.keys().next().value;
            if (oldest === undefined) break;
            this.remoteLyricsCache.delete(oldest);
          }
          const latestRev = this.remoteTrackMetaCache.get(cacheKey)?.sourceRevision ?? currentRev;
          this.remoteLyricsCache.set(cacheKey, {
            sourceRevision: latestRev,
            lyrics,
          });
        }
        return lyrics;
      })
      .finally(() => {
        this.inflightLyrics.delete(cacheKey);
      });

    this.inflightLyrics.set(cacheKey, work);
    return work;
  }

  private clearPreparedMedia(): void {
    this.mediaSessionAbort.abort();
    this.mediaSessionAbort = new AbortController();
    this.discardPreparedTrack();
    this.inflightArtwork.clear();
    this.inflightAlacValidation.clear();
  }

  private drainArtworkQueue(): void {
    const limit = this.foregroundStartups ? 1 : MAX_CONCURRENT_ARTWORK_REQUESTS;
    for (const grant of this.artworkWaiters) {
      if (this.artworkInflight >= limit) break;
      grant();
    }
  }

  private acquireArtworkSlot(signal: AbortSignal): Promise<() => void> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        this.artworkWaiters.delete(grant);
        reject(signal.reason);
      };
      const grant = () => {
        this.artworkWaiters.delete(grant);
        signal.removeEventListener('abort', onAbort);
        this.artworkInflight++;
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          this.artworkInflight--;
          this.drainArtworkQueue();
        });
      };
      signal.addEventListener('abort', onAbort, { once: true });
      this.artworkWaiters.add(grant);
      this.drainArtworkQueue();
    });
  }

  private artworkScope(host: StoredRememberedHost, token: string, trackId: string, size: string): string {
    const revision = this.remoteTrackMetaCache.get(host.hostId + '::' + trackId)?.sourceRevision
      ?? this.activeSummary?.updatedAt ?? 'unrev';
    const tokenScope = crypto.createHash('sha256').update(token).digest('hex');
    return [host.hostId, this.activeTransport, tokenScope, trackId, size, revision].join('::');
  }

  private async getRemoteTrackMeta(
    host: StoredRememberedHost,
    token: string,
    trackId: string,
    signal?: AbortSignal,
    warmup = false,
  ): Promise<RemoteTrackDto | null> {
    if (signal?.aborted) return null;
    const cleanTrackId = trackId.toLowerCase();
    const cacheKey = `${host.hostId}::${cleanTrackId}`;
    const cached = this.remoteTrackMetaCache.get(cacheKey);
    if (warmup && !cached && this.remoteTrackMetaCache.size >= MAX_TRACK_META_CACHE) return null;
    if (cached) return cached;
    const generation = this.smartManager.getConnectionGeneration();
    const existing = this.inflightTrackMeta.get(cacheKey);
    if (existing?.generation === generation && !existing.signal?.aborted) {
      const result = await existing.work;
      if (result || !existing.signal?.aborted || signal?.aborted ||
          generation !== this.smartManager.getConnectionGeneration()) return result;
      return this.getRemoteTrackMeta(host, token, trackId, signal, warmup);
    }
    const work = (async (): Promise<RemoteTrackDto | null> => {
      const release = warmup ? this.remoteBuffer.reserveTemporary(4 * WARMUP_METADATA_BYTES) : null;
      if (warmup && !release) {
        this.warmupStats.warmupMemoryCapViolations++;
        return null;
      }
      try {
        if (warmup) this.warmupStats.warmupRequests++;
        const dto =
          this.activeTransport === 'remote-https' && this.activeRemoteDescriptor
            ? await this.publicHttpsJsonRequest<RemoteTrackDto>({
                descriptor: this.activeRemoteDescriptor, method: 'GET', apiPath: '/library/tracks/' + cleanTrackId,
                bearerToken: token, signal, speculative: warmup,
              })
            : await this.pinnedJsonRequest<RemoteTrackDto>({
                hostId: host.hostId, address: host.lastAddress, port: host.port,
                pinnedFingerprint: host.pinnedFingerprint, method: 'GET', apiPath: '/library/tracks/' + cleanTrackId,
                bearerToken: token, signal, speculative: warmup,
              });
        if (signal?.aborted || generation !== this.smartManager.getConnectionGeneration() ||
            this.activeHost?.hostId !== host.hostId || this.activeToken !== token) return null;
        if (warmup && !this.remoteTrackMetaCache.has(cacheKey) &&
            this.remoteTrackMetaCache.size >= MAX_TRACK_META_CACHE) return null;
        this.cacheRemoteTrackDto(host.hostId, dto);
        return dto;
      } catch (error) {
        const code = mapNetworkErrorCode(error);
        if (warmup && (code === 'ACCESS_REVOKED' || code === 'AUTH_FAILED' ||
            code === 'REMOTE_ACCESS_NOT_GRANTED' || code === 'HOST_IDENTITY_MISMATCH')) {
          this.handleTerminalConnectionError(code, 'Warmup authorization or Host identity changed.');
        }
        return null;
      } finally {
        release?.();
      }
    })().finally(() => {
      if (this.inflightTrackMeta.get(cacheKey)?.work === work) {
        this.inflightTrackMeta.delete(cacheKey);
      }
    });
    this.inflightTrackMeta.set(cacheKey, { generation, signal, work });
    return work;
  }

  private async openPinnedUpstreamWithRetry(params: {
    host: StoredRememberedHost;
    token: string;
    apiSubPath: string;
    method: string;
    rangeHeader?: string | null;
    correlationId: string;
    signal?: AbortSignal;
    disarmTimeoutAfterHeaders?: boolean;
    recovery?: boolean;
    speculative?: boolean;
  }): Promise<UpstreamOpenResult> {
    params.signal?.throwIfAborted();
    if (this.activeHost?.hostId !== params.host.hostId || this.activeToken !== params.token) {
      throw new ConnectClientRequestError('CONNECTION_FAILED', 'Playback session changed before the range request.');
    }
    const reqHeaders: Record<string, string> = {
      Authorization: `Bearer ${params.token}`,
      'X-DoReMi-Correlation': params.correlationId,
    };
    if (params.rangeHeader) {
      reqHeaders.Range = params.rangeHeader;
    }
    if (params.recovery) reqHeaders['X-DoReMi-Stream-Intent'] = 'recovery';
    if (params.speculative) reqHeaders['X-DoReMi-Stream-Intent'] = 'warmup';

    const useRemoteHttps =
      this.activeTransport === 'remote-https' && this.activeRemoteDescriptor !== null;
    const remoteDesc = this.activeRemoteDescriptor;

    // Register abort handle so transport handover / disconnect / revocation deterministically cancels active upstream sockets
    const streamAbort = new AbortController();
    this.activeStreamAborts.add(streamAbort);
    const onCallerAbort = () => streamAbort.abort();
    params.signal?.addEventListener('abort', onCallerAbort, { once: true });
    const cleanupAbortTracking = () => {
      this.activeStreamAborts.delete(streamAbort);
      params.signal?.removeEventListener('abort', onCallerAbort);
    };

    const maxRetries = params.speculative ? 0 : STREAM_TRANSIENT_RETRY_DELAYS_MS.length;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (streamAbort.signal.aborted || params.signal?.aborted
          || this.activeHost?.hostId !== params.host.hostId || this.activeToken !== params.token) {
        cleanupAbortTracking();
        throw new ConnectClientRequestError('CONNECTION_FAILED', 'Playback range request was cancelled.');
      }
      let upstream: http.IncomingMessage;
      try {
        upstream =
          useRemoteHttps && remoteDesc
            ? await this.openVerifiedPublicHttpsRequest({
                descriptor: remoteDesc,
                method: params.method,
                apiPath: params.apiSubPath,
                headers: reqHeaders,
                signal: streamAbort.signal,
                disarmTimeoutAfterHeaders: params.disarmTimeoutAfterHeaders,
              })
            : await this.openPinnedHttpsRequest({
                hostId: params.host.hostId,
                address: params.host.lastAddress,
                port: params.host.port,
                pinnedFingerprint: params.host.pinnedFingerprint,
                method: params.method,
                apiPath: params.apiSubPath,
                headers: reqHeaders,
                signal: streamAbort.signal,
                disarmTimeoutAfterHeaders: params.disarmTimeoutAfterHeaders,
              });
      } catch (err) {
        const errCode = mapNetworkErrorCode(err);
        const isTransientNet = errCode === 'NETWORK_INTERRUPTED' || errCode === 'HOST_UNAVAILABLE';
        if (!params.speculative && isTransientNet && attempt < maxRetries && !streamAbort.signal.aborted) {
          try {
            await delayAbortable(STREAM_TRANSIENT_RETRY_DELAYS_MS[attempt], streamAbort.signal);
          } catch (delayErr) {
            cleanupAbortTracking();
            throw delayErr;
          }
          continue;
        }
        cleanupAbortTracking();
        throw err;
      }

      const status = upstream.statusCode ?? 502;
      if (status < 400) {
        upstream.once('close', cleanupAbortTracking);
        upstream.once('end', cleanupAbortTracking);
        upstream.once('error', cleanupAbortTracking);
        if (!params.speculative) this.smartManager.recordTransportSuccess(useRemoteHttps ? 'remote-https' : 'lan-direct');
        return { upstream, status, errorBodyText: null, errorApiCode: null };
      }

      let bodyText: string;
      try {
        bodyText = await readStreamTextLimited(upstream, 16 * 1024);
      } catch (error) {
        cleanupAbortTracking();
        throw error;
      }
      let apiCode: string | null = null;
      try {
        const parsed = bodyText ? (JSON.parse(bodyText) as { code?: unknown }) : null;
        if (parsed && typeof parsed.code === 'string') {
          apiCode = parsed.code;
        }
      } catch {
        // non-JSON error body
      }
      upstream.destroy();

      if (status === 401 || status === 403) {
        cleanupAbortTracking();
        this.clearManagedBuffer();
        if (apiCode === 'ACCESS_REVOKED' || bodyText.includes('ACCESS_REVOKED')) {
          this.handleTerminalConnectionError(
            'ACCESS_REVOKED',
            'Quyền truy cập của thiết bị đã bị thu hồi trên Host.',
          );
        } else if (apiCode === 'REMOTE_ACCESS_NOT_GRANTED') {
          this.handleTerminalConnectionError(
            'REMOTE_ACCESS_NOT_GRANTED',
            'Quyền truy cập từ xa (Remote HTTPS) của thiết bị đã bị tắt trên Host.',
          );
        } else if (status === 401) {
          this.handleTerminalConnectionError(
            'AUTH_FAILED',
            'Xác thực thiết bị thất bại trên Host.',
          );
        }
        return { upstream, status, errorBodyText: bodyText, errorApiCode: apiCode };
      }

      const isTransientConcurrency =
        (status === 429 && apiCode !== 'CLIENT_LIMIT_REACHED') || status === 503;

      if (isTransientConcurrency && attempt < maxRetries && !streamAbort.signal.aborted) {
        try {
          await delayAbortable(STREAM_TRANSIENT_RETRY_DELAYS_MS[attempt], streamAbort.signal);
        } catch (error) {
          cleanupAbortTracking();
          throw error;
        }
        continue;
      }

      cleanupAbortTracking();
      return { upstream, status, errorBodyText: bodyText, errorApiCode: apiCode };
    }

    throw new ConnectClientRequestError('CONNECTION_FAILED', 'Remote Host request retry exhausted.');
  }

  private managedRangeKey(host: StoredRememberedHost, token: string, trackId: string): string | null {
    if (!this.demandCacheEnabled || this.shuttingDown || this.activeHost?.hostId !== host.hostId
        || this.activeHost.pinnedFingerprint !== host.pinnedFingerprint || this.activeToken !== token) return null;
    const playback = this.playbackContext;
    if (playback && (playback.state === 'inactive' || playback.hostId !== host.hostId
        || playback.trackId !== trackId)) return null;
    return [host.hostId, host.pinnedFingerprint, host.deviceId, trackId].join('::');
  }

  private clearManagedBuffer(): void {
    this.cancelWarmup();
    for (const pending of this.pendingBodyRecoveries) pending.abort();
    this.managedReadAbort.abort();
    this.managedReadAbort = new AbortController();
    this.remoteBuffer.clear();
  }

  setPlaybackContext(context: ConnectPlaybackContext, owner: string): void {
    if (this.shuttingDown || context.hostId !== this.activeHost?.hostId ||
        context.connectionGeneration !== this.smartManager.getConnectionGeneration()) return;
    const previous = this.playbackContext;
    if (previous?.owner === owner && previous.connectionGeneration === context.connectionGeneration) {
      if (context.playbackGeneration < previous.playbackGeneration) return;
      if (context.state === 'inactive' && previous.trackId !== context.trackId) return;
    }
    const candidateChanged = previous && (previous.nextTrackId !== context.nextTrackId ||
      previous.queueGeneration !== context.queueGeneration || previous.owner !== owner ||
      previous.playbackGeneration !== context.playbackGeneration || previous.trackId !== context.trackId);
    if (candidateChanged || context.state !== 'active' || context.activity !== 'playing' ||
        context.remainingSeconds == null || !Number.isFinite(context.remainingSeconds) ||
        context.remainingSeconds < 2 || context.remainingSeconds > 18 ||
        context.intendsToPlay !== true) this.cancelWarmup();
    if (this.preparedTrack && (context.activity === 'seeking' || context.activity === 'stopped' ||
        context.state === 'paused' || (candidateChanged && previous.trackId === context.trackId &&
          context.activity !== 'ended'))) this.discardPreparedTrack();
    this.playbackContext = { ...context, owner };
    if (context.state !== 'active' || (previous && previous.playbackGeneration !== context.playbackGeneration)) {
      for (const pending of this.pendingBodyRecoveries) pending.abort();
    }
    // Preserve bounded LRU remoteBuffer across track changes on the same Host & owner
    // to support Dual-Buffer next-track reuse and Smart Previous Cache (ITT-04 / ITT-06).
    if (context.state === 'inactive' || (previous && (previous.hostId !== context.hostId || previous.owner !== owner))) {
      this.clearManagedBuffer();
    }
    this.maybeWarmNextTrack(context, owner);
  }

  private cancelWarmup(): void {
    this.warmupAbort?.abort();
  }

  private discardPreparedTrack(invalidateClaimed = false): void {
    const prepared = this.preparedTrack;
    if (!prepared) return;
    this.preparedTrack = null;
    if (prepared.metadata && this.remoteTrackMetaCache.get(prepared.hostId + '::' + prepared.trackId)?.sourceRevision === prepared.revision) {
      this.remoteTrackMetaCache.delete(prepared.hostId + '::' + prepared.trackId);
    }
    // Once foreground adopts the entry, normal cache and stream lifetimes apply.
    if (prepared.claimed && !invalidateClaimed) return;
    if (prepared.codec === 'alac') this.remoteAlac.invalidateTrack(prepared.hostId, prepared.trackId);
    if (prepared.codec === 'flac') {
      invalidateFlacPlansByPrefix('remote::' + prepared.hostId + '::' + prepared.trackId + '::');
    }
  }

  private maybeWarmNextTrack(context: ConnectPlaybackContext, owner: string): void {
    const host = this.activeHost;
    const token = this.activeToken;
    const trackId = context.nextTrackId;
    const remaining = context.remainingSeconds;
    if (!host || !token || this.shuttingDown || this.status !== 'connected' || this.activeTransport !== 'remote-https' ||
        this.smartManager.getSmartState() !== 'CONNECTED_REMOTE' ||
        context.state !== 'active' || context.activity !== 'playing' || context.intendsToPlay !== true ||
        !trackId || trackId === context.trackId || remaining == null || !Number.isFinite(remaining) ||
        remaining < 2 || remaining > 18 || this.foregroundStartups || this.pendingBodyRecoveries.size ||
        this.warmupAbort) return;
    const key = [owner, context.connectionGeneration, context.playbackGeneration, context.queueGeneration, trackId].join(':');
    if (key === this.attemptedWarmup) return;
    this.attemptedWarmup = key;
    this.discardPreparedTrack();
    const abort = new AbortController();
    this.warmupAbort = abort;
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(Math.min(5_000, Math.floor((remaining - 2) * 1000)))]);
    void this.warmTrack(host, token, trackId, signal).catch(() => {}).finally(() => {
      if (this.warmupAbort === abort) this.warmupAbort = null;
    });
  }

  private async warmTrack(
    host: StoredRememberedHost, token: string, trackId: string, signal: AbortSignal,
  ): Promise<void> {
    const metadataKey = host.hostId + '::' + trackId;
    const existing = this.remoteTrackMetaCache.get(metadataKey);
    const meta = await this.getRemoteTrackMeta(host, token, trackId, signal, true);
    signal.throwIfAborted();
    const revision = meta?.sourceRevision;
    if (!meta || !revision || !/^\d{1,16}:\d{1,16}$/.test(revision)) return;
    const prepared: PreparedTrack = {
      hostId: host.hostId, trackId, revision, expiresAt: Date.now() + 20_000,
      metadata: !existing || (existing.flacPlanHint?.normalized !== false && meta.flacPlanHint?.normalized === false),
      codec: null,
    };
    const codec = meta.codec?.toLowerCase();
    const isFlac = codec === 'flac' || meta.container?.toLowerCase() === 'flac';
    const healthyHint = meta.flacPlanHint?.normalized === false && meta.flacPlanHint.sourceRevision === revision;
    if (codec === 'alac' || (isFlac && !healthyHint)) {
      const release = this.remoteBuffer.reserveTemporary(3 * WARMUP_AUDIO_BYTES);
      if (!release) this.warmupStats.warmupMemoryCapViolations++;
      if (release) {
        let remaining = WARMUP_AUDIO_BYTES;
        const fetch = async (start: number, end: number, fetchSignal?: AbortSignal) => {
          signal.throwIfAborted();
          const bytes = end - start + 1;
          if (bytes > remaining || bytes > WARMUP_RANGE_BYTES) {
            this.warmupStats.warmupMemoryCapViolations++;
            throw new Error('Warmup range budget exhausted');
          }
          remaining -= bytes;
          this.warmupStats.warmupRequests++;
          const response = await this.fetchRemoteByteRange({
            host, token, trackId, start, end, kind: codec === 'alac' ? 'alac-probe' : 'flac-sanitize',
            signal: fetchSignal ? AbortSignal.any([signal, fetchSignal]) : signal, exactRevision: revision,
            speculative: true,
            onBytes: (bytes) => { this.warmupStats.warmupBytesDownloaded += bytes; },
            onRevision: (_revision, etag) => {
              if (prepared.etag && prepared.etag !== etag) throw new Error('Warmup source changed');
              prepared.etag = etag;
            },
          });
          return response;
        };
        try {
          if (codec === 'alac') {
            const ready = await this.remoteAlac.warmup(metadataKey + '::' + revision, fetch, signal, () => {
              this.warmupStats.warmupMemoryCapViolations++;
            });
            if (ready) prepared.codec = 'alac';
          } else if (meta.fileSizeBytes && meta.fileSizeBytes >= 42) {
            const flacKey = 'remote::' + metadataKey + '::' + revision;
            const plan = await this.resolveRemoteFlacPlan(meta.fileSizeBytes, flacKey, fetch, signal, true);
            if (prepared.etag && (plan.normalized || plan.verified) && hasCachedFlacStreamPlan(flacKey)) {
              prepared.codec = 'flac';
            }
          }
        } catch {
          signal.throwIfAborted();
        } finally {
          release();
        }
      }
    }
    signal.throwIfAborted();
    if (prepared.codec) prepared.metadata = true;
    if (prepared.metadata) this.preparedTrack = prepared;
  }

  private validateCachedAlac(
    host: StoredRememberedHost, token: string, trackId: string, signal: AbortSignal,
  ): Promise<UpstreamOpenResult> {
    const key = host.hostId + '::' + trackId;
    let work = this.inflightAlacValidation.get(key);
    if (!work || work.controller.signal.aborted) {
      const validation = new SharedMediaWork(async (sharedSignal) => {
        const result = await this.openPinnedUpstreamWithRetry({
          host, token, apiSubPath: '/stream/' + trackId, method: 'HEAD', signal: sharedSignal,
          correlationId: this.nextCorrelationId(),
        });
        result.upstream.resume();
        return result;
      });
      this.inflightAlacValidation.set(key, validation);
      void validation.promise.finally(() => {
        if (this.inflightAlacValidation.get(key) === validation) this.inflightAlacValidation.delete(key);
      }).catch(() => {});
      work = validation;
    }
    return work.wait(signal);
  }

  private async tryReadManagedRange<T>(params: {
    host: StoredRememberedHost;
    token: string;
    trackId: string;
    rangeHeader: string;
    correlationId: string;
    signal?: AbortSignal;
    expectedRevision?: string | null;
    deliver: (body: ReadableStream<Uint8Array>, readHeaders: http.IncomingHttpHeaders) => T;
  }): Promise<{ hit: T | null; denied?: UpstreamOpenResult }> {
    const { host, token, trackId, rangeHeader, correlationId, signal, deliver } = params;
    const key = this.managedRangeKey(host, token, trackId);
    if (!key || signal?.aborted || !this.remoteBuffer.mayReuse(key, rangeHeader)) return { hit: null };
    const epoch = this.remoteBuffer.generation;
    // Validate authorization and revision on the current transport before serving a hit.
    const validationSignal = signal ? AbortSignal.any([signal, this.managedReadAbort.signal]) : this.managedReadAbort.signal;
    const startedAt = Date.now();
    const transport = this.activeTransport ?? undefined;
    let fresh: UpstreamOpenResult;
    try {
      fresh = await this.openPinnedUpstreamWithRetry({
        host, token, apiSubPath: '/stream/' + trackId, method: 'HEAD', rangeHeader, correlationId,
        signal: validationSignal,
      });
    } catch (error) {
      if (mapNetworkErrorCode(error) === 'HOST_IDENTITY_MISMATCH') throw error;
      return { hit: null };
    }
    fresh.upstream.resume();
    this.recordStreamTrace({
      timestamp: new Date(startedAt).toISOString(),
      correlationId, hostId: host.hostId, trackId, transport,
      kind: 'cache-validation', method: 'HEAD', rangeHeader,
      statusCode: fresh.status, contentType: null,
      errorCode: null,
      detail: null, bytesDelivered: 0, durationMs: Date.now() - startedAt,
    });
    if (fresh.status === 401 || fresh.status === 403) return { hit: null, denied: fresh };
    if (fresh.status === 404 || fresh.status === 416) this.clearManagedBuffer();
    if (epoch !== this.remoteBuffer.generation || validationSignal.aborted ||
        this.managedRangeKey(host, token, trackId) !== key) return { hit: null };
    const range = validateCacheableAudioRange(fresh.status, fresh.upstream.headers, rangeHeader);
    if (!range || (params.expectedRevision && range.revision !== params.expectedRevision)) {
      this.clearManagedBuffer();
      return { hit: null };
    }
    const body = this.remoteBuffer.read(key, range, validationSignal);
    return { hit: body ? deliver(body, fresh.upstream.headers) : null };
  }

  private async fetchRemoteByteRange(params: {
    host: StoredRememberedHost;
    token: string;
    trackId: string;
    start: number;
    end: number;
    kind: ClientStreamTraceEntry['kind'];
    signal?: AbortSignal;
    exactRevision?: string;
    speculative?: boolean;
    onRevision?: (revision: string, etag: string) => void;
    onBytes?: (bytes: number) => void;
  }): Promise<RemoteByteFetchResult> {
    const startedAtMs = Date.now();
    const correlationId = this.nextCorrelationId();
    const rangeHeader = `bytes=${params.start}-${params.end}`;
    const opened = await this.openPinnedUpstreamWithRetry({
      host: params.host,
      token: params.token,
      apiSubPath: `/stream/${params.trackId}`,
      method: 'GET',
      rangeHeader,
      correlationId,
      signal: params.signal,
      disarmTimeoutAfterHeaders: false,
      speculative: params.speculative,
    });

    if (opened.status >= 400) {
      const mappedErr = classifyRemoteHttpFailure(opened.status, opened.errorApiCode);
      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: params.host.hostId,
        trackId: params.trackId,
        kind: params.kind,
        speculative: params.speculative,
        method: 'GET',
        rangeHeader,
        statusCode: opened.status,
        contentType: null,
        errorCode: mappedErr,
        detail: opened.errorBodyText ?? `HTTP ${opened.status}`,
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs,
      });
      throw new RemoteHttpStatusError(opened.status, mappedErr, opened.errorBodyText ?? `HTTP ${opened.status}`);
    }

    const contentType =
      typeof opened.upstream.headers['content-type'] === 'string'
        ? opened.upstream.headers['content-type']
        : undefined;
    if (!isAudioOrMediaContentType(contentType)) {
      opened.upstream.destroy();
      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: params.host.hostId,
        trackId: params.trackId,
        kind: params.kind,
        speculative: params.speculative,
        method: 'GET',
        rangeHeader,
        statusCode: opened.status,
        contentType: contentType ?? null,
        errorCode: 'ERR_REMOTE_RESPONSE_INVALID',
        detail: `Unexpected non-audio Content-Type: ${contentType ?? 'missing'}`,
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs,
      });
      throw new RemoteHttpStatusError(
        502,
        'ERR_REMOTE_RESPONSE_INVALID',
        `Unexpected remote Content-Type: ${contentType ?? 'missing'}`,
      );
    }

    const totalFromRange = parseTotalSizeFromContentRange(
      typeof opened.upstream.headers['content-range'] === 'string'
        ? opened.upstream.headers['content-range']
        : undefined,
    );
    const totalFromLength =
      opened.status === 200 && typeof opened.upstream.headers['content-length'] === 'string'
        ? Number(opened.upstream.headers['content-length'])
        : null;
    const span = describeDirectAudioSpan(opened.status, opened.upstream.headers);
    const exact = span && opened.status === 206 && span.start === params.start &&
      span.end === Math.min(span.total - 1, params.end);
    const requireExact = Boolean(params.exactRevision || params.onRevision || params.speculative);
    if (requireExact && (!exact || (params.exactRevision && span.revision !== params.exactRevision))) {
      opened.upstream.destroy();
      throw new RemoteHttpStatusError(502, 'ERR_REMOTE_RESPONSE_INVALID', 'Remote probe response revision or range did not match.');
    }
    try {
      if (exact) params.onRevision?.(span.revision, span.etag);
    } catch (error) {
      opened.upstream.destroy();
      throw error;
    }
    const buffer = await readUpstreamBinary(opened.upstream, params.signal, params.end - params.start + 1, params.onBytes);
    if (exact && buffer.length !== span.end - span.start + 1) {
      throw new RemoteHttpStatusError(502, 'ERR_REMOTE_RESPONSE_INVALID', 'Remote range response body length did not match.');
    }

    this.recordStreamTrace({
      timestamp: new Date(startedAtMs).toISOString(),
      correlationId,
      hostId: params.host.hostId,
      trackId: params.trackId,
      kind: params.kind,
      speculative: params.speculative,
      method: 'GET',
      rangeHeader,
      statusCode: opened.status,
      contentType: contentType ?? null,
      errorCode: null,
      detail: null,
      bytesDelivered: buffer.length,
      durationMs: Date.now() - startedAtMs,
    });

    return {
      status: opened.status,
      totalSize:
        totalFromRange ??
        (totalFromLength !== null && Number.isSafeInteger(totalFromLength) ? totalFromLength : null),
      buffer,
      revision: exact ? span.revision : undefined,
      etag: exact ? span.etag : undefined,
    };
  }

  /**
   * Restricted internal media source adapter for `lossless-media://remote-track/<hostId>/<trackId>`.
   * Never proxies arbitrary URLs; requires an actively connected, TLS-pinned Host matching `hostId`.
   */
  async resolveRemoteTrackMediaResponse(request: Request): Promise<Response> {
    const originHeader = request.headers.get('origin');
    if (!isAllowedMediaCorsOrigin(originHeader)) {
      return new Response('Forbidden: Disallowed CORS origin.', { status: 403 });
    }
    const corsHeaders = buildMediaCorsHeaders(originHeader);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    const parsed = parseRemoteTrackMediaUrl(request.url);
    if (!parsed) {
      return new Response('Forbidden: Invalid remote track URL.', {
        status: 403,
        headers: corsHeaders,
      });
    }

    const host = this.activeHost;
    const token = this.activeToken;
    if (!host || !token || host.hostId !== parsed.hostId) {
      return new Response('Forbidden: Target remote Host is not connected.', {
        status: 403,
        headers: corsHeaders,
      });
    }

    this.foregroundStartups++;
    this.cancelWarmup();
    const startupSignal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
    let released = false;
    const started = () => {
      if (released) return;
      released = true;
      startupSignal.removeEventListener('abort', started);
      this.foregroundStartups--;
      this.drainArtworkQueue();
    };
    if (startupSignal.aborted) started();
    else startupSignal.addEventListener('abort', started, { once: true });
    try {
      const response = await this.resolveRemoteAudio(request, host, token, parsed.trackId, corsHeaders);
      if (!response.body || !response.ok) {
        started();
        return response;
      }
      return observeAudioStartup(response, started);
    } catch (error) {
      started();
      throw error;
    }
  }

  private async resolveRemoteAudio(
    request: Request, host: StoredRememberedHost, token: string, trackId: string, corsHeaders: Record<string, string>,
  ): Promise<Response> {
    const generation = this.smartManager.getConnectionGeneration();
    const mediaSignal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
    const meta = await this.getRemoteTrackMeta(host, token, trackId, request.signal);
    if (request.signal.aborted || generation !== this.smartManager.getConnectionGeneration() ||
        this.activeHost?.hostId !== host.hostId || this.activeToken !== token) {
      return new Response(null, { status: 499, headers: corsHeaders });
    }
    const containerLower = meta?.container?.toLowerCase() ?? '';
    const codecLower = meta?.codec?.toLowerCase() ?? '';

    // 1. Range-backed Remote ALAC WASM decoding (streams seekable audio/wav without full-file download)
    const mayBeAlacOrMp4 =
      codecLower === 'alac' || containerLower === 'm4a' || containerLower === 'mp4';
    if (mayBeAlacOrMp4) {
      const correlationId = this.nextCorrelationId();
      const startedAtMs = Date.now();
      try {
        const metadataKey = host.hostId + '::' + trackId;
        let alacCacheKey = metadataKey + '::' + (meta?.sourceRevision ?? meta?.fileSizeBytes ?? 0);
        const prepared = this.preparedTrack;
        if (prepared?.hostId === host.hostId && prepared.trackId === trackId && prepared.expiresAt < Date.now()) {
          this.discardPreparedTrack();
        }
        const cached = this.remoteAlac.getCachedAlac(alacCacheKey);
        let live: ReturnType<typeof describeDirectAudioSpan> = null;
        if (cached) {
          const opened = await this.validateCachedAlac(host, token, trackId, request.signal);
          live = describeDirectAudioSpan(opened.status, opened.upstream.headers);
          const matches = live && cached.sourceIdentity && live.revision === cached.sourceIdentity.revision &&
            live.etag === cached.sourceIdentity.etag;
          if (!matches) {
            if (this.remoteAlac.getCachedAlac(alacCacheKey) === cached) {
              this.remoteAlac.invalidateTrack(host.hostId, trackId);
              if (this.preparedTrack?.hostId === host.hostId && this.preparedTrack.trackId === trackId) {
                this.discardPreparedTrack(true);
              }
              if (!live && this.remoteTrackMetaCache.get(metadataKey) === meta) {
                this.remoteTrackMetaCache.delete(metadataKey);
              }
            }
          }
          if (opened.status >= 400) {
            return new Response(opened.errorBodyText, { status: opened.status, headers: corsHeaders });
          }
          if (request.signal.aborted || generation !== this.smartManager.getConnectionGeneration() ||
              this.activeHost?.hostId !== host.hostId || this.activeToken !== token) {
            return new Response(null, { status: 499, headers: corsHeaders });
          }
          if (live && !matches) {
            alacCacheKey = metadataKey + '::' + live.revision;
            const currentMeta = this.remoteTrackMetaCache.get(metadataKey);
            if (meta && meta.sourceRevision !== live.revision && (!currentMeta || currentMeta === meta)) {
              this.cacheRemoteTrackDto(host.hostId, { ...meta, sourceRevision: live.revision, fileSizeBytes: live.total });
            }
          }
        }
        const rangeFetcher = (start: number, end: number, signal?: AbortSignal) =>
          this.fetchRemoteByteRange({
            host, token, trackId, start, end, kind: 'alac-probe', signal,
            exactRevision: live?.revision,
            onRevision: live ? (_revision, etag) => {
              if (etag !== live?.etag) throw new Error('Remote ALAC source ETag changed');
            } : undefined,
          });
        const entry = await this.remoteAlac.resolveEntry(
          alacCacheKey,
          rangeFetcher,
          mediaSignal,
        );
        if (entry.codec === 'alac') {
          if (live && (entry.sourceIdentity?.revision !== live.revision || entry.sourceIdentity?.etag !== live.etag)) {
            throw new RemoteHttpStatusError(409, 'ERR_REMOTE_RESPONSE_INVALID', 'Remote ALAC source changed during startup.');
          }
          this.claimPreparedTrack(host.hostId, trackId, entry.sourceIdentity?.revision, request.method);
          return await this.remoteAlac.createWavMediaResponse({
            entry,
            method: request.method,
            rangeHeader: request.headers.get('range'),
            corsHeaders,
            fetcher: (start, end, sig) =>
              this.fetchRemoteByteRange({
                host,
                token,
                trackId,
                start,
                end,
                kind: 'alac-decode',
                signal: sig,
              }),
            signal: mediaSignal,
            onWarmupConsumed: (bytes) => { this.warmupStats.warmupBytesConsumed += bytes; },
            onCompleted: (bytesDelivered, errorCode) => {
              const isBenignCancel = errorCode === 'CANCELLED' || errorCode === 'ABORTED';
              const recordedError = isBenignCancel ? null : errorCode;
              this.recordStreamTrace({
                timestamp: new Date(startedAtMs).toISOString(),
                correlationId,
                hostId: host.hostId,
                trackId,
                kind: 'alac-decode',
                method: request.method,
                rangeHeader: request.headers.get('range'),
                statusCode: recordedError ? 500 : request.headers.get('range') ? 206 : 200,
                contentType: 'audio/wav',
                errorCode: recordedError,
                detail: recordedError ? 'Remote ALAC WAV stream terminated early' : null,
                bytesDelivered,
                durationMs: Date.now() - startedAtMs,
              });
            },
          });
        }
      } catch (err) {
        if (err instanceof RemoteHttpStatusError) {
          return new Response(JSON.stringify({ code: err.errorCode, message: err.message }), {
            status: err.status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const netCode = mapNetworkErrorCode(err);
        if (netCode === 'HOST_IDENTITY_MISMATCH') {
          this.handleTerminalConnectionError(netCode, 'Host identity changed before media cache validation.');
        }
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind: 'alac-probe',
          method: request.method,
          rangeHeader: request.headers.get('range'),
          statusCode: null,
          contentType: null,
          errorCode: netCode,
          detail: err instanceof Error ? err.message : String(err),
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs,
        });
        return new Response(
          JSON.stringify({ code: netCode, message: err instanceof Error ? err.message : 'Remote ALAC probe failed' }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    this.claimPreparedTrack(host.hostId, trackId, meta?.sourceRevision, request.method);
    // 2. Remote FLAC compatibility: strip prepended ID3v2 / malformed PICTURE blocks virtually when needed
    const isFlac = codecLower === 'flac' || containerLower === 'flac';
    const hintedRevision = isFlac && meta?.sourceRevision &&
      meta.flacPlanHint?.normalized === false && meta.flacPlanHint.sourceRevision === meta.sourceRevision
      ? meta.sourceRevision : null;
    if (isFlac && !hintedRevision && meta?.fileSizeBytes && meta.fileSizeBytes >= 42) {
      const flacResult = await this.tryServeNormalizedRemoteFlac({
        host,
        token,
        trackId,
        fileSizeBytes: meta.fileSizeBytes,
        sourceRevision: meta.sourceRevision ?? null,
        request,
        corsHeaders,
      });
      if (flacResult) {
        return flacResult;
      }
    }

    // 3. Direct authenticated TLS-pinned Range proxy (WAV, clean FLAC, AAC, MP3, OGG, OPUS)
    return this.proxyPinnedHostStream({
      host,
      token,
      apiSubPath: `/stream/${trackId}`,
      trackId,
      kind: 'stream',
      request,
      corsHeaders,
      flacRevision: isFlac ? this.remoteTrackMetaCache.get(host.hostId + '::' + trackId)?.sourceRevision : null,
    });
  }

  private claimPreparedTrack(hostId: string, trackId: string, revision: string | null | undefined, method: string): void {
    const prepared = this.preparedTrack;
    if (!prepared || prepared.hostId !== hostId || prepared.trackId !== trackId ||
        prepared.revision !== revision || prepared.expiresAt < Date.now()) return;
    if (method === 'GET') prepared.claimed = true;
    if (prepared.metadata) {
      this.warmupStats.warmupMetadataHits++;
      prepared.metadata = false;
    }
  }

  private resolveRemoteFlacPlan(
    fileSizeBytes: number, cacheKey: string,
    fetch: (start: number, end: number, signal?: AbortSignal) => Promise<{ buffer: Buffer }>,
    signal: AbortSignal,
    speculative = false,
  ): Promise<FlacStreamPlan> {
    const probeSize = Math.min(fileSizeBytes, 32 * 1024);
    let prefix: Buffer | null = null;
    let releaseProbe: (() => void) | null = null;
    let attempted = false;
    return resolveFlacStreamPlanFromSource(cacheKey, {
      fileSize: fileSizeBytes,
      cacheIfRoom: speculative,
      readAt: async (offset, length, sharedSignal) => {
        const end = Math.min(fileSizeBytes - 1, offset + length - 1);
        if (end < offset) return Buffer.alloc(0);
        if (offset < probeSize && !attempted) {
          attempted = true;
          if (!speculative) releaseProbe = this.remoteBuffer.reserveTemporary(3 * probeSize);
          if (speculative || releaseProbe) prefix = (await fetch(0, probeSize - 1, sharedSignal)).buffer;
        }
        if (prefix && offset < prefix.length) {
          const covered = prefix.subarray(offset, end + 1);
          if (end < prefix.length) return covered;
          const tail = await fetch(prefix.length, end, sharedSignal);
          return Buffer.concat([covered, tail.buffer]);
        }
        return (await fetch(offset, end, sharedSignal)).buffer;
      },
      release: () => { prefix = null; releaseProbe?.(); },
    }, signal);
  }

  private async tryServeNormalizedRemoteFlac(params: {
    host: StoredRememberedHost;
    token: string;
    trackId: string;
    fileSizeBytes: number;
    sourceRevision?: string | null;
    retried?: boolean;
    request: Request;
    corsHeaders: Record<string, string>;
  }): Promise<Response | null> {
    const { host, token, trackId, fileSizeBytes, sourceRevision, request, corsHeaders } = params;
    const cacheKey = `remote::${host.hostId}::${trackId}::${sourceRevision ?? fileSizeBytes}`;
    try {
      let revision = sourceRevision ?? undefined;
      let etag: string | undefined;
      let changed: string | undefined;
      const retryAtRevision = (liveRevision: string): Promise<Response | null> | null => {
        if (params.retried || !/^\d{1,16}:\d{1,16}$/.test(liveRevision)) return null;
        const size = Number(liveRevision.split(':')[0]);
        if (!Number.isSafeInteger(size) || size < 42) return null;
        const cached = this.remoteTrackMetaCache.get(host.hostId + '::' + trackId);
        if (cached && cached.sourceRevision === sourceRevision) {
          this.cacheRemoteTrackDto(host.hostId, {
            ...cached, fileSizeBytes: size, sourceRevision: liveRevision, flacPlanHint: undefined,
          });
        }
        return this.tryServeNormalizedRemoteFlac({ ...params, fileSizeBytes: size, sourceRevision: liveRevision, retried: true });
      };
      const plan = await this.resolveRemoteFlacPlan(fileSizeBytes, cacheKey,
        (start, end, signal) => this.fetchRemoteByteRange({
          host, token, trackId, start, end, kind: 'flac-sanitize', signal,
          onRevision: (observed, currentEtag) => {
            if (revision && revision !== observed) {
              changed = observed;
              throw new Error('Remote FLAC source changed during metadata preparation');
            }
            if (etag && etag !== currentEtag) throw new Error('Remote FLAC ETag changed during metadata preparation');
            revision = observed;
            etag = currentEtag;
          },
        }), request.signal);
      if (changed) return retryAtRevision(changed);

      if (!plan.normalized) {
        return null; // Healthy FLAC -> stream directly untouched
      }

      const rangeResult = parseByteRangeHeader(request.headers.get('range'), plan.virtualFileSize);
      if (!rangeResult.ok) {
        return new Response(null, {
          status: 416,
          headers: {
            ...corsHeaders,
            'Content-Range': `bytes */${plan.virtualFileSize}`,
            'Accept-Ranges': 'bytes',
          },
        });
      }

      const { start, end, isPartial } = rangeResult;
      const contentLength = end - start + 1;
      const outHeaders: Record<string, string> = {
        ...corsHeaders,
        'Content-Type': 'audio/flac',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(contentLength),
        'Cache-Control': 'no-store',
        'X-DoReMi-Transfer-Mode': 'remote-flac-normalized',
      };
      if (isPartial) {
        outHeaders['Content-Range'] = `bytes ${start}-${end}/${plan.virtualFileSize}`;
      }

      const headerLen = plan.headerBuffer.length;
      if (request.method === 'HEAD' || end < headerLen) {
        const opened = await this.openPinnedUpstreamWithRetry({
          host, token, apiSubPath: '/stream/' + trackId, method: 'HEAD',
          correlationId: this.nextCorrelationId(), signal: request.signal,
        });
        opened.upstream.resume();
        if (opened.status >= 400) {
          return new Response(opened.errorBodyText, { status: opened.status, headers: corsHeaders });
        }
        const live = describeDirectAudioSpan(opened.status, opened.upstream.headers);
        if (live && revision && live.revision !== revision) return retryAtRevision(live.revision);
        if (!live || (etag && etag !== live.etag)) return null;
        const bytes = request.method === 'HEAD' ? null : Uint8Array.from(plan.headerBuffer.subarray(start, end + 1));
        return new Response(bytes, { status: isPartial ? 206 : 200, headers: outHeaders });
      }

      const headerSlice =
        start < headerLen ? Uint8Array.from(plan.headerBuffer.subarray(start, headerLen)) : null;
      const diskStart = start >= headerLen ? plan.diskAudioOffset + (start - headerLen) : plan.diskAudioOffset;
      const diskEnd = plan.diskAudioOffset + (end - headerLen);
      const correlationId = this.nextCorrelationId();
      const startedAtMs = Date.now();

      const opened = await this.openPinnedUpstreamWithRetry({
        host,
        token,
        apiSubPath: `/stream/${trackId}`,
        method: 'GET',
        rangeHeader: `bytes=${diskStart}-${diskEnd}`,
        correlationId,
        signal: request.signal,
        disarmTimeoutAfterHeaders: true,
      });

      if (opened.status >= 400) {
        const mapped = classifyRemoteHttpFailure(opened.status, opened.errorApiCode);
        return new Response(
          JSON.stringify({ code: mapped, message: opened.errorBodyText ?? `HTTP ${opened.status}` }),
          { status: opened.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (revision) {
        const span = describeDirectAudioSpan(opened.status, opened.upstream.headers);
        if (!span || span.revision !== revision || (etag && span.etag !== etag)
            || span.start !== diskStart || span.end !== diskEnd) {
          opened.upstream.destroy();
          return span && span.revision !== revision ? retryAtRevision(span.revision) : null;
        }
      }
      const isRemoteHttps = this.activeTransport === 'remote-https';
      const trackBitrate = this.remoteTrackMetaCache.get(host.hostId + '::' + trackId)?.bitrateBps ?? null;
      const adaptiveBufferBytes = isRemoteHttps
        ? this.remoteBuffer.computeAdaptiveBufferTargetBytes(trackBitrate, 'remote-https')
        : 0;
      const body = createUpstreamWebStream({
        upstream: opened.upstream,
        prefixChunk: headerSlice,
        signal: request.signal,
        bufferTargetBytes: adaptiveBufferBytes,
        maxConsecutiveRecoveries: isRemoteHttps ? 5 : 1,
        maxTotalRecoveries: isRemoteHttps ? 20 : 1,
        onComplete: (bytesDelivered, streamErr) => {
          this.recordStreamTrace({
            timestamp: new Date(startedAtMs).toISOString(),
            correlationId,
            hostId: host.hostId,
            trackId,
            kind: 'flac-sanitize',
            method: request.method,
            rangeHeader: request.headers.get('range'),
            statusCode: isPartial ? 206 : 200,
            contentType: 'audio/flac',
            errorCode: streamErr,
            detail: streamErr,
            bytesDelivered,
            durationMs: Date.now() - startedAtMs,
          });
        },
      });

      return new Response(body, { status: isPartial ? 206 : 200, headers: outHeaders });
    } catch {
      return null;
    }
  }

  /**
   * Restricted internal media adapter for `lossless-media://remote-artwork/<hostId>/<trackId>`.
   * Uses a bounded concurrency queue (`<= 4` in-flight) so scrolling large libraries never starves audio streams.
   */
  async resolveRemoteArtworkMediaResponse(request: Request): Promise<Response> {
    const originHeader = request.headers.get('origin');
    if (!isAllowedMediaCorsOrigin(originHeader)) {
      return new Response('Forbidden: Disallowed CORS origin.', { status: 403 });
    }
    const corsHeaders = buildMediaCorsHeaders(originHeader);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    const parsed = parseRemoteArtworkMediaUrl(request.url);
    if (!parsed) {
      return new Response('Forbidden: Invalid remote artwork URL.', {
        status: 403,
        headers: corsHeaders,
      });
    }

    if (!this.activeHost || !this.activeToken || this.activeHost.hostId !== parsed.hostId) {
      return new Response('Forbidden: Target remote Host is not connected.', {
        status: 403,
        headers: corsHeaders,
      });
    }

    const host = this.activeHost;
    const token = this.activeToken;
    const { trackId, size } = parsed;
    this.artworkStats.artworkRequestsTotal++;
    try {
      if (this.shuttingDown) throw new Error('Client is shutting down');
      if (request.method === 'GET' && !request.headers.has('range')) {
        const response = await this.loadArtwork(host, token, trackId, size, corsHeaders, request.signal);
        if (response) return response;
      }
      // Additional callers stream their own response when the shared fetch cannot be buffered.
      const signal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
      const release = await this.acquireArtworkSlot(signal);
      try {
        signal.throwIfAborted();
        if (this.activeToken !== token || this.activeHost?.hostId !== host.hostId) throw new Error('Artwork session changed');
        const response = await this.proxyPinnedHostStream({
          host, token, apiSubPath: '/library/tracks/' + trackId + '/artwork?size=' + size,
          trackId, kind: 'artwork', request: new Request(request, { signal }), corsHeaders, onBodyDone: release,
        });
        if (!response.ok || !response.body) release();
        return response;
      } catch (error) {
        release();
        throw error;
      }
    } catch {
      return new Response('Artwork request aborted.', { status: 499, headers: corsHeaders });
    }
  }

  private async loadArtwork(
    host: StoredRememberedHost, token: string, trackId: string, size: 'thumb' | 'full',
    corsHeaders: Record<string, string>, signal: AbortSignal,
  ): Promise<Response | null> {
    signal.throwIfAborted();
    const session = this.mediaSessionAbort.signal;
    const key = this.artworkScope(host, token, trackId, size);
    let group = this.inflightArtwork.get(key);
    if (!group || group.work.controller.signal.aborted) {
      const work = new SharedMediaWork<ArtworkResult>(async (sharedSignal) => {
        const upstreamSignal = AbortSignal.any([session, sharedSignal]);
        const releaseSlot = await this.acquireArtworkSlot(upstreamSignal);
        let unbind = () => {};
        let bodyDone = false;
        const finish = () => {
          bodyDone = true;
          unbind();
          releaseSlot();
        };
        try {
          upstreamSignal.throwIfAborted();
          const response = await this.proxyPinnedHostStream({
            host, token, apiSubPath: '/library/tracks/' + trackId + '/artwork?size=' + size,
            trackId, kind: 'artwork', corsHeaders: {}, onBodyDone: finish,
            request: new Request('lossless-media://remote-artwork/' + host.hostId + '/' + trackId, {
              signal: upstreamSignal,
            }),
          });
          if (!response.ok || !response.body) finish();
          const declared = response.headers.get('content-length');
          const length = declared && /^\d+$/.test(declared) ? Number(declared) : 0;
          const releaseBytes = response.status === 200 && response.body &&
              length > 0 && length <= MAX_ARTWORK_ENTRY_BYTES
            ? this.remoteBuffer.reserveTemporary(2 * length) : null;
          if (!releaseBytes) {
            const result = {
              response, claimed: false,
              bindConsumer: (consumer: AbortSignal) => {
                if (bodyDone) return;
                const abort = () => work.controller.abort();
                if (consumer.aborted) abort();
                else {
                  consumer.addEventListener('abort', abort, { once: true });
                  unbind = () => consumer.removeEventListener('abort', abort);
                }
              },
            };
            created.dispose = () => {
              if (!result.claimed) void response.body?.cancel().catch(() => {});
            };
            return result;
          }
          try {
            const blob = await readBoundedArtwork(response, upstreamSignal, length);
            upstreamSignal.throwIfAborted();
            created.dispose = releaseBytes;
            return { blob, headers: response.headers, delivered: false };
          } catch (error) {
            releaseBytes();
            throw error;
          }
        } catch (error) {
          finish();
          throw error;
        }
      });
      const created: ArtworkWork = { work, consumers: 0 };
      group = created;
      this.inflightArtwork.set(key, created);
      void work.promise.finally(() => {
        if (this.inflightArtwork.get(key) === created) this.inflightArtwork.delete(key);
        if (!created.consumers) created.dispose?.();
      }).catch(() => {});
    }
    const active = group;
    active.consumers++;
    let handedOff = false;
    const done = () => {
      if (--active.consumers === 0) active.dispose?.();
    };
    try {
      const result = await active.work.wait(signal);
      if ('response' in result) {
        if (result.claimed) return null;
        if (result.response.ok) session.throwIfAborted();
        result.claimed = true;
        result.bindConsumer(signal);
        const headers = new Headers(result.response.headers);
        for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);
        return new Response(result.response.body, { status: result.response.status, headers });
      }
      const consumer = AbortSignal.any([session, signal, active.work.controller.signal]);
      consumer.throwIfAborted();
      const headers = new Headers(result.headers);
      for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);
      const response = new Response(streamBufferedArtwork(result.blob, consumer, done), { status: 200, headers });
      handedOff = true;
      if (result.delivered) {
        this.artworkStats.artworkBytesSaved += result.blob.size;
        this.artworkStats.artworkInflightDedupHits++;
      }
      result.delivered = true;
      return response;
    } finally {
      if (!handedOff) done();
    }
  }

  private async proxyPinnedHostStream(params: {
    host: StoredRememberedHost;
    token: string;
    apiSubPath: string;
    trackId: string;
    kind: ClientStreamTraceEntry['kind'];
    request: Request;
    corsHeaders: Record<string, string>;
    flacRevision?: string | null;
    onBodyDone?: () => void;
  }): Promise<Response> {
    const { host, token, apiSubPath, trackId, kind, request, corsHeaders } = params;
    const range = request.headers.get('range');
    const startedAtMs = Date.now();
    const traceStart = performance.now();
    const transport = this.activeTransport ?? undefined;
    const correlationId = this.nextCorrelationId();
    const key = kind === 'stream' && range && request.method === 'GET'
      ? this.managedRangeKey(host, token, trackId) : null;
    const epoch = this.remoteBuffer.generation;

    try {
      const reused = key && range ? await this.tryReadManagedRange({
        host, token, trackId, rangeHeader: range, correlationId, signal: request.signal,
        expectedRevision: params.flacRevision,
        deliver: (body, headers) => new Response(body, {
          status: 206, headers: buildProxyMediaHeaders(corsHeaders, headers, correlationId),
        }),
      }) : null;
      if (reused?.hit) return reused.hit;
      const networkStart = performance.now();
      const opened = reused?.denied ?? await this.openPinnedUpstreamWithRetry({
        host,
        token,
        apiSubPath,
        method: request.method,
        rangeHeader: range,
        correlationId,
        signal: request.signal,
        disarmTimeoutAfterHeaders: kind === 'stream',
      });

      const { upstream, status, errorBodyText, errorApiCode } = opened;
      const headersMs = Date.now() - startedAtMs;
      const upstreamContentType =
        typeof upstream.headers['content-type'] === 'string'
          ? upstream.headers['content-type']
          : undefined;

      if (status >= 400) {
        const mappedError = classifyRemoteHttpFailure(status, errorApiCode);
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: request.method,
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: mappedError,
          detail: errorBodyText ?? `HTTP ${status}`,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs,
        });
        return new Response(
          errorBodyText || JSON.stringify({ code: errorApiCode || mappedError, message: `HTTP ${status}` }),
          {
            status,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json; charset=utf-8',
            },
          },
        );
      }

      if (kind === 'stream' && !isAudioOrMediaContentType(upstreamContentType)) {
        upstream.destroy();
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: request.method,
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: 'ERR_REMOTE_RESPONSE_INVALID',
          detail: `Blocked non-audio Content-Type on stream: ${upstreamContentType ?? 'missing'}`,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs,
        });
        return new Response(
          JSON.stringify({
            code: 'ERR_REMOTE_RESPONSE_INVALID',
            message: `Invalid upstream Content-Type for audio stream: ${upstreamContentType ?? 'missing'}`,
          }),
          {
            status: 502,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json; charset=utf-8',
            },
          },
        );
      }

      if (params.flacRevision) {
        const live = describeDirectAudioSpan(status, upstream.headers);
        if (live && live.revision !== params.flacRevision) {
          upstream.destroy();
          const cachedMeta = this.remoteTrackMetaCache.get(host.hostId + '::' + trackId);
          if (cachedMeta?.sourceRevision === params.flacRevision) {
            this.cacheRemoteTrackDto(host.hostId, {
              ...cachedMeta, fileSizeBytes: live.total, sourceRevision: live.revision, flacPlanHint: undefined,
            });
          }
          const fallback = await this.tryServeNormalizedRemoteFlac({
            host, token, trackId, fileSizeBytes: live.total, sourceRevision: live.revision, request, corsHeaders,
          });
          return fallback ?? this.proxyPinnedHostStream({ ...params, flacRevision: null });
        }
      }

      const outHeaders = buildProxyMediaHeaders(corsHeaders, upstream.headers, correlationId);
      if (kind === 'artwork') outHeaders.set('Cache-Control', 'no-store');

      if (request.method === 'HEAD') {
        upstream.resume();
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: 'HEAD',
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: null,
          detail: null,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs,
        });
        return new Response(null, { status, headers: outHeaders });
      }

      const cacheable = range ? validateCacheableAudioRange(status, upstream.headers, range) : null;
      const capture = key && cacheable && this.remoteBuffer.generation === epoch
        && this.managedRangeKey(host, token, trackId) === key
        ? this.remoteBuffer.capture(key, cacheable, request.signal) : null;
      const sampleEpoch = this.remoteBuffer.generation;
      let firstByteMs: number | null = null;
      const generation = this.smartManager.getConnectionGeneration();
      const span = kind === 'stream' && transport === 'remote-https'
        ? describeDirectAudioSpan(status, upstream.headers) : null;
      const trackBitrate = span
        ? (this.remoteTrackMetaCache.get(host.hostId + '::' + trackId)?.bitrateBps ?? null)
        : null;
      const adaptiveBufferBytes = span
        ? this.remoteBuffer.computeAdaptiveBufferTargetBytes(trackBitrate, 'remote-https')
        : 0;
      let recovered = false;
      const webBody = createUpstreamWebStream({
        upstream,
        signal: request.signal,
        measureBackpressure: span !== null,
        expectedBytes: span ? span.end - span.start + 1 : undefined,
        bufferTargetBytes: adaptiveBufferBytes,
        maxConsecutiveRecoveries: span ? 5 : 1,
        maxTotalRecoveries: span ? 20 : 1,
        recover: span ? async (delivered, signal) => {
          const start = span.start + delivered;
          const canRecover = () => {
            const context = this.playbackContext;
            return generation === this.smartManager.getConnectionGeneration() &&
              (!context || (context.state === 'active' && context.trackId === trackId && context.hostId === host.hostId));
          };
          if (start > span.end || !canRecover()) return null;
          const deadline = new AbortController();
          this.pendingBodyRecoveries.add(deadline);
          this.cancelWarmup();
          const timer = setTimeout(() => deadline.abort(), 4_000);
          try {
            const reply = await this.openPinnedUpstreamWithRetry({
              host, token, apiSubPath, method: 'GET', rangeHeader: `bytes=${start}-${span.end}`,
              correlationId, signal: AbortSignal.any([signal, deadline.signal]),
              disarmTimeoutAfterHeaders: true, recovery: true,
            });
            const next = describeDirectAudioSpan(reply.status, reply.upstream.headers);
            if (reply.status !== 206 || !next || next.start !== start || next.end !== span.end ||
                next.total !== span.total || next.etag !== span.etag || next.revision !== span.revision ||
                reply.upstream.headers['content-type'] !== upstreamContentType ||
                !canRecover() || signal.aborted) {
              reply.upstream.destroy();
              return null;
            }
            recovered = true;
            return reply.upstream;
          } finally {
            clearTimeout(timer);
            this.pendingBodyRecoveries.delete(deadline);
          }
        } : undefined,
        onChunk: (chunk) => {
          firstByteMs ??= performance.now() - networkStart;
          capture?.append(chunk);
        },
        onComplete: (bytesDelivered, streamErrCode, complete, backpressureMs) => {
          params.onBodyDone?.();
          capture?.finish(complete);
          if (span && !recovered && complete && firstByteMs !== null && backpressureMs <= 5
              && bytesDelivered === span.end - span.start + 1
              && sampleEpoch === this.remoteBuffer.generation) {
            const bitrate = this.remoteTrackMetaCache.get(host.hostId + '::' + trackId)?.bitrateBps ?? null;
            this.remoteBuffer.observeNetwork(bytesDelivered, performance.now() - networkStart, firstByteMs, bitrate);
          }
          this.recordStreamTrace({
            timestamp: new Date(startedAtMs).toISOString(),
            correlationId,
            hostId: host.hostId,
            trackId,
            kind,
            method: request.method,
            rangeHeader: range,
            statusCode: status,
            contentType: upstreamContentType ?? null,
            errorCode: streamErrCode,
            detail: streamErrCode ? 'Upstream stream interrupted before completion' : null,
            bytesDelivered,
            durationMs: Date.now() - startedAtMs,
            headersMs,
            firstByteMs: firstByteMs === null ? null : Math.round(networkStart - traceStart + firstByteMs),
            recovered,
            transport,
          });
        },
      });

      return new Response(webBody, { status, headers: outHeaders });
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      if (code === 'HOST_IDENTITY_MISMATCH') {
        this.destroyScopedAgents({ hostId: host.hostId });
      }
      const isTimeout =
        (err instanceof Error && err.message.toLowerCase().includes('timed out')) ||
        (err as { code?: string } | null)?.code === 'ETIMEDOUT';
      const traceErrCode =
        code === 'HOST_IDENTITY_MISMATCH'
          ? 'HOST_IDENTITY_MISMATCH'
          : isTimeout
            ? 'ERR_REMOTE_NETWORK_TIMEOUT'
            : 'ERR_REMOTE_STREAM_INTERRUPTED';

      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: host.hostId,
        trackId,
        kind,
        method: request.method,
        rangeHeader: range,
        statusCode: null,
        contentType: null,
        errorCode: traceErrCode,
        detail: err instanceof Error ? err.message : String(err),
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs,
      });

      if (code === 'HOST_IDENTITY_MISMATCH') {
        this.handleTerminalConnectionError(
          'HOST_IDENTITY_MISMATCH',
          'Chứng chỉ Host không khớp với vân tay đã ghim.',
        );
        return new Response('Forbidden: Host identity mismatch.', {
          status: 403,
          headers: corsHeaders,
        });
      }
      return new Response(
        JSON.stringify({
          code: traceErrCode,
          message: err instanceof Error ? err.message : 'Remote Host stream failed.',
        }),
        {
          status: isTimeout ? 504 : 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
        },
      );
    }
  }

  private async requestActiveHostWithRecovery<T>(apiPath: string, expectedHostId?: string): Promise<T> {
    if (!this.activeHost || !this.activeToken || (expectedHostId && this.activeHost.hostId !== expectedHostId)) {
      throw new ConnectClientRequestError(
        'HOST_UNAVAILABLE',
        'Chưa kết nối tới máy Host nào.',
      );
    }

    const host = this.activeHost;
    const token = this.activeToken;
    const useRemoteHttps =
      this.activeTransport === 'remote-https' && this.activeRemoteDescriptor !== null;
    const remoteDesc = this.activeRemoteDescriptor;
    const generation = this.smartManager.getConnectionGeneration();
    const stillCurrent = () => this.activeHost?.hostId === host.hostId && this.activeToken === token &&
      this.smartManager.getConnectionGeneration() === generation;

    const usedTransport: ConnectTransportMode = useRemoteHttps ? 'remote-https' : 'lan-direct';
    let attempt = 0;
    while (true) {
      try {
        const result =
          useRemoteHttps && remoteDesc
            ? await this.publicHttpsJsonRequest<T>({
                descriptor: remoteDesc,
                method: 'GET',
                apiPath,
                bearerToken: token,
              })
            : await this.pinnedJsonRequest<T>({
                hostId: host.hostId,
                address: host.lastAddress,
                port: host.port,
                pinnedFingerprint: host.pinnedFingerprint,
                method: 'GET',
                apiPath,
                bearerToken: token,
              });
        if (!stillCurrent()) throw new ConnectClientRequestError('CONNECTION_FAILED', 'Kết nối đã thay đổi.');
        this.smartManager.recordTransportSuccess(usedTransport);
        if (this.status !== 'connected') {
          this.status = 'connected';
          this.reconnectAttempt = 0;
          this.lastError = null;
          this.lastErrorCode = null;
          this.emitSnapshot();
        }
        return result;
      } catch (err) {
        if (!stillCurrent()) throw new ConnectClientRequestError('CONNECTION_FAILED', 'Kết nối đã thay đổi.');
        const code = mapNetworkErrorCode(err);
        if (!isRetryableErrorCode(code) || attempt >= MAX_RECOVERY_ATTEMPTS) {
          const errMsg = err instanceof Error ? err.message : String(err);
          void this.smartManager.reportTransportFailure({
            hostId: host.hostId,
            transport: usedTransport,
            errorCode: code,
            message: errMsg,
            immediate: true,
          });
          throw err;
        }
        attempt += 1;
        this.status = 'reconnecting';
        this.reconnectAttempt = attempt;
        this.lastErrorCode = code;
        this.lastError = `Mất kết nối tạm thời, đang thử khôi phục (${attempt}/${MAX_RECOVERY_ATTEMPTS})...`;
        this.emitSnapshot();
        const backoffMs = 400 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
        if (!stillCurrent()) {
          throw new ConnectClientRequestError('CONNECTION_FAILED', 'Đã ngắt kết nối.');
        }
      }
    }
  }

  private handleTerminalConnectionError(code: ConnectErrorCode, message: string): void {
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    const hostId = this.activeHost?.hostId ?? this.smartManager.getIntendedHostId();
    const transport: ConnectTransportMode = this.activeTransport ?? 'lan-direct';
    if (hostId) {
      void this.smartManager.reportTransportFailure({
        hostId,
        transport,
        errorCode: code,
        message,
        immediate: true,
      });
      return;
    }
    this.status = 'error';
    this.lastErrorCode = code;
    this.lastError = message;
    this.emitSnapshot();
  }

  private emitSnapshot(): void {
    if (this.stateListeners.size === 0) {
      return;
    }
    const snap = this.getSnapshot();
    for (const listener of this.stateListeners) {
      listener(snap);
    }
  }

  private inspectTlsPeerFingerprint(
    address: string,
    port: number,
  ): Promise<{ fingerprintSha256: string; shortFingerprint: string }> {
    return new Promise((resolve, reject) => {
      const socket = tls.connect({
        host: address,
        port,
        rejectUnauthorized: false, // Strictly used ONLY to read leaf certificate SPKI during explicit probe before pinning
        timeout: CLIENT_REQUEST_TIMEOUT_MS,
      });

      const cleanup = () => {
        socket.removeAllListeners();
        socket.destroy();
      };

      socket.once('secureConnect', () => {
        const fp = getPeerCertSpkiSha256(socket);
        cleanup();
        if (!fp) {
          reject(new ConnectClientRequestError('CONNECTION_FAILED', 'Host did not present a TLS certificate.'));
          return;
        }
        resolve(fp);
      });

      socket.once('timeout', () => {
        cleanup();
        reject(new ConnectClientRequestError('HOST_UNAVAILABLE', 'TLS probe timed out.'));
      });

      socket.once('error', (err) => {
        cleanup();
        reject(err);
      });
    });
  }

  private openPinnedHttpsRequest(params: {
    hostId?: string;
    address: string;
    port: number;
    pinnedFingerprint: string;
    method: string;
    apiPath: string;
    headers?: Record<string, string>;
    bodyBuffer?: Buffer;
    signal?: AbortSignal;
    disarmTimeoutAfterHeaders?: boolean;
    timeoutMs?: number;
  }): Promise<http.IncomingMessage> {
    const normalizedPinned = normalizeFullFingerprint(params.pinnedFingerprint);
    if (!normalizedPinned) {
      return Promise.reject(
        new ConnectClientRequestError(
          'HOST_IDENTITY_MISMATCH',
          'Pinned Host TLS certificate fingerprint is invalid.',
        ),
      );
    }
    const expectedPinnedNorm: string = normalizedPinned;
    const scopedAgent = params.hostId
      ? this.getScopedLanAgent(params.hostId, params.address, params.port, expectedPinnedNorm)
      : false;

    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err: Error) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      const req = https.request(
        {
          host: params.address,
          port: params.port,
          path: `${CONNECT_API_PREFIX}${params.apiPath}`,
          method: params.method,
          headers: params.headers,
          rejectUnauthorized: false, // Verification is strictly enforced via pinned SPKI SHA-256 on fresh & reused sockets before any bytes are sent
          agent: scopedAgent,
          timeout: params.timeoutMs ?? CLIENT_REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            req.destroy();
            doneReject(
              new ConnectClientRequestError(
                'CONNECTION_FAILED',
                'Unexpected HTTP redirect rejected by DoReMi TLS pinning security policy.',
              ),
            );
            return;
          }
          if (params.disarmTimeoutAfterHeaders) {
            // Once headers arrive cleanly, long-running/paused audio streams must not be aborted
            // by an idle socket timeout when Chromium holds backpressure during user pause.
            req.removeAllListeners('timeout');
            req.setTimeout(0);
          }
          if (settled) return;
          settled = true;
          resolve(res);
        },
      );

      let payloadFlushed = false;
      const verifyAndSend = (tlsSock: tls.TLSSocket) => {
        if (payloadFlushed || req.destroyed) return;
        const observed = getPeerCertSpkiSha256(tlsSock);
        const observedNorm = observed
          ? normalizeFullFingerprint(observed.fingerprintSha256)
          : null;
        if (!observedNorm || observedNorm !== expectedPinnedNorm) {
          const err = new ConnectClientRequestError(
            'HOST_IDENTITY_MISMATCH',
            'Host TLS certificate fingerprint does not match the pinned Host identity.',
          );
          this.recordSecurityEvent(
            'identity_mismatch',
            'blocked',
            `Phát hiện chứng chỉ TLS không khớp vân tay đã ghim tại ${params.address}:${params.port}. Đã ngắt trước khi gửi dữ liệu.`,
          );
          req.destroy(err);
          doneReject(err);
          return;
        }
        payloadFlushed = true;
        if (params.bodyBuffer) {
          req.write(params.bodyBuffer);
        }
        req.end();
      };

      req.on('socket', (socket) => {
        const tlsSock = socket as tls.TLSSocket;
        if (!tlsSock.connecting && req.reusedSocket) {
          // Reused keep-alive TLS socket: re-verify SPKI pin on microtask before flushing request
          queueMicrotask(() => verifyAndSend(tlsSock));
        } else {
          tlsSock.once('secureConnect', () => verifyAndSend(tlsSock));
        }
      });

      if (params.signal) {
        if (params.signal.aborted) {
          req.destroy(new Error('Aborted'));
          doneReject(new Error('Request aborted'));
          return;
        }
        const onAbort = () => {
          req.destroy(new Error('Aborted'));
        };
        params.signal.addEventListener('abort', onAbort, { once: true });
        req.once('close', () => {
          params.signal?.removeEventListener('abort', onAbort);
        });
      }

      req.once('timeout', () => {
        const err = new ConnectClientRequestError('NETWORK_INTERRUPTED', 'Request timed out.');
        req.destroy(err);
        doneReject(err);
      });

      req.once('error', (err) => {
        doneReject(err);
      });
    });
  }

  getCachedCatalog(hostId: string): CachedHostCatalog | null {
    const clean = hostId.trim().toLowerCase();
    const remembered = this.connectRepo.findRememberedHost(clean);
    if (!remembered) {
      this.catalogCache?.remove(clean);
      return null;
    }
    return this.catalogCache?.load(clean) ?? null;
  }

  saveCachedCatalog(hostId: string, summaryUpdatedAt: string | null, tracks: readonly RemoteTrackDto[]): boolean {
    const clean = hostId.trim().toLowerCase();
    const remembered = this.connectRepo.findRememberedHost(clean);
    if (!remembered) return false;
    return this.catalogCache?.save(clean, summaryUpdatedAt, tracks) ?? false;
  }

  private async pinnedJsonRequest<T>(params: {
    hostId?: string;
    address: string;
    port: number;
    pinnedFingerprint: string;
    method: 'GET' | 'POST';
    apiPath: string;
    bearerToken?: string;
    body?: unknown;
    signal?: AbortSignal;
    speculative?: boolean;
    timeoutMs?: number;
  }): Promise<T> {
    const bodyBuffer =
      params.body !== undefined ? Buffer.from(JSON.stringify(params.body), 'utf8') : undefined;
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (params.bearerToken) {
      headers.Authorization = `Bearer ${params.bearerToken}`;
    }
    if (bodyBuffer) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      headers['Content-Length'] = String(bodyBuffer.length);
    }

    if (params.speculative) headers['X-DoReMi-Stream-Intent'] = 'warmup';

    const res = await this.openPinnedHttpsRequest({
      hostId: params.hostId,
      address: params.address,
      port: params.port,
      pinnedFingerprint: params.pinnedFingerprint,
      method: params.method,
      apiPath: params.apiPath,
      headers,
      bodyBuffer,
      signal: params.signal,
      timeoutMs: params.timeoutMs,
    });

    const text = params.speculative
      ? await readStreamText(res, WARMUP_METADATA_BYTES, () => { this.warmupStats.warmupMemoryCapViolations++; })
      : await readStreamText(res);
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = null;
    }

    const status = res.statusCode ?? 500;
    if (status >= 400) {
      const apiCode = typeof parsed?.code === 'string' ? parsed.code : '';
      const apiMsg =
        typeof parsed?.message === 'string' ? parsed.message : `HTTP ${status}`;
      let mappedCode: ConnectErrorCode = 'CONNECTION_FAILED';
      if (apiCode === 'ACCESS_REVOKED') mappedCode = 'ACCESS_REVOKED';
      else if (apiCode === 'REMOTE_ACCESS_NOT_GRANTED') mappedCode = 'REMOTE_ACCESS_NOT_GRANTED';
      else if (apiCode === 'HOST_IDENTITY_MISMATCH') mappedCode = 'HOST_IDENTITY_MISMATCH';
      else if (status === 401 || apiCode === 'AUTH_FAILED') mappedCode = 'AUTH_FAILED';
      else if (status === 429 || apiCode === 'RATE_LIMITED') mappedCode = 'RATE_LIMITED';
      else if (status === 502 || status === 503 || status === 504 || apiCode === 'REMOTE_ACCESS_UNAVAILABLE') {
        mappedCode = 'HOST_UNAVAILABLE';
      } else if (apiCode === 'ENROLLMENT_EXPIRED') mappedCode = 'ENROLLMENT_EXPIRED';
      else if (apiCode === 'ENROLLMENT_REJECTED') mappedCode = 'ENROLLMENT_REJECTED';
      throw new ConnectClientRequestError(mappedCode, apiMsg, status);
    }

    return (parsed ?? {}) as T;
  }

  /**
   * Executes a standard Public CA-validated HTTPS request (`rejectUnauthorized: true`,
   * strict hostname & `.ts.net` origin validation, zero redirect following) to a verified Remote Endpoint.
   */
  private openVerifiedPublicHttpsRequest(params: {
    descriptor: RemoteEndpointDescriptorV1;
    method: string;
    apiPath: string;
    headers?: Record<string, string>;
    bodyBuffer?: Buffer;
    signal?: AbortSignal;
    disarmTimeoutAfterHeaders?: boolean;
    poolSockets?: boolean;
  }): Promise<http.IncomingMessage> {
    const originCheck = validateRemoteHttpsOrigin(
      params.descriptor.publicOrigin,
      params.descriptor.providerId,
    );
    if (!originCheck.ok) {
      return Promise.reject(
        new ConnectClientRequestError('CONNECTION_FAILED', originCheck.message),
      );
    }
    if (!params.apiPath.startsWith('/') || params.apiPath.includes('..') || params.apiPath.includes('\\')) {
      return Promise.reject(
        new ConnectClientRequestError('CONNECTION_FAILED', 'Invalid Remote API path.'),
      );
    }

    const connectPort = this.publicHttpsOptions?.connectOverridePort ?? originCheck.port;
    const hostHeader =
      originCheck.port === 443
        ? originCheck.hostname
        : `${originCheck.hostname}:${originCheck.port}`;
    const scopedAgent =
      params.poolSockets === false
        ? false
        : this.getScopedRemoteAgent(params.descriptor, originCheck.canonicalOrigin);

    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err: Error) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      const req = https.request(
        {
          host: originCheck.hostname,
          port: connectPort,
          servername: originCheck.hostname,
          path: `${params.descriptor.apiBasePath}${params.apiPath}`,
          method: params.method,
          headers: {
            Host: hostHeader,
            ...(params.headers ?? {}),
          },
          // Public HTTPS MUST NEVER disable standard certificate or hostname verification!
          rejectUnauthorized: true,
          ...(this.publicHttpsOptions?.ca ? { ca: this.publicHttpsOptions.ca } : {}),
          ...(this.publicHttpsOptions?.lookup ? { lookup: this.publicHttpsOptions.lookup } : {}),
          agent: scopedAgent,
          timeout: REMOTE_HTTPS_REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          // Strictly forbid HTTP 3xx redirects so credentials can never be forwarded to another origin
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            req.destroy();
            doneReject(
              new ConnectClientRequestError(
                'CONNECTION_FAILED',
                'Unexpected HTTP redirect rejected on Remote HTTPS endpoint.',
              ),
            );
            return;
          }
          if (params.disarmTimeoutAfterHeaders) {
            req.removeAllListeners('timeout');
            req.setTimeout(0);
          }
          if (settled) return;
          settled = true;
          resolve(res);
        },
      );

      if (params.signal) {
        if (params.signal.aborted) {
          req.destroy(new Error('Aborted'));
          doneReject(new Error('Request aborted'));
          return;
        }
        const onAbort = () => {
          req.destroy(new Error('Aborted'));
        };
        params.signal.addEventListener('abort', onAbort, { once: true });
        req.once('close', () => {
          params.signal?.removeEventListener('abort', onAbort);
        });
      }

      req.once('timeout', () => {
        const err = new ConnectClientRequestError(
          'NETWORK_INTERRUPTED',
          'Remote HTTPS request timed out.',
        );
        req.destroy(err);
        doneReject(err);
      });

      req.once('error', (err) => {
        doneReject(err);
      });

      if (params.bodyBuffer) {
        req.write(params.bodyBuffer);
      }
      req.end();
    });
  }

  private async publicHttpsJsonRequest<T>(params: {
    descriptor: RemoteEndpointDescriptorV1;
    method: 'GET' | 'POST';
    apiPath: string;
    bearerToken?: string;
    body?: unknown;
    signal?: AbortSignal;
    speculative?: boolean;
    poolSockets?: boolean;
  }): Promise<T> {
    const bodyBuffer =
      params.body !== undefined ? Buffer.from(JSON.stringify(params.body), 'utf8') : undefined;
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (params.bearerToken) {
      headers.Authorization = `Bearer ${params.bearerToken}`;
    }
    if (bodyBuffer) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      headers['Content-Length'] = String(bodyBuffer.length);
    }

    if (params.speculative) headers['X-DoReMi-Stream-Intent'] = 'warmup';

    const res = await this.openVerifiedPublicHttpsRequest({
      descriptor: params.descriptor,
      method: params.method,
      apiPath: params.apiPath,
      headers,
      bodyBuffer,
      signal: params.signal,
      poolSockets: params.poolSockets,
    });

    const text = params.speculative
      ? await readStreamText(res, WARMUP_METADATA_BYTES, () => { this.warmupStats.warmupMemoryCapViolations++; })
      : await readStreamText(res);
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = null;
    }

    const status = res.statusCode ?? 500;
    if (status >= 400) {
      const apiCode = typeof parsed?.code === 'string' ? parsed.code : '';
      const apiMsg =
        typeof parsed?.message === 'string' ? parsed.message : `HTTP ${status}`;
      let mappedCode: ConnectErrorCode = 'CONNECTION_FAILED';
      if (apiCode === 'ACCESS_REVOKED') mappedCode = 'ACCESS_REVOKED';
      else if (apiCode === 'REMOTE_ACCESS_NOT_GRANTED') mappedCode = 'REMOTE_ACCESS_NOT_GRANTED';
      else if (apiCode === 'HOST_IDENTITY_MISMATCH') mappedCode = 'HOST_IDENTITY_MISMATCH';
      else if (status === 401 || apiCode === 'AUTH_FAILED') mappedCode = 'AUTH_FAILED';
      else if (status === 429 || apiCode === 'RATE_LIMITED') mappedCode = 'RATE_LIMITED';
      else if (status === 502 || status === 503 || status === 504 || apiCode === 'REMOTE_ACCESS_UNAVAILABLE') {
        mappedCode = 'HOST_UNAVAILABLE';
      }
      throw new ConnectClientRequestError(mappedCode, apiMsg, status);
    }

    return (parsed ?? {}) as T;
  }
}

class RemoteHttpStatusError extends Error {
  readonly status: number;
  readonly errorCode: string;

  constructor(status: number, errorCode: string, message: string) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

function classifyRemoteHttpFailure(status: number, apiCode: string | null): string {
  if (apiCode === 'ACCESS_REVOKED') return 'ERR_REMOTE_ACCESS_REVOKED';
  if (status === 401 || status === 403 || apiCode === 'AUTH_FAILED') return 'ERR_REMOTE_AUTH_FAILED';
  if (status === 404 || apiCode === 'TRACK_NOT_FOUND' || apiCode === 'FILE_MISSING') {
    return 'ERR_REMOTE_TRACK_NOT_FOUND';
  }
  if (status === 429 || apiCode === 'CLIENT_LIMIT_REACHED' || apiCode === 'CONCURRENCY_LIMIT') {
    return 'ERR_REMOTE_RESOURCE_LIMIT';
  }
  if (status >= 500) return 'ERR_REMOTE_RESPONSE_INVALID';
  return 'ERR_REMOTE_STREAM_INTERRUPTED';
}

function delayAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function readStreamTextLimited(
  stream: http.IncomingMessage,
  maxBytes: number,
): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const take = Math.min(buf.length, maxBytes - total);
      if (take > 0) {
        chunks.push(buf.subarray(0, take));
        total += take;
      }
      if (total >= maxBytes) {
        stream.destroy();
        break;
      }
    }
  } catch {
    // Ignore truncated error stream read
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readBoundedArtwork(response: Response, signal: AbortSignal, length: number): Promise<Blob> {
  const reader = response.body!.getReader();
  const bytes = new Uint8Array(length);
  let offset = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > length) throw new Error('Artwork exceeded its declared size');
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== length) throw new Error('Incomplete artwork response');
    return new Blob([bytes]);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function streamBufferedArtwork(blob: Blob, signal: AbortSignal, release: () => void): ReadableStream<Uint8Array> {
  const reader = blob.stream().getReader();
  let abort: () => void;
  const finish = () => {
    signal.removeEventListener('abort', abort);
    release();
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      abort = () => {
        controller.error(signal.reason);
        void reader.cancel().catch(() => {});
        finish();
      };
      signal.addEventListener('abort', abort, { once: true });
    },
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (signal.aborted) return;
        if (done) {
          controller.close();
          finish();
        } else {
          controller.enqueue(value);
        }
      } catch (error) {
        if (signal.aborted) return;
        controller.error(error);
        finish();
      }
    },
    async cancel() {
      finish();
      await reader.cancel();
    },
  }, { highWaterMark: 0 });
}

function observeAudioStartup(response: Response, started: () => void): Response {
  const reader = response.body!.getReader();
  const header = response.headers.get('X-DoReMi-Transfer-Mode') === 'remote-alac-range-wasm' ? 44 : 0;
  const rangeStart = /^bytes (\d+)-/.exec(response.headers.get('content-range') ?? '');
  let startupBytes = Math.max(0, header - Number(rangeStart?.[1] ?? 0));
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          started();
          reader.releaseLock();
          controller.close();
          return;
        }
        startupBytes -= value.length;
        if (startupBytes < 0) started();
        controller.enqueue(value);
      } catch (error) {
        started();
        reader.releaseLock();
        controller.error(error);
      }
    },
    async cancel(reason) {
      started();
      try {
        await reader.cancel(reason);
      } finally {
        reader.releaseLock();
      }
    },
  }, { highWaterMark: 0 });
  return new Response(body, { status: response.status, headers: response.headers });
}

async function readUpstreamBinary(
  stream: http.IncomingMessage,
  signal?: AbortSignal,
  maxBytes = 20 * 1024 * 1024,
  onBytes?: (bytes: number) => void,
): Promise<Buffer> {
  const onAbort = () => stream.destroy();
  if (signal?.aborted) {
    onAbort();
    signal.throwIfAborted();
  }
  signal?.addEventListener('abort', onAbort, { once: true });
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      onBytes?.(buf.length);
      if (total > Math.min(maxBytes, 20 * 1024 * 1024)) {
        stream.destroy();
        throw new Error('Remote range response exceeded its byte limit');
      }
      chunks.push(buf);
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
  return Buffer.concat(chunks);
}

function buildProxyMediaHeaders(
  cors: Record<string, string>, upstream: http.IncomingHttpHeaders, correlationId: string,
): Headers {
  const headers = new Headers(cors);
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control',
    'etag', 'x-doremi-source-revision', 'x-doremi-transfer-mode']) {
    const value = upstream[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  headers.set('X-DoReMi-Correlation', correlationId);
  return headers;
}

function describeDirectAudioSpan(status: number, headers: http.IncomingHttpHeaders) {
  const etag = headers.etag;
  const revision = headers['x-doremi-source-revision'];
  if (headers['x-doremi-transfer-mode'] !== 'direct-original' || typeof revision !== 'string' ||
      typeof etag !== 'string' || !etag.startsWith('"') || !etag.endsWith('"') ||
      (headers['content-encoding'] && headers['content-encoding'] !== 'identity')) return null;
  const length = Number(headers['content-length']);
  if (!Number.isSafeInteger(length) || length <= 0) return null;
  if (status === 200 && !headers['content-range']) return { start: 0, end: length - 1, total: length, etag, revision };
  const range = typeof headers['content-range'] === 'string'
    ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers['content-range']) : null;
  if (status !== 206 || !range) return null;
  const [start, end, total] = range.slice(1).map(Number);
  if (![start, end, total].every(Number.isSafeInteger) || end >= total || end - start + 1 !== length) return null;
  return { start, end, total, etag, revision };
}

export function createUpstreamWebStream(params: {
  upstream: http.IncomingMessage;
  prefixChunk?: Uint8Array | null;
  signal?: AbortSignal;
  onChunk?: (bytes: Uint8Array) => void;
  measureBackpressure?: boolean;
  expectedBytes?: number;
  bufferTargetBytes?: number;
  maxConsecutiveRecoveries?: number;
  maxTotalRecoveries?: number;
  recover?: (delivered: number, signal: AbortSignal) => Promise<http.IncomingMessage | null>;
  onComplete: (bytesDelivered: number, errorCode: string | null, complete: boolean, backpressureMs: number) => void;
}): ReadableStream<Uint8Array> {
  const { prefixChunk, signal, onComplete } = params;
  const bufferTargetBytes = Math.max(0, Math.floor(params.bufferTargetBytes ?? 0));
  const lowWatermarkBytes = Math.floor(bufferTargetBytes * 0.5);
  const maxConsecutiveRecoveries = Math.max(1, Math.floor(params.maxConsecutiveRecoveries ?? 1));
  const maxTotalRecoveries = Math.max(maxConsecutiveRecoveries, Math.floor(params.maxTotalRecoveries ?? maxConsecutiveRecoveries));
  let upstream = params.upstream;
  const lifetime = new AbortController();
  let bytesDelivered = 0;
  let completed = false;
  let consecutiveRecoveries = 0;
  let totalRecoveries = 0;
  let recovering = false;
  let cleanup = () => {};
  let prefixPending = prefixChunk ?? null;
  let pauseStartedAt: number | null = null;
  let backpressureMs = 0;
  const queue: Uint8Array[] = [];
  let queuedBytes = 0;
  let upstreamFinished = false;
  let upstreamComplete = false;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const finish = (errCode: string | null, complete = false) => {
    if (completed) return;
    completed = true;
    queue.length = 0;
    queuedBytes = 0;
    const pausedFor = pauseStartedAt === null ? 0 : performance.now() - pauseStartedAt;
    onComplete(bytesDelivered, errCode, complete, backpressureMs + pausedFor);
  };

  const drainQueue = (controller: ReadableStreamDefaultController<Uint8Array>): boolean => {
    while (queue.length > 0 && (controller.desiredSize ?? 0) > 0) {
      const next = queue.shift()!;
      queuedBytes -= next.byteLength;
      try {
        controller.enqueue(next);
      } catch {
        return false;
      }
    }
    if (queuedBytes <= lowWatermarkBytes && !completed && !recovering && !upstreamFinished) {
      if (pauseStartedAt !== null) {
        backpressureMs += performance.now() - pauseStartedAt;
        pauseStartedAt = null;
      }
      upstream.resume();
    }
    if (upstreamFinished && queue.length === 0 && !completed) {
      cleanup();
      finish(null, upstreamComplete);
      try {
        controller.close();
      } catch {
        // already closed
      }
    }
    return true;
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
      if (prefixPending && prefixPending.byteLength > 0) {
        bytesDelivered += prefixPending.byteLength;
        queue.push(prefixPending);
        queuedBytes += prefixPending.byteLength;
        prefixPending = null;
        drainQueue(controller);
      }

      const detachUpstream = () => {
        upstream.removeListener('data', onData);
        upstream.removeListener('end', onEnd);
        upstream.removeListener('error', onError);
        upstream.removeListener('close', onClose);
      };
      cleanup = () => {
        signal?.removeEventListener('abort', onSignalAbort);
        detachUpstream();
      };
      const attachUpstream = () => {
        upstream.once('error', onError);
        upstream.once('close', onClose);
        upstream.once('end', onEnd);
        upstream.on('data', onData);
        if (queuedBytes >= bufferTargetBytes && (controller.desiredSize ?? 0) <= 0) {
          upstream.pause();
        }
      };

      const onSignalAbort = () => {
        cleanup();
        lifetime.abort();
        upstream.destroy();
        // Browser abort on Range seek or track switch is benign consumer cancellation, not a transport error
        finish(null);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const onData = (chunk: Buffer) => {
        if (completed) return;
        if (params.expectedBytes !== undefined && bytesDelivered + chunk.length > params.expectedBytes) {
          fail(new Error('Audio body exceeded the declared range'));
          return;
        }
        const out =
          chunk.buffer.byteLength > chunk.byteLength * 2
            ? Uint8Array.from(chunk)
            : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        if (out.byteLength > 0) {
          consecutiveRecoveries = 0;
        }
        bytesDelivered += out.byteLength;
        params.onChunk?.(out);
        if (queue.length === 0 && (controller.desiredSize ?? 0) > 0) {
          try {
            controller.enqueue(out);
          } catch {
            fail(new Error('The media response could not accept another audio chunk'));
            return;
          }
        } else {
          queue.push(out);
          queuedBytes += out.byteLength;
          if (!drainQueue(controller)) {
            fail(new Error('The media response could not accept another audio chunk'));
            return;
          }
        }
        if (queuedBytes >= bufferTargetBytes && (controller.desiredSize ?? 0) <= 0) {
          if (params.measureBackpressure) pauseStartedAt ??= performance.now();
          upstream.pause();
        }
      };

      const onEnd = () => {
        if (!upstream.complete || (params.expectedBytes !== undefined && bytesDelivered !== params.expectedBytes)) {
          onError(new Error('Incomplete audio body'));
          return;
        }
        upstreamFinished = true;
        upstreamComplete = upstream.complete;
        if (queue.length === 0) {
          cleanup();
          finish(null, upstreamComplete);
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      };

      const fail = (err: Error) => {
        cleanup();
        lifetime.abort();
        upstream.destroy();
        finish('ERR_REMOTE_STREAM_INTERRUPTED');
        try {
          controller.error(err);
        } catch {
          // already closed
        }
      };

      const onError = (err: Error) => {
        if (completed || recovering || upstreamFinished) return;
        if (
          !params.recover ||
          consecutiveRecoveries >= maxConsecutiveRecoveries ||
          totalRecoveries >= maxTotalRecoveries ||
          signal?.aborted ||
          bytesDelivered === params.expectedBytes
        ) {
          fail(err);
          return;
        }
        recovering = true;
        const attemptIndex = consecutiveRecoveries;
        consecutiveRecoveries += 1;
        totalRecoveries += 1;
        detachUpstream();
        upstream.destroy();
        const backoffMs =
          attemptIndex === 0
            ? 0
            : Math.round(Math.min(2500, 150 * 2 ** (attemptIndex - 1)) * (0.8 + Math.random() * 0.4));
        const runRecovery = async () => {
          if (backoffMs > 0) {
            await delayAbortable(backoffMs, lifetime.signal);
          }
          if (completed || lifetime.signal.aborted) return null;
          return params.recover!(bytesDelivered, lifetime.signal);
        };
        void runRecovery().then((replacement) => {
          recovering = false;
          if (completed) {
            replacement?.destroy();
          } else if (replacement) {
            upstream = replacement;
            attachUpstream();
          } else {
            fail(err);
          }
        }).catch(() => {
          recovering = false;
          if (!completed) fail(err);
        });
      };
      const onClose = () => onError(new Error('Upstream socket closed unexpectedly'));

      if (signal?.aborted) {
        onSignalAbort();
        return;
      }
      signal?.addEventListener('abort', onSignalAbort, { once: true });
      attachUpstream();
    },
    pull(controller) {
      const target = streamController ?? controller;
      if (!completed) {
        drainQueue(target);
      }
    },
    cancel() {
      cleanup();
      lifetime.abort();
      finish(null);
      upstream.destroy();
    },
  });
}

async function readStreamText(
  stream: http.IncomingMessage,
  maxBytes = 2 * 1024 * 1024,
  onLimit?: () => void,
): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      onLimit?.();
      stream.destroy();
      throw new Error('Response payload exceeded safety limit.');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}
