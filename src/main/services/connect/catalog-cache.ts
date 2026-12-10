import fs from 'node:fs';
import path from 'node:path';
import type { RemoteTrackDto } from '../../../shared/types/connect';

const CATALOG_CACHE_SCHEMA_VERSION = 1;
const MAX_CACHED_TRACKS = 50_000;

export interface CachedHostCatalog {
  schemaVersion: number;
  hostId: string;
  summaryUpdatedAt: string | null;
  savedAtMs: number;
  tracks: RemoteTrackDto[];
}

function sanitizeHostId(hostId: string): string | null {
  const clean = hostId.trim().toLowerCase();
  if (!/^[a-z0-9-]{8,64}$/.test(clean)) {
    return null;
  }
  return clean;
}

/**
 * Persistent metadata-only cache for synced Remote Host catalogs.
 * Stores no tokens, no temporary URLs, and no audio files.
 */
export class ConnectCatalogCache {
  private readonly dirPath: string;

  constructor(dirPath: string) {
    this.dirPath = dirPath;
  }

  private getFilePath(hostId: string): string | null {
    const clean = sanitizeHostId(hostId);
    if (!clean) return null;
    return path.join(this.dirPath, `${clean}.json`);
  }

  load(hostId: string): CachedHostCatalog | null {
    const filePath = this.getFilePath(hostId);
    if (!filePath) return null;
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CachedHostCatalog>;
      if (
        !parsed ||
        parsed.schemaVersion !== CATALOG_CACHE_SCHEMA_VERSION ||
        typeof parsed.hostId !== 'string' ||
        parsed.hostId.toLowerCase() !== hostId.trim().toLowerCase() ||
        !Array.isArray(parsed.tracks)
      ) {
        this.remove(hostId);
        return null;
      }
      const tracks = parsed.tracks.filter(
        (t): t is RemoteTrackDto =>
          Boolean(t && typeof t === 'object' && typeof t.trackId === 'string' && typeof t.title === 'string'),
      );
      return {
        schemaVersion: CATALOG_CACHE_SCHEMA_VERSION,
        hostId: parsed.hostId.toLowerCase(),
        summaryUpdatedAt: typeof parsed.summaryUpdatedAt === 'string' ? parsed.summaryUpdatedAt : null,
        savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : Date.now(),
        tracks: tracks.slice(0, MAX_CACHED_TRACKS),
      };
    } catch {
      this.remove(hostId);
      return null;
    }
  }

  save(hostId: string, summaryUpdatedAt: string | null, tracks: readonly RemoteTrackDto[]): boolean {
    const filePath = this.getFilePath(hostId);
    if (!filePath) return false;
    try {
      fs.mkdirSync(this.dirPath, { recursive: true });
      const payload: CachedHostCatalog = {
        schemaVersion: CATALOG_CACHE_SCHEMA_VERSION,
        hostId: hostId.trim().toLowerCase(),
        summaryUpdatedAt,
        savedAtMs: Date.now(),
        tracks: tracks.slice(0, MAX_CACHED_TRACKS),
      };
      const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpPath, filePath);
      return true;
    } catch {
      return false;
    }
  }

  remove(hostId: string): void {
    const filePath = this.getFilePath(hostId);
    if (!filePath) return;
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore cleanup error
    }
  }
}
