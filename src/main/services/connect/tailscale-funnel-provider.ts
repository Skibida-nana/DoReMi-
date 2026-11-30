import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { CONNECT_API_PREFIX } from '../../../shared/contracts/connect-api';
import { normalizeFullFingerprint } from '../../../shared/contracts/connect-pairing';
import {
  CONNECT_REMOTE_ALLOWED_PORTS,
  CONNECT_REMOTE_DEFAULT_MOUNT_PATH,
  isAllowedFunnelPublicPort,
  isValidTailscaleFunnelHostname,
  normalizeRemoteMountPath,
  TAILSCALE_WINDOWS_DOWNLOAD_URL,
  validateRemoteHttpsOrigin,
} from '../../../shared/contracts/connect-remote';
import type {
  HostCapabilitiesDto,
  RemoteOwnedRouteRecord,
  RemoteProbeFailureKind,
  RemoteProviderId,
  RemoteProviderStatusSnapshot,
  RemoteUpstreamMountBehavior,
} from '../../../shared/types/connect';
import {
  isSupportedTailscaleVersion,
  parseServeConfigPortsStrict,
  parseTailscaleSemver,
  parseTailscaleStatusJson,
  SafeTailscaleCliExecutor,
  sanitizeTailscaleText,
  type TailscaleCommandExecutor,
} from './tailscale-cli';

export interface RemoteActivationResult {
  ok: true;
  ownedRoute: RemoteOwnedRouteRecord;
  publicEndpointUrl: string;
}

export interface RemoteActivationFailure {
  ok: false;
  code: string;
  message: string;
  providerStatus: RemoteProviderStatusSnapshot;
  unconfirmedOwnedRoute?: RemoteOwnedRouteRecord | null;
  staleRouteWarning?: string | null;
}

export interface RemoteDeactivationResult {
  ok: boolean;
  staleRouteWarning: string | null;
}

export interface PublicDnsResolverLike {
  resolve4(hostname: string): Promise<string[]>;
  resolve6(hostname: string): Promise<string[]>;
}

export interface RemotePublicProbeOptions {
  /**
   * Optional isolated Root CA / lookup override used ONLY in controlled automated tests.
   * `rejectUnauthorized: true` and `tls.checkServerIdentity` remain strictly enforced in all modes.
   */
  ca?: string | Buffer | Array<string | Buffer>;
  lookup?: net.LookupFunction;
  publicDnsResolver?: PublicDnsResolverLike;
  connectOverridePort?: number;
  attemptTimeoutMs?: number;
  retryDelaysMs?: readonly number[];
}

export type RemoteEndpointReadinessResult =
  | {
      ok: true;
      stage: 'application_endpoint_verified';
      capabilities: HostCapabilitiesDto;
      attempts: number;
    }
  | {
      ok: false;
      stage: 'funnel_route_configured' | 'public_endpoint_reachable';
      failureKind: Exclude<RemoteProbeFailureKind, 'none'>;
      code: string;
      message: string;
      httpStatus?: number | null;
      attempts: number;
    };

/**
 * Replaceable Remote HTTPS Transport Provider abstraction (Phase 6.3).
 * Allows swapping or adding future providers without rewriting Server Core, Auth, or Audio Engine.
 */
export interface RemoteTransportProvider {
  readonly providerId: RemoteProviderId;
  readonly upstreamMountBehavior?: RemoteUpstreamMountBehavior;
  readonly requiresPublicReadinessProbe?: boolean;
  detectStatus(options?: {
    preferredPort?: 443 | 8443 | 10000;
    mountPath?: string;
    ownedLocalTarget?: string | null;
    forceRefresh?: boolean;
    signal?: AbortSignal;
  }): Promise<RemoteProviderStatusSnapshot>;
  activateRoute(params: {
    localGatewayPort: number;
    preferredPublicPort: 443 | 8443 | 10000;
    mountPath: string;
    signal?: AbortSignal;
    cleanupSignal?: AbortSignal;
    persistCandidate: (route: RemoteOwnedRouteRecord) => void;
  }): Promise<RemoteActivationResult | RemoteActivationFailure>;
  verifyOwnedRouteActive(
    ownedRoute: RemoteOwnedRouteRecord,
    signal?: AbortSignal,
  ): Promise<{ active: boolean; detail?: string }>;
  verifyPublicEndpointReadiness?(params: {
    ownedRoute: RemoteOwnedRouteRecord;
    expectedHostId: string;
    expectedFingerprintSha256: string;
    signal?: AbortSignal;
  }): Promise<RemoteEndpointReadinessResult>;
  deactivateOwnedRoute(
    ownedRoute: RemoteOwnedRouteRecord,
    signal?: AbortSignal,
  ): Promise<RemoteDeactivationResult>;
  reconcileStaleOwnedRoute(
    persistedRoute: RemoteOwnedRouteRecord | null,
    signal?: AbortSignal,
  ): Promise<RemoteDeactivationResult>;
}

function isLoopbackHttpTarget(proxyUrl: string | undefined): boolean {
  if (!proxyUrl) return false;
  return /^http:\/\/127\.0\.0\.1:\d{2,5}\/?$/i.test(proxyUrl.trim());
}

/**
 * Strict public Internet unicast validator for Tailscale Funnel ingress relays.
 * Rejects loopback, RFC1918 LAN, link-local, documentation/benchmark ranges, multicast,
 * AND Tailscale tailnet-only addresses (`100.64.0.0/10` CGNAT & `fc00::/7` ULA including `fd7a:115c:a1e0::/48`)
 * so local MagicDNS / private Serve can NEVER masquerade as public Internet Funnel readiness.
 */
export function isStrictlyPublicGlobalIp(rawIp: string): boolean {
  const clean = rawIp.trim();
  const family = net.isIP(clean);
  if (family === 4) {
    const parts = clean.split('.').map((p) => Number(p));
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    // Block CGNAT 100.64.0.0/10 (includes Tailscale tailnet node IPs & 100.100.100.100 MagicDNS)
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a >= 224) return false;
    return true;
  }
  if (family !== 6 || clean.includes('%')) return false;
  const normalized = new URL(`http://[${clean}]/`).hostname.slice(1, -1);
  // Global IPv6 unicast space 2000::/3 excludes link-local, ULA, multicast and mapped IPv4.
  return /^[23]/.test(normalized) && !/^2001:db8:|^3fff:/.test(normalized);
}

function createDefaultPublicDnsResolver(): PublicDnsResolverLike {
  const [primary, fallback] = ['1.1.1.1', '8.8.8.8'].map((server) => {
    const resolver = new dns.promises.Resolver({ timeout: 1_000, tries: 1 });
    resolver.setServers([server]);
    return resolver;
  });
  // Resolve through public DNS independently of Windows split-horizon DNS.
  const resolve = async (hostname: string, family: 'resolve4' | 'resolve6') => {
    const addresses = await primary[family](hostname).catch(() => []);
    return addresses.some(isStrictlyPublicGlobalIp) ? addresses : fallback[family](hostname);
  };
  return {
    resolve4: (hostname) => resolve(hostname, 'resolve4'),
    resolve6: (hostname) => resolve(hostname, 'resolve6'),
  };
}

export function createVettedPublicProbeLookup(
  customResolver?: PublicDnsResolverLike,
): net.LookupFunction {
  return (hostname, options, cb) => {
    const opts = typeof options === 'function' ? undefined : options;
    const callback = typeof options === 'function' ? options : cb;
    const wantAll = Boolean(opts && (opts as { all?: boolean }).all);
    const resolver = customResolver ?? createDefaultPublicDnsResolver();

    void Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]).then(
      ([v4Res, v6Res]) => {
        const rawCandidates: dns.LookupAddress[] = [];
        if (v4Res.status === 'fulfilled' && Array.isArray(v4Res.value)) {
          for (const ip of v4Res.value) {
            rawCandidates.push({ address: ip, family: 4 });
          }
        }
        if (v6Res.status === 'fulfilled' && Array.isArray(v6Res.value)) {
          for (const ip of v6Res.value) {
            rawCandidates.push({ address: ip, family: 6 });
          }
        }

        if (rawCandidates.length === 0) {
          const firstReason =
            (v4Res.status === 'rejected' ? v4Res.reason : null) ??
            (v6Res.status === 'rejected' ? v6Res.reason : null);
          const errCode =
            ((firstReason as { code?: string } | null)?.code ?? '').toUpperCase() || 'ENOTFOUND';
          const dnsErr = Object.assign(
            new Error(`Public DNS lookup returned no Funnel ingress records for ${hostname} (${errCode}).`),
            { code: errCode === 'ETIMEOUT' ? 'EAI_AGAIN' : errCode },
          );
          (callback as (e: NodeJS.ErrnoException | null, addr: unknown, fam?: number) => void)(
            dnsErr,
            wantAll ? [] : '',
          );
          return;
        }

        const safe = rawCandidates.filter((entry) => isStrictlyPublicGlobalIp(entry.address));
        if (safe.length === 0) {
          const unsafeErr = Object.assign(
            new Error(
              `Resolved IP for ${hostname} is private/tailnet (${rawCandidates[0]?.address ?? 'unknown'}) rather than a public Tailscale Funnel ingress address.`,
            ),
            { code: 'UNSAFE_RESOLVED_IP' },
          );
          (callback as (e: NodeJS.ErrnoException | null, addr: unknown, fam?: number) => void)(
            unsafeErr,
            wantAll ? [] : '',
          );
          return;
        }

        if (wantAll) {
          (callback as (e: NodeJS.ErrnoException | null, addr: dns.LookupAddress[]) => void)(
            null,
            safe,
          );
        } else {
          (callback as (e: NodeJS.ErrnoException | null, addr: string, fam: number) => void)(
            null,
            safe[0].address,
            safe[0].family,
          );
        }
      },
    );
  };
}

const PROVIDER_STATUS_CACHE_TTL_MS = 5_000;
const DEFAULT_PUBLIC_PROBE_TIMEOUT_MS = 6_000;
const DEFAULT_PUBLIC_PROBE_RETRY_DELAYS_MS = [400, 1_000, 2_000] as const;
const MAX_PUBLIC_PROBE_BODY_BYTES = 16 * 1024;

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    timer.unref?.();
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class TailscaleFunnelProvider implements RemoteTransportProvider {
  readonly providerId: RemoteProviderId = 'tailscale-funnel';
  readonly upstreamMountBehavior: RemoteUpstreamMountBehavior = 'strip-prefix';
  readonly requiresPublicReadinessProbe: boolean;
  private readonly cli: TailscaleCommandExecutor;
  private readonly statusCacheTtlMs: number;
  private readonly publicProbeOptions: RemotePublicProbeOptions | null;
  private cachedStatus: {
    key: string;
    atMs: number;
    snapshot: RemoteProviderStatusSnapshot;
  } | null = null;
  private inflightDetect: {
    key: string;
    promise: Promise<RemoteProviderStatusSnapshot>;
  } | null = null;

  constructor(options?: {
    cli?: TailscaleCommandExecutor;
    statusCacheTtlMs?: number;
    publicProbe?: RemotePublicProbeOptions | boolean;
  }) {
    this.cli = options?.cli ?? new SafeTailscaleCliExecutor();
    this.statusCacheTtlMs = Math.max(0, options?.statusCacheTtlMs ?? PROVIDER_STATUS_CACHE_TTL_MS);
    if (options?.publicProbe === false) {
      this.publicProbeOptions = null;
      this.requiresPublicReadinessProbe = false;
    } else if (options?.publicProbe && typeof options.publicProbe === 'object') {
      this.publicProbeOptions = options.publicProbe;
      this.requiresPublicReadinessProbe = true;
    } else if (options?.publicProbe === true || !options?.cli) {
      this.publicProbeOptions = {};
      this.requiresPublicReadinessProbe = true;
    } else {
      this.publicProbeOptions = null;
      this.requiresPublicReadinessProbe = false;
    }
  }

  invalidateStatusCache(): void {
    this.cachedStatus = null;
  }

  async detectStatus(options?: {
    preferredPort?: 443 | 8443 | 10000;
    mountPath?: string;
    ownedLocalTarget?: string | null;
    forceRefresh?: boolean;
    signal?: AbortSignal;
  }): Promise<RemoteProviderStatusSnapshot> {
    const mountPath =
      normalizeRemoteMountPath(options?.mountPath ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH) ??
      CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
    if (options?.signal) {
      return this.detectStatusUncached({ ...options, mountPath });
    }
    const cacheKey = `${options?.preferredPort ?? 'any'}::${mountPath}::${options?.ownedLocalTarget ?? ''}`;
    const now = Date.now();
    if (
      !options?.forceRefresh &&
      this.statusCacheTtlMs > 0 &&
      this.cachedStatus &&
      this.cachedStatus.key === cacheKey &&
      now - this.cachedStatus.atMs < this.statusCacheTtlMs
    ) {
      return {
        ...this.cachedStatus.snapshot,
        availablePublicPorts: [...this.cachedStatus.snapshot.availablePublicPorts],
        conflictingRoutes: [...this.cachedStatus.snapshot.conflictingRoutes],
      };
    }

    if (!options?.forceRefresh && this.inflightDetect && this.inflightDetect.key === cacheKey) {
      return this.inflightDetect.promise;
    }

    const work = this.detectStatusUncached({
      preferredPort: options?.preferredPort,
      mountPath,
      ownedLocalTarget: options?.ownedLocalTarget,
      signal: options?.signal,
    }).then((snap) => {
      if (this.statusCacheTtlMs > 0 && snap.detectionStatus === 'ready') {
        this.cachedStatus = {
          key: cacheKey,
          atMs: Date.now(),
          snapshot: snap,
        };
      } else {
        this.cachedStatus = null;
      }
      return snap;
    }).finally(() => {
      if (this.inflightDetect?.key === cacheKey) {
        this.inflightDetect = null;
      }
    });

    this.inflightDetect = { key: cacheKey, promise: work };
    return work;
  }

  private async detectStatusUncached(options: {
    preferredPort?: 443 | 8443 | 10000;
    mountPath: string;
    ownedLocalTarget?: string | null;
    signal?: AbortSignal;
  }): Promise<RemoteProviderStatusSnapshot> {
    const mountPath = options.mountPath;
    const baseEmpty = (
      detectionStatus: RemoteProviderStatusSnapshot['detectionStatus'],
      message: string,
      extra?: Partial<RemoteProviderStatusSnapshot>,
    ): RemoteProviderStatusSnapshot => ({
      providerId: 'tailscale-funnel',
      detectionStatus,
      executableDetected: false,
      cliVersion: null,
      backendState: null,
      dnsName: null,
      magicDnsEnabled: false,
      httpsCertEnabled: false,
      funnelAllowed: false,
      availablePublicPorts: [],
      conflictingRoutes: [],
      downloadUrl: TAILSCALE_WINDOWS_DOWNLOAD_URL,
      message,
      ...extra,
    });

    const exe = this.cli.findExecutable();
    if (!exe) {
      return baseEmpty(
        'not_installed',
        'Chưa cài đặt ứng dụng Tailscale chính thức trên máy Host Windows.',
      );
    }

    const verRes = await this.cli.exec(['version', '--json'], { signal: options?.signal });
    const parsedVer = parseTailscaleSemver(verRes.stdout || verRes.stderr);
    if (!verRes.ok && verRes.timedOut) {
      return baseEmpty(
        'service_unavailable',
        'Lệnh kiểm tra phiên bản Tailscale bị quá thời gian chờ.',
        { executableDetected: true },
      );
    }
    if (!isSupportedTailscaleVersion(parsedVer)) {
      return baseEmpty(
        'unsupported_version',
        `Phiên bản Tailscale CLI (${parsedVer?.version ?? 'không xác định'}) quá cũ. Cần Tailscale >= 1.52.0 hỗ trợ Funnel.`,
        { executableDetected: true, cliVersion: parsedVer?.version ?? null },
      );
    }

    const statusRes = await this.cli.exec(['status', '--json'], { signal: options?.signal });
    if (!statusRes.ok) {
      const errClean = sanitizeTailscaleText(statusRes.stderr || statusRes.stdout);
      const isStopped = /stopped|service.*not running|failed to connect/i.test(
        statusRes.stderr + statusRes.stdout,
      );
      return baseEmpty(
        isStopped ? 'stopped' : 'service_unavailable',
        isStopped
          ? 'Dịch vụ nền Tailscale đang dừng. Hãy mở ứng dụng Tailscale trên Windows.'
          : `Không thể đọc trạng thái dịch vụ Tailscale (${errClean || 'service unavailable'}).`,
        { executableDetected: true, cliVersion: parsedVer!.version },
      );
    }

    const nodeStatus = parseTailscaleStatusJson(statusRes.stdout);
    if (!nodeStatus) {
      return baseEmpty(
        'service_unavailable',
        'Dữ liệu trạng thái JSON từ Tailscale CLI không đúng định dạng.',
        { executableDetected: true, cliVersion: parsedVer!.version },
      );
    }

    if (
      nodeStatus.backendState === 'NeedsLogin' ||
      nodeStatus.backendState === 'NoState' ||
      nodeStatus.backendState === 'NeedsMachineAuth'
    ) {
      return baseEmpty(
        'login_required',
        'Tailscale trên máy Host chưa đăng nhập tài khoản. Hãy đăng nhập trong ứng dụng Tailscale.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
        },
      );
    }

    if (nodeStatus.backendState === 'Stopped') {
      return baseEmpty(
        'stopped',
        'Tailscale hiện đang ở trạng thái Đã tắt (Disconnected). Hãy bật kết nối Tailscale trên máy Host.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
        },
      );
    }

    if (nodeStatus.backendState !== 'Running') {
      return baseEmpty(
        'service_unavailable',
        `Tailscale chưa sẵn sàng (Trạng thái: ${nodeStatus.backendState}).`,
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
        },
      );
    }

    if (
      !nodeStatus.dnsName ||
      !isValidTailscaleFunnelHostname(nodeStatus.dnsName) ||
      !nodeStatus.magicDnsEnabled ||
      !nodeStatus.httpsCertEnabled
    ) {
      return baseEmpty(
        'magicdns_or_https_missing',
        'Tailnet chưa bật đầy đủ MagicDNS và HTTPS Certificates trong trang quản trị Tailscale DNS.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: nodeStatus.magicDnsEnabled,
          httpsCertEnabled: nodeStatus.httpsCertEnabled,
        },
      );
    }

    if (!nodeStatus.funnelCapPresent) {
      return baseEmpty(
        'funnel_permission_denied',
        'Tài khoản/thiết bị Tailscale chưa có quyền Funnel trong chính sách ACL (nodeAttrs: funnel).',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: false,
        },
      );
    }

    // Query Serve/Funnel config to verify port safety and protect unrelated user routes
    const serveRes = await this.cli.exec(['funnel', 'status', '--json'], {
      signal: options?.signal,
    });
    const combinedServeOut = `${serveRes.stderr}\n${serveRes.stdout}`.trim();
    if (!serveRes.ok && /denied|not allowed|permission/i.test(combinedServeOut)) {
      return baseEmpty(
        'funnel_permission_denied',
        'Tailscale từ chối quyền truy cập Funnel trên thiết bị này.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: false,
        },
      );
    }

    if (!serveRes.ok) {
      return baseEmpty(
        'service_unavailable',
        'Không thể đọc cấu hình Tailscale Serve/Funnel hiện tại một cách an toàn; tạm chặn kích hoạt để bảo vệ tuyến hiện có.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true,
        },
      );
    }

    const parsedPorts = parseServeConfigPortsStrict(
      serveRes.stdout,
      nodeStatus.dnsName,
    );
    if (!parsedPorts.ok) {
      return baseEmpty(
        'service_unavailable',
        'Dữ liệu trạng thái Tailscale Serve/Funnel JSON không hợp lệ; từ chối sửa đổi cổng để bảo vệ cấu hình hiện có.',
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true,
        },
      );
    }

    const portsMap = parsedPorts.ports;
    const availablePorts: Array<443 | 8443 | 10000> = [];
    const conflicts: string[] = [];

    for (const p of CONNECT_REMOTE_ALLOWED_PORTS) {
      const info = portsMap[p];
      if (info.hasForegroundConfig) {
        conflicts.push(':' + p + ' đang có phiên Tailscale Serve foreground');
        continue;
      }
      if (info.hasRawTcpNonHttp) {
        conflicts.push(`:${p} đang chạy TCP forwarder khác`);
        continue;
      }
      // Do NOT enable Funnel on a port that has private Tailscale Serve routes (AllowFunnel=false),
      // because enabling Funnel on that HostPort would publicly expose the user's private Serve handler!
      if (info.hasAnyConfig && !info.allowFunnel) {
        conflicts.push(`:${p} đang có dịch vụ Tailscale Serve nội bộ riêng tư`);
        continue;
      }
      const existingMount = info.handlers[mountPath];
      if (existingMount) {
        const ownedNorm = options?.ownedLocalTarget
          ? options.ownedLocalTarget.trim().replace(/\/$/, '')
          : null;
        const existingNorm = (existingMount.proxy ?? '').trim().replace(/\/$/, '');
        const matchesOwned = Boolean(ownedNorm && existingNorm === ownedNorm);
        if (!matchesOwned) {
          conflicts.push(`:${p}${mountPath} đang được dùng bởi dịch vụ khác`);
          continue;
        }
      }
      availablePorts.push(p);
    }

    const pref = options?.preferredPort;
    if (availablePorts.length === 0 || (pref && !availablePorts.includes(pref))) {
      return baseEmpty(
        'route_conflict',
        pref && !availablePorts.includes(pref)
          ? `Cổng Funnel HTTPS :${pref} đang bận bởi cấu hình Tailscale khác (${conflicts.join('; ')}). DoReMi từ chối ghi đè dịch vụ không thuộc quyền sở hữu.`
          : `Tất cả cổng Funnel (443, 8443, 10000) đều đang bận bởi dịch vụ khác (${conflicts.join('; ')}).`,
        {
          executableDetected: true,
          cliVersion: parsedVer!.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true,
          availablePublicPorts: availablePorts,
          conflictingRoutes: conflicts,
        },
      );
    }

    return {
      providerId: 'tailscale-funnel',
      detectionStatus: 'ready',
      executableDetected: true,
      cliVersion: parsedVer!.version,
      backendState: nodeStatus.backendState,
      dnsName: nodeStatus.dnsName,
      magicDnsEnabled: true,
      httpsCertEnabled: true,
      funnelAllowed: true,
      availablePublicPorts: availablePorts,
      conflictingRoutes: conflicts,
      downloadUrl: TAILSCALE_WINDOWS_DOWNLOAD_URL,
      message: `Tailscale v${parsedVer!.version} sẵn sàng cho Funnel (${nodeStatus.dnsName}).`,
    };
  }

  async activateRoute(params: {
    localGatewayPort: number;
    preferredPublicPort: 443 | 8443 | 10000;
    mountPath: string;
    signal?: AbortSignal;
    cleanupSignal?: AbortSignal;
    persistCandidate: (route: RemoteOwnedRouteRecord) => void;
  }): Promise<RemoteActivationResult | RemoteActivationFailure> {
    const mountPath = normalizeRemoteMountPath(params.mountPath);
    if (!mountPath || !isAllowedFunnelPublicPort(params.preferredPublicPort)) {
      const snap = await this.detectStatus({ signal: params.signal });
      return {
        ok: false,
        code: 'INVALID_FUNNEL_CONFIG',
        message: 'Cấu hình cổng hoặc đường dẫn Funnel không hợp lệ.',
        providerStatus: snap,
      };
    }
    if (
      !Number.isInteger(params.localGatewayPort) ||
      params.localGatewayPort < 1024 ||
      params.localGatewayPort > 65535
    ) {
      const snap = await this.detectStatus({ signal: params.signal });
      return {
        ok: false,
        code: 'INVALID_GATEWAY_PORT',
        message: 'Cổng Remote Gateway cục bộ không hợp lệ.',
        providerStatus: snap,
      };
    }

    const localTarget = `http://127.0.0.1:${params.localGatewayPort}`;
    const preStatus = await this.detectStatus({
      preferredPort: params.preferredPublicPort,
      mountPath,
      forceRefresh: true,
      signal: params.signal,
    });

    if (preStatus.detectionStatus !== 'ready' || !preStatus.dnsName) {
      return {
        ok: false,
        code: preStatus.detectionStatus.toUpperCase(),
        message: preStatus.message,
        providerStatus: preStatus,
      };
    }

    const publicPort = params.preferredPublicPort;
    const rawOrigin =
      publicPort === 443
        ? `https://${preStatus.dnsName}`
        : `https://${preStatus.dnsName}:${publicPort}`;
    const validatedOrigin = validateRemoteHttpsOrigin(rawOrigin, 'tailscale-funnel');
    if (!validatedOrigin.ok) {
      return {
        ok: false,
        code: validatedOrigin.code,
        message: validatedOrigin.message,
        providerStatus: preStatus,
      };
    }

    const candidateOwnedRoute: RemoteOwnedRouteRecord = {
      providerId: 'tailscale-funnel',
      publicOrigin: validatedOrigin.canonicalOrigin,
      publicPort,
      mountPath,
      localTarget,
      createdAt: new Date().toISOString(),
    };

    if (params.signal?.aborted) {
      return { ok: false, code: 'ABORTED', message: 'Đã hủy kích hoạt Funnel.', providerStatus: preStatus };
    }
    const pendingRoute: RemoteOwnedRouteRecord = { ...candidateOwnedRoute, activationPending: true };
    params.persistCandidate(pendingRoute);

    // Configure ONLY the DoReMi-owned path using modern Tailscale CLI (`--bg --https=<port> --set-path=<mount>`)
    const enableRes = await this.cli.exec(
      [
        'funnel',
        '--bg',
        `--https=${publicPort}`,
        `--set-path=${mountPath}`,
        localTarget,
      ],
      { timeoutMs: 12_000, signal: params.signal },
    );

    if (!enableRes.ok) {
      const errDetail = sanitizeTailscaleText(enableRes.stderr || enableRes.stdout);
      // A timed-out or partially executed CLI call may have persisted the Funnel route; attempt targeted cleanup
      const deact = await this.deactivateOwnedRoute(pendingRoute, params.cleanupSignal).catch(() => ({
        ok: false,
        staleRouteWarning:
          'Lệnh bật Tailscale Funnel gặp lỗi và chưa thể xác nhận đã dọn sạch tuyến trên cổng công khai.',
      }));
      return {
        ok: false,
        code: 'FUNNEL_ENABLE_FAILED',
        message: `Không thể kích hoạt tuyến Tailscale Funnel (${errDetail || 'CLI error'}).`,
        providerStatus: preStatus,
        unconfirmedOwnedRoute: deact.ok ? null : pendingRoute,
        staleRouteWarning: deact.ok ? null : deact.staleRouteWarning,
      };
    }

    // A successful CLI exit acknowledges the daemon write.
    params.persistCandidate(candidateOwnedRoute);
    const verify = await this.verifyOwnedRouteActive(candidateOwnedRoute, params.signal);
    if (!verify.active) {
      // Attempt immediate targeted cleanup if verification failed; preserve ownership record if removal is unconfirmed
      const deact = await this.deactivateOwnedRoute(candidateOwnedRoute, params.cleanupSignal).catch(() => ({
        ok: false,
        staleRouteWarning:
          'Xác minh tuyến Tailscale Funnel thất bại và chưa thể xác nhận đã gỡ tuyến vừa tạo.',
      }));
      return {
        ok: false,
        code: 'FUNNEL_VERIFICATION_FAILED',
        message:
          verify.detail ||
          'Tailscale CLI báo thành công nhưng không xác nhận được tuyến Funnel hoạt động thực tế.',
        providerStatus: preStatus,
        unconfirmedOwnedRoute: deact.ok ? null : candidateOwnedRoute,
        staleRouteWarning: deact.ok ? null : deact.staleRouteWarning,
      };
    }

    this.invalidateStatusCache();
    return {
      ok: true,
      ownedRoute: candidateOwnedRoute,
      publicEndpointUrl: `${validatedOrigin.canonicalOrigin}${mountPath}`,
    };
  }

  async verifyOwnedRouteActive(
    ownedRoute: RemoteOwnedRouteRecord,
    signal?: AbortSignal,
  ): Promise<{ active: boolean; detail?: string }> {
    const originInfo = validateRemoteHttpsOrigin(ownedRoute.publicOrigin, 'tailscale-funnel');
    if (!originInfo.ok) {
      return { active: false, detail: originInfo.message };
    }
    const statusRes = await this.cli.exec(['funnel', 'status', '--json'], { signal });
    if (!statusRes.ok) {
      return {
        active: false,
        detail: 'Không thể truy vấn `tailscale funnel status --json` để xác nhận tuyến.',
      };
    }
    const parsed = parseServeConfigPortsStrict(statusRes.stdout, originInfo.hostname);
    if (!parsed.ok) {
      return {
        active: false,
        detail: 'Dữ liệu `tailscale funnel status --json` không hợp lệ khi xác nhận tuyến.',
      };
    }
    const portEntry = parsed.ports[ownedRoute.publicPort];
    const handler = portEntry?.handlers[ownedRoute.mountPath];
    if (!portEntry || portEntry.hasForegroundConfig || !portEntry.allowFunnel || !handler) {
      return {
        active: false,
        detail: 'Tuyến Funnel của DoReMi chưa xuất hiện hoặc chưa bật AllowFunnel.',
      };
    }
    const normalizedProxy = (handler.proxy ?? '').replace(/\/$/, '');
    const normalizedExpected = ownedRoute.localTarget.replace(/\/$/, '');
    if (normalizedProxy !== normalizedExpected) {
      return {
        active: false,
        detail: `Target proxy của tuyến không khớp với cổng Gateway DoReMi hiện tại.`,
      };
    }
    return { active: true };
  }

  async verifyPublicEndpointReadiness(params: {
    ownedRoute: RemoteOwnedRouteRecord;
    expectedHostId: string;
    expectedFingerprintSha256: string;
    signal?: AbortSignal;
  }): Promise<RemoteEndpointReadinessResult> {
    const originInfo = validateRemoteHttpsOrigin(params.ownedRoute.publicOrigin, 'tailscale-funnel');
    if (!originInfo.ok) {
      return {
        ok: false,
        stage: 'funnel_route_configured',
        failureKind: 'http_routing',
        code: originInfo.code,
        message: originInfo.message,
        attempts: 0,
      };
    }
    const mountPath = normalizeRemoteMountPath(params.ownedRoute.mountPath);
    if (!mountPath) {
      return {
        ok: false,
        stage: 'funnel_route_configured',
        failureKind: 'http_routing',
        code: 'INVALID_MOUNT_PATH',
        message: 'Đường dẫn mount Remote HTTPS không hợp lệ.',
        attempts: 0,
      };
    }

    const probeCfg = this.publicProbeOptions ?? {};
    const attemptTimeoutMs = Math.max(250, Math.min(15_000, probeCfg.attemptTimeoutMs ?? DEFAULT_PUBLIC_PROBE_TIMEOUT_MS));
    const retryDelays = probeCfg.retryDelaysMs ?? DEFAULT_PUBLIC_PROBE_RETRY_DELAYS_MS;
    const expectedHostNorm = params.expectedHostId.trim().toLowerCase();
    const expectedFpNorm = normalizeFullFingerprint(params.expectedFingerprintSha256);
    const requestPath = `${mountPath}${CONNECT_API_PREFIX}/capabilities`;

    let lastFailure: RemoteEndpointReadinessResult = {
      ok: false,
      stage: 'funnel_route_configured',
      failureKind: 'network',
      code: 'REMOTE_PROBE_FAILED',
      message: 'Không thể xác minh kết nối ứng dụng qua Tailscale Funnel.',
      attempts: 0,
    };

    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      if (params.signal?.aborted) {
        return {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'network',
          code: 'ABORTED',
          message: 'Đã hủy kiểm tra kết nối Remote HTTPS.',
          attempts: attempt,
        };
      }

      if (attempt > 0) {
        await sleepAbortable(retryDelays[attempt - 1] ?? 500, params.signal);
        if (params.signal?.aborted) {
          return {
            ok: false,
            stage: 'funnel_route_configured',
            failureKind: 'network',
            code: 'ABORTED',
            message: 'Đã hủy kiểm tra kết nối Remote HTTPS.',
            attempts: attempt,
          };
        }
      }

      const single = await this.probePublicCapabilitiesOnce({
        hostname: originInfo.hostname,
        port: probeCfg.connectOverridePort ?? originInfo.port,
        requestPath,
        expectedHostNorm,
        expectedFpNorm,
        attemptTimeoutMs,
        probeCfg,
        signal: params.signal,
        attemptNumber: attempt + 1,
      });

      if (single.ok) {
        return single.result;
      }

      lastFailure = single.result;
      if (!single.retryable) {
        return lastFailure;
      }
    }

    return lastFailure;
  }

  private probePublicCapabilitiesOnce(params: {
    hostname: string;
    port: number;
    requestPath: string;
    expectedHostNorm: string;
    expectedFpNorm: string | null;
    attemptTimeoutMs: number;
    probeCfg: RemotePublicProbeOptions;
    signal?: AbortSignal;
    attemptNumber: number;
  }): Promise<
    | { ok: true; result: Extract<RemoteEndpointReadinessResult, { ok: true }> }
    | { ok: false; retryable: boolean; result: Extract<RemoteEndpointReadinessResult, { ok: false }> }
  > {
    return new Promise((resolve) => {
      let settled = false;
      let timedOut = false;

      const finish = (
        outcome:
          | { ok: true; result: Extract<RemoteEndpointReadinessResult, { ok: true }> }
          | { ok: false; retryable: boolean; result: Extract<RemoteEndpointReadinessResult, { ok: false }> },
      ) => {
        if (settled) return;
        settled = true;
        clearTimeout(deadlineTimer);
        params.signal?.removeEventListener('abort', onAbort);
        resolve(outcome);
      };

      const req = https.request(
        {
          host: params.hostname,
          port: params.port,
          servername: params.hostname,
          path: params.requestPath,
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
          },
          rejectUnauthorized: true,
          minVersion: 'TLSv1.2',
          checkServerIdentity: (host, cert) => tls.checkServerIdentity(host, cert),
          agent: false,
          ...(params.probeCfg.ca ? { ca: params.probeCfg.ca } : {}),
          lookup:
            params.probeCfg.lookup ??
            createVettedPublicProbeLookup(params.probeCfg.publicDnsResolver),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            res.destroy();
            finish({
              ok: false,
              retryable: false,
              result: {
                ok: false,
                stage: 'public_endpoint_reachable',
                failureKind: 'http_routing',
                code: 'REMOTE_REDIRECT_REJECTED',
                message: `Public Remote HTTPS endpoint trả về chuyển hướng HTTP ${status} không được phép.`,
                httpStatus: status,
                attempts: params.attemptNumber,
              },
            });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;

          res.on('data', (chunk: Buffer) => {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > MAX_PUBLIC_PROBE_BODY_BYTES) {
              res.destroy();
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: 'public_endpoint_reachable',
                  failureKind: 'http_routing',
                  code: 'REMOTE_RESPONSE_TOO_LARGE',
                  message: 'Phản hồi kiểm tra Remote HTTPS vượt quá giới hạn an toàn.',
                  httpStatus: status,
                  attempts: params.attemptNumber,
                },
              });
              return;
            }
            chunks.push(buf);
          });

          res.on('error', (err) => {
            finish(this.classifyProbeSocketError(err, timedOut, params.attemptNumber));
          });

          res.on('end', () => {
            const rawText = Buffer.concat(chunks).toString('utf8');
            if (status !== 200) {
              const isPropagationCandidate =
                status === 404 || status === 502 || status === 503 || status === 504;
              finish({
                ok: false,
                retryable: isPropagationCandidate,
                result: {
                  ok: false,
                  stage: 'public_endpoint_reachable',
                  failureKind: 'http_routing',
                  code: 'REMOTE_HTTP_ROUTING_FAILED',
                  message: `Endpoint công khai qua Tailscale Funnel trả về HTTP ${status} thay vì API DoReMi hợp lệ.`,
                  httpStatus: status,
                  attempts: params.attemptNumber,
                },
              });
              return;
            }

            let parsed: Partial<HostCapabilitiesDto>;
            try {
              const json = JSON.parse(rawText) as unknown;
              if (!json || typeof json !== 'object' || Array.isArray(json)) {
                throw new Error('NOT_OBJECT');
              }
              parsed = json as Partial<HostCapabilitiesDto>;
            } catch {
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: 'public_endpoint_reachable',
                  failureKind: 'http_routing',
                  code: 'REMOTE_INVALID_CAPABILITIES',
                  message: 'Endpoint công khai trả HTTP 200 nhưng không phải dữ liệu JSON của DoReMi Host.',
                  httpStatus: 200,
                  attempts: params.attemptNumber,
                },
              });
              return;
            }

            const observedHostId =
              typeof parsed.hostId === 'string' ? parsed.hostId.trim().toLowerCase() : '';
            const observedFp = normalizeFullFingerprint(parsed.hostFingerprintSha256);
            const supportsRemote =
              Array.isArray(parsed.supportedTransports) &&
              parsed.supportedTransports.includes('remote-https');

            if (
              parsed.appName !== 'DoReMi' ||
              !observedHostId ||
              observedHostId !== params.expectedHostNorm ||
              !observedFp ||
              !params.expectedFpNorm ||
              observedFp !== params.expectedFpNorm ||
              !supportsRemote
            ) {
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: 'public_endpoint_reachable',
                  failureKind: 'identity_mismatch',
                  code: 'REMOTE_IDENTITY_MISMATCH',
                  message:
                    'Phản hồi từ địa chỉ Funnel công khai không khớp danh tính mật mã của máy Host DoReMi hiện tại (Fail-closed).',
                  httpStatus: 200,
                  attempts: params.attemptNumber,
                },
              });
              return;
            }

            finish({
              ok: true,
              result: {
                ok: true,
                stage: 'application_endpoint_verified',
                capabilities: parsed as HostCapabilitiesDto,
                attempts: params.attemptNumber,
              },
            });
          });
        },
      );

      const onAbort = () => {
        req.destroy();
        finish({
          ok: false,
          retryable: false,
          result: {
            ok: false,
            stage: 'funnel_route_configured',
            failureKind: 'network',
            code: 'ABORTED',
            message: 'Đã hủy kiểm tra kết nối Remote HTTPS.',
            attempts: params.attemptNumber,
          },
        });
      };

      const deadlineTimer = setTimeout(() => {
        timedOut = true;
        req.destroy();
        finish({
          ok: false,
          retryable: true,
          result: {
            ok: false,
            stage: 'funnel_route_configured',
            failureKind: 'timeout',
            code: 'REMOTE_PROBE_TIMEOUT',
            message: 'Quá thời gian chờ khi xác minh kết nối HTTPS công khai qua Tailscale Funnel.',
            attempts: params.attemptNumber,
          },
        });
      }, params.attemptTimeoutMs);
      deadlineTimer.unref?.();

      if (params.signal) {
        if (params.signal.aborted) {
          onAbort();
          return;
        }
        params.signal.addEventListener('abort', onAbort, { once: true });
      }

      req.on('error', (err) => {
        finish(this.classifyProbeSocketError(err, timedOut, params.attemptNumber));
      });

      req.end();
    });
  }

  private classifyProbeSocketError(
    err: unknown,
    timedOut: boolean,
    attemptNumber: number,
  ): { ok: false; retryable: boolean; result: Extract<RemoteEndpointReadinessResult, { ok: false }> } {
    if (timedOut) {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'timeout',
          code: 'REMOTE_PROBE_TIMEOUT',
          message: 'Quá thời gian chờ khi xác minh kết nối HTTPS công khai qua Tailscale Funnel.',
          attempts: attemptNumber,
        },
      };
    }

    const sysCode = ((err as { code?: string } | null)?.code ?? '').toUpperCase();
    const rawMsg = err instanceof Error ? err.message : String(err);

    if (sysCode === 'UNSAFE_RESOLVED_IP') {
      return {
        ok: false,
        retryable: false,
        result: {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'dns',
          code: 'REMOTE_DNS_UNSAFE_ADDRESS',
          message: 'Tên miền Funnel phân giải về địa chỉ IP nội bộ không hợp lệ (đã chặn Fail-closed).',
          attempts: attemptNumber,
        },
      };
    }

    if (
      sysCode === 'ENOTFOUND' ||
      sysCode === 'EAI_AGAIN' ||
      sysCode === 'EAI_FAIL' ||
      sysCode === 'ENODATA'
    ) {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'dns',
          code: 'REMOTE_DNS_FAILED',
          message: `Không thể phân giải DNS cho tên miền Tailscale Funnel (${sysCode || 'DNS error'}). Có thể DNS đang đồng bộ.`,
          attempts: attemptNumber,
        },
      };
    }

    if (
      sysCode === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
      sysCode === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
      sysCode === 'SELF_SIGNED_CERT_IN_CHAIN' ||
      sysCode === 'CERT_HAS_EXPIRED' ||
      sysCode === 'CERT_NOT_YET_VALID' ||
      sysCode === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
      sysCode === 'EPROTO' ||
      sysCode.startsWith('ERR_SSL_') ||
      sysCode.startsWith('ERR_TLS_')
    ) {
      return {
        ok: false,
        retryable: false,
        result: {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'tls',
          code: 'REMOTE_TLS_FAILED',
          message: `Xác minh chứng chỉ TLS công cộng của Tailscale Funnel thất bại (${sysCode || sanitizeTailscaleText(rawMsg)}).`,
          attempts: attemptNumber,
        },
      };
    }

    if (sysCode === 'ETIMEDOUT') {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: 'funnel_route_configured',
          failureKind: 'timeout',
          code: 'REMOTE_PROBE_TIMEOUT',
          message: 'Kết nối xác minh Tailscale Funnel bị quá thời gian chờ mạng (ETIMEDOUT).',
          attempts: attemptNumber,
        },
      };
    }

    return {
      ok: false,
      retryable: true,
      result: {
        ok: false,
        stage: 'funnel_route_configured',
        failureKind: 'network',
        code: 'REMOTE_NETWORK_UNREACHABLE',
        message: `Không thể kết nối mạng tới endpoint công khai Tailscale Funnel (${sysCode || sanitizeTailscaleText(rawMsg) || 'network error'}).`,
        attempts: attemptNumber,
      },
    };
  }

  async deactivateOwnedRoute(
    ownedRoute: RemoteOwnedRouteRecord,
    signal?: AbortSignal,
  ): Promise<RemoteDeactivationResult> {
    this.invalidateStatusCache();
    const exe = this.cli.findExecutable();
    if (!exe) {
      return { ok: false, staleRouteWarning: 'Không tìm thấy Tailscale CLI để xác nhận tuyến Funnel đã được gỡ.' };
    }

    const originInfo = validateRemoteHttpsOrigin(ownedRoute.publicOrigin, 'tailscale-funnel');
    if (!originInfo.ok) {
      return { ok: false, staleRouteWarning: 'Thông tin tuyến sở hữu không hợp lệ khi dọn dẹp.' };
    }

    // Re-verify route ownership right before removal so we NEVER touch an unrelated user route
    const statusRes = await this.cli.exec(['funnel', 'status', '--json'], { signal });
    if (!statusRes.ok) {
      return {
        ok: false,
        staleRouteWarning:
          'Gateway cục bộ của DoReMi đã ĐÓNG an toàn, nhưng không thể đọc trạng thái Tailscale để gỡ tuyến Funnel cũ.',
      };
    }

    const parsedPre = parseServeConfigPortsStrict(
      statusRes.stdout,
      originInfo.hostname,
    );
    if (!parsedPre.ok) {
      return {
        ok: false,
        staleRouteWarning:
          'Gateway cục bộ của DoReMi đã ĐÓNG an toàn, nhưng dữ liệu trạng thái Tailscale Funnel không hợp lệ nên chưa thể xác nhận gỡ tuyến.',
      };
    }

    const portEntry = parsedPre.ports[ownedRoute.publicPort];
    const handler = portEntry?.handlers[ownedRoute.mountPath];
    if (!handler) {
      if (ownedRoute.activationPending) {
        return {
          ok: false,
          staleRouteWarning: 'Chưa thấy tuyến Funnel, nhưng Tailscale chưa xác nhận kết thúc lệnh bật. DoReMi giữ bản ghi để đối soát lại.',
        };
      }
      return { ok: true, staleRouteWarning: null };
    }

    // Ownership check: must match DoReMi's exact loopback target AND mountPath (including default mount)
    const actualProxyNorm = (handler.proxy ?? '').trim().replace(/\/$/, '');
    const expectedProxyNorm = ownedRoute.localTarget.trim().replace(/\/$/, '');
    if (!isLoopbackHttpTarget(handler.proxy)) {
      return {
        ok: false,
        staleRouteWarning:
          'Tuyến hiện tại không trỏ về loopback của DoReMi; đã đóng Gateway cục bộ mà không sửa cấu hình Tailscale.',
      };
    }
    if (actualProxyNorm !== expectedProxyNorm) {
      return {
        ok: false,
        staleRouteWarning:
          'Phát hiện tuyến Funnel đang trỏ về cổng loopback khác không thuộc phiên sở hữu của DoReMi; đã đóng Gateway cục bộ và giữ nguyên cấu hình Tailscale.',
      };
    }

    // The CLI applies "off" to the current node name, which may differ from a
    // persisted origin after a rename or profile switch.
    const nodeStatus = await this.cli.exec(['status', '--json'], { signal });
    if (!nodeStatus.ok || parseTailscaleStatusJson(nodeStatus.stdout)?.dnsName !== originInfo.hostname) {
      return {
        ok: false,
        staleRouteWarning: 'Không xác nhận được tên máy Tailscale khớp với tuyến Funnel đã lưu.',
      };
    }

    const offRes = await this.cli.exec(
      [
        'funnel',
        `--https=${ownedRoute.publicPort}`,
        `--set-path=${ownedRoute.mountPath}`,
        'off',
      ],
      { timeoutMs: 10_000, signal },
    );

    if (!offRes.ok) {
      return {
        ok: false,
        staleRouteWarning:
          'Gateway cục bộ của DoReMi đã đóng hoàn toàn (không thể truy cập nhạc), nhưng lệnh gỡ tuyến Tailscale Funnel chưa hoàn tất.',
      };
    }

    // Post-off verification: confirm the owned handler is actually absent from Serve/Funnel config
    const postRes = await this.cli.exec(['funnel', 'status', '--json'], { signal });
    if (!postRes.ok) {
      return {
        ok: false,
        staleRouteWarning:
          'Gateway cục bộ đã đóng an toàn, nhưng chưa thể kiểm tra lại trạng thái sau khi tắt tuyến Tailscale Funnel.',
      };
    }
    const parsedPost = parseServeConfigPortsStrict(
      postRes.stdout,
      originInfo.hostname,
    );
    if (!parsedPost.ok || parsedPost.ports[ownedRoute.publicPort]?.handlers[ownedRoute.mountPath]) {
      return {
        ok: false,
        staleRouteWarning:
          'Gateway cục bộ đã đóng an toàn, nhưng tuyến Tailscale Funnel vẫn còn tồn tại hoặc chưa xác nhận xóa sạch.',
      };
    }

    return { ok: true, staleRouteWarning: null };
  }

  async reconcileStaleOwnedRoute(
    persistedRoute: RemoteOwnedRouteRecord | null,
    signal?: AbortSignal,
  ): Promise<RemoteDeactivationResult> {
    if (!persistedRoute) {
      return { ok: true, staleRouteWarning: null };
    }
    return this.deactivateOwnedRoute(persistedRoute, signal);
  }
}
