import fs from 'node:fs';
import path from 'node:path';
import type { UpdateChannel, UpdateReleaseNotes } from '../../../shared/types/update';
import { TRUSTED_UPDATE_HOSTS } from '../../../shared/types/update';

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
}

const SEMVER_REGEX =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function parseSemver(version: string): SemverParts | null {
  const match = SEMVER_REGEX.exec((version || '').trim());
  if (!match) return null;
  const prerelease = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return a.localeCompare(b);
  }
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa.prerelease[i];
    const y = pb.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNum = typeof x === 'number';
    const yNum = typeof y === 'number';
    if (xNum && yNum) return x > y ? 1 : -1;
    if (xNum) return -1;
    if (yNum) return 1;
    return String(x) > String(y) ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const pc = parseSemver(candidate);
  const pcur = parseSemver(current);
  if (!pc || !pcur) return false;
  return compareSemver(candidate, current) > 0;
}

export function isVersionAllowedForChannel(version: string, channel: UpdateChannel): boolean {
  const parsed = parseSemver(version);
  if (!parsed) return false;
  if (parsed.prerelease.length === 0) return true;

  const tag = String(parsed.prerelease[0]).toLowerCase();
  if (channel === 'stable') {
    return false;
  }
  if (channel === 'beta') {
    return tag === 'beta' || tag === 'rc';
  }
  return tag === 'dev' || tag === 'alpha' || tag === 'beta' || tag === 'rc';
}

export function resolveFeedChannelName(channel: UpdateChannel): string {
  switch (channel) {
    case 'beta':
      return 'beta';
    case 'dev':
      return 'dev';
    default:
      return 'latest';
  }
}

export function validateTrustedUpdateUrl(
  rawUrl: string,
  options?: { allowLocalhostHttp?: boolean },
): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'URL cập nhật không hợp lệ.' };
  }

  const isLocalhost =
    parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  if (options?.allowLocalhostHttp && isLocalhost && parsed.protocol === 'http:') {
    return { ok: true, url: parsed };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: `Giao thức không an toàn (${parsed.protocol}), bắt buộc HTTPS.` };
  }

  const hostname = parsed.hostname.toLowerCase();
  const trusted = TRUSTED_UPDATE_HOSTS.some(
    (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`),
  );
  if (!trusted) {
    return { ok: false, reason: `Nguồn tải (${hostname}) không nằm trong danh sách tin cậy.` };
  }

  return { ok: true, url: parsed };
}

export function sanitizeReleaseNotesHtml(raw: string): string {
  if (!raw) return '';
  let text = raw;
  // Remove dangerous tags and their contents
  text = text.replace(/<\s*(script|iframe|object|embed|style|link|meta|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  text = text.replace(/<\s*(script|iframe|object|embed|style|link|meta|form|input|button)\b[^>]*\/?>/gi, '');
  // Strip inline event handlers (onclick=, onerror=, onload=, etc.)
  text = text.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Strip javascript: / vbscript: / data: URIs
  text = text.replace(/\b(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*')/gi, '');
  return text.trim();
}

export function normalizeReleaseNotes(
  rawNotes: string | Array<{ version: string; note: string | null }> | null | undefined,
  version: string,
  releaseName: string | null,
  releaseDate: string | null,
  sourceUrl: string | null,
): UpdateReleaseNotes | null {
  let combined = '';
  if (typeof rawNotes === 'string') {
    combined = rawNotes;
  } else if (Array.isArray(rawNotes)) {
    combined = rawNotes
      .map((entry) => `### v${entry.version}\n${entry.note ?? ''}`)
      .join('\n\n');
  }
  const trimmed = combined.trim();
  if (!trimmed) {
    return null;
  }
  const sanitizedHtml = sanitizeReleaseNotesHtml(trimmed);
  const plainMarkdown = sanitizedHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

  return {
    version,
    releaseName,
    releaseDate,
    markdown: plainMarkdown,
    sanitizedHtml,
    sourceUrl,
  };
}

export function computeDeltaSavingsPercent(
  downloadedBytes: number,
  fullInstallerBytes: number,
): number | null {
  if (!Number.isFinite(fullInstallerBytes) || fullInstallerBytes <= 0) return null;
  if (!Number.isFinite(downloadedBytes) || downloadedBytes < 0) return null;
  const raw = (1 - downloadedBytes / fullInstallerBytes) * 100;
  return Number(Math.max(0, Math.min(100, raw)).toFixed(1));
}

export function checkAvailableDiskSpace(
  targetDir: string,
  requiredBytes: number,
): { ok: boolean; availableBytes: number | null } {
  try {
    const existingDir = fs.existsSync(targetDir) ? targetDir : path.dirname(targetDir);
    const stat = fs.statfsSync(existingDir);
    const availableBytes = Number(stat.bavail) * Number(stat.bsize);
    return {
      ok: availableBytes >= requiredBytes,
      availableBytes,
    };
  } catch {
    return { ok: true, availableBytes: null };
  }
}

export function pruneUpdaterCache(
  cacheDir: string,
  options?: { maxTempAgeMs?: number },
): { removedFiles: number; reclaimedBytes: number } {
  const maxTempAgeMs = options?.maxTempAgeMs ?? 7 * 24 * 60 * 60 * 1000;
  let removedFiles = 0;
  let reclaimedBytes = 0;

  if (!cacheDir || !fs.existsSync(cacheDir)) {
    return { removedFiles, reclaimedBytes };
  }

  const now = Date.now();
  const pendingDir = path.join(cacheDir, 'pending');
  if (fs.existsSync(pendingDir)) {
    try {
      const entries = fs.readdirSync(pendingDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(pendingDir, entry.name);
        if (entry.isFile() && (entry.name.startsWith('temp-') || entry.name.endsWith('.tmp'))) {
          const stat = fs.statSync(fullPath);
          if (now - stat.mtimeMs > maxTempAgeMs) {
            fs.unlinkSync(fullPath);
            removedFiles += 1;
            reclaimedBytes += stat.size;
          }
        }
      }
    } catch {
      // Best-effort cache cleanup; never fail startup or update flow
    }
  }

  return { removedFiles, reclaimedBytes };
}
