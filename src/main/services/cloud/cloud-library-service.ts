import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type {
  CloudDriveFileItem,
  CloudFolderRecord,
  CloudProviderAdapter,
  CloudTrackRecord,
} from '../../../shared/contracts/cloud-drive';
import { makeGdriveTrackId, parseGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import type { ResolvedTrackLyrics } from '../../../shared/types/track';
import { scanMoovContainer } from '../alac-decoder';
import { parseLrcContent } from '../../../shared/utils/lyrics-parser';

const SUPPORTED_CLOUD_AUDIO_EXTS = new Set([
  '.flac',
  '.alac',
  '.m4a',
  '.mp4',
  '.wav',
  '.aiff',
  '.aif',
  '.mp3',
  '.ogg',
  '.opus',
  '.aac',
  '.wv',
  '.ape',
]);

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const SIDECAR_COVER_NAMES = new Set(['cover.jpg', 'cover.jpeg', 'cover.png', 'folder.jpg', 'folder.jpeg', 'folder.png', 'front.jpg', 'front.png']);

function isSupportedAudioFile(item: CloudDriveFileItem): boolean {
  if (item.mimeType === FOLDER_MIME || item.mimeType === SHORTCUT_MIME) return false;
  const ext = path.extname(item.name).toLowerCase();
  return SUPPORTED_CLOUD_AUDIO_EXTS.has(ext) || item.mimeType.startsWith('audio/');
}

function inferContainerFromName(name: string): string | null {
  const ext = path.extname(name).toLowerCase().replace(/^\./, '');
  return ext || null;
}

function normalizeSidecarName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export class CloudLibraryService {
  private readonly db: Database.Database;
  private readonly provider: CloudProviderAdapter;
  private readonly artworkCacheDir: string | null;
  private readonly lyricsCacheDir: string | null;
  private readonly artworkMemCache = new Map<string, { buffer: Buffer; mimeType: string }>();
  private readonly lyricsMemCache = new Map<string, string>();
  private readonly sidecarCoverByFolder = new Map<string, string>();
  private readonly scannedFiles = new Map<string, { parentId: string; name: string }>();
  private readonly sidecarLyricsByTrackBase = new Map<string, { fileId: string; format: 'lrc' | 'txt' }>();

  constructor(options: {
    db: Database.Database;
    provider: CloudProviderAdapter;
    userDataDir?: string;
  }) {
    this.db = options.db;
    this.provider = options.provider;
    this.artworkCacheDir = options.userDataDir
      ? path.join(options.userDataDir, 'cloud-cache', 'artwork')
      : null;
    this.lyricsCacheDir = options.userDataDir
      ? path.join(options.userDataDir, 'cloud-cache', 'lyrics')
      : null;
  }

  private safeKey(accountId: string, fileId: string): string {
    return `${accountId}_${fileId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  private storeArtworkCache(accountId: string, fileId: string, buffer: Buffer, mimeType: string): void {
    const key = this.safeKey(accountId, fileId);
    if (this.artworkMemCache.size >= 128) {
      const oldest = this.artworkMemCache.keys().next().value;
      if (oldest) this.artworkMemCache.delete(oldest);
    }
    this.artworkMemCache.set(key, { buffer, mimeType });
    if (this.artworkCacheDir) {
      try {
        fs.mkdirSync(this.artworkCacheDir, { recursive: true });
        fs.writeFileSync(path.join(this.artworkCacheDir, `${key}.bin`), buffer);
        fs.writeFileSync(path.join(this.artworkCacheDir, `${key}.mime`), mimeType, 'utf8');
      } catch {
        // non-fatal disk cache write failure
      }
    }
  }

  private storeLyricsCache(accountId: string, fileId: string, rawText: string): void {
    const key = this.safeKey(accountId, fileId);
    if (this.lyricsMemCache.size >= 256) {
      const oldest = this.lyricsMemCache.keys().next().value;
      if (oldest) this.lyricsMemCache.delete(oldest);
    }
    this.lyricsMemCache.set(key, rawText);
    if (this.lyricsCacheDir) {
      try {
        fs.mkdirSync(this.lyricsCacheDir, { recursive: true });
        fs.writeFileSync(path.join(this.lyricsCacheDir, `${key}.txt`), rawText, 'utf8');
      } catch {
        // non-fatal
      }
    }
  }

  addFolder(accountId: string, folderId: string, folderName: string): CloudFolderRecord {
    const cleanFolderId = folderId.trim();
    const cleanName = folderName.trim() || cleanFolderId;
    if (!cleanFolderId || cleanFolderId.includes('/') || cleanFolderId.includes('..')) {
      throw new Error('Folder ID Google Drive không hợp lệ.');
    }
    const id = `${accountId}:${cleanFolderId}`;
    this.db
      .prepare(
        `INSERT INTO cloud_folders (id, account_id, folder_id, folder_name, status)
         VALUES (?, ?, ?, ?, 'active')
         ON CONFLICT(account_id, folder_id) DO UPDATE SET
           folder_name = excluded.folder_name,
           status = 'active'`,
      )
      .run(id, accountId, cleanFolderId, cleanName);

    return {
      id,
      accountId,
      folderId: cleanFolderId,
      folderName: cleanName,
      lastSyncToken: null,
      lastScannedAt: null,
      status: 'active',
    };
  }

  removeFolder(accountId: string, folderId: string): boolean {
    const res = this.db
      .prepare('DELETE FROM cloud_folders WHERE account_id = ? AND folder_id = ?')
      .run(accountId, folderId);
    this.db
      .prepare('DELETE FROM cloud_tracks WHERE account_id = ? AND folder_id = ?')
      .run(accountId, folderId);
    return res.changes > 0;
  }

  listFolders(accountId?: string): CloudFolderRecord[] {
    const rows = accountId
      ? (this.db
          .prepare('SELECT id, account_id, folder_id, folder_name, last_sync_token, last_scanned_at, status FROM cloud_folders WHERE account_id = ?')
          .all(accountId) as Array<{
          id: string;
          account_id: string;
          folder_id: string;
          folder_name: string;
          last_sync_token: string | null;
          last_scanned_at: string | null;
          status: 'active' | 'unavailable';
        }>)
      : (this.db
          .prepare('SELECT id, account_id, folder_id, folder_name, last_sync_token, last_scanned_at, status FROM cloud_folders')
          .all() as Array<{
          id: string;
          account_id: string;
          folder_id: string;
          folder_name: string;
          last_sync_token: string | null;
          last_scanned_at: string | null;
          status: 'active' | 'unavailable';
        }>);

    return rows.map((r) => ({
      id: r.id,
      accountId: r.account_id,
      folderId: r.folder_id,
      folderName: r.folder_name,
      lastSyncToken: r.last_sync_token,
      lastScannedAt: r.last_scanned_at,
      status: r.status,
    }));
  }

  listTracks(accountId?: string): CloudTrackRecord[] {
    const sql = accountId
      ? `SELECT ct.*,
           EXISTS(SELECT 1 FROM cloud_cache_entries c WHERE c.account_id = ct.account_id AND c.file_id = ct.file_id AND c.is_pinned_offline = 1 AND c.is_complete = 1) AS is_pinned,
           EXISTS(SELECT 1 FROM cloud_cache_entries c WHERE c.account_id = ct.account_id AND c.file_id = ct.file_id AND c.is_complete = 1) AS is_cached
         FROM cloud_tracks ct WHERE ct.account_id = ? ORDER BY ct.title COLLATE NOCASE ASC`
      : `SELECT ct.*,
           EXISTS(SELECT 1 FROM cloud_cache_entries c WHERE c.account_id = ct.account_id AND c.file_id = ct.file_id AND c.is_pinned_offline = 1 AND c.is_complete = 1) AS is_pinned,
           EXISTS(SELECT 1 FROM cloud_cache_entries c WHERE c.account_id = ct.account_id AND c.file_id = ct.file_id AND c.is_complete = 1) AS is_cached
         FROM cloud_tracks ct ORDER BY ct.title COLLATE NOCASE ASC`;

    const rows = (accountId ? this.db.prepare(sql).all(accountId) : this.db.prepare(sql).all()) as Array<{
      track_id: string;
      account_id: string;
      file_id: string;
      folder_id: string;
      revision_id: string | null;
      title: string;
      artist: string | null;
      album: string | null;
      album_artist: string | null;
      track_number: number | null;
      disc_number: number | null;
      genre: string | null;
      release_year: number | null;
      duration_ms: number | null;
      codec: string | null;
      container: string | null;
      sample_rate_hz: number | null;
      bit_depth: number | null;
      channels: number | null;
      file_size_bytes: number | null;
      md5_checksum: string | null;
      mime_type: string | null;
      status: CloudTrackRecord['status'];
      updated_at: string;
      is_pinned: number;
      is_cached: number;
    }>;

    return rows.map((r) => ({
      trackId: r.track_id,
      accountId: r.account_id,
      fileId: r.file_id,
      folderId: r.folder_id,
      revisionId: r.revision_id,
      title: r.title,
      artist: r.artist,
      album: r.album,
      albumArtist: r.album_artist,
      trackNumber: r.track_number,
      discNumber: r.disc_number,
      genre: r.genre,
      releaseYear: r.release_year,
      durationMs: r.duration_ms,
      codec: r.codec,
      container: r.container,
      sampleRateHz: r.sample_rate_hz,
      bitDepth: r.bit_depth,
      channels: r.channels,
      fileSizeBytes: r.file_size_bytes,
      md5Checksum: r.md5_checksum,
      mimeType: r.mime_type,
      status: r.status,
      isPinnedOffline: r.is_pinned === 1,
      isCachedComplete: r.is_cached === 1,
      updatedAt: r.updated_at,
    }));
  }

  private async readRange(accountId: string, fileId: string, start: number, size: number) {
    const response = await this.provider.fetchMediaRange(accountId, fileId, `bytes=${start}-${start + size - 1}`);
    const { body } = response;
    if (response.status !== 206 && !(response.status === 200 && start === 0)) {
      if (!Buffer.isBuffer(body)) await body.cancel();
      return { buffer: Buffer.alloc(0), headers: response.headers };
    }
    if (Buffer.isBuffer(body)) return { buffer: body.subarray(0, size), headers: response.headers };
    const reader = body.getReader();
    const parts: Buffer[] = [];
    let remaining = size;
    try {
      while (remaining > 0) {
        const { done, value } = await reader.read();
        if (done) break;
        const part = Buffer.from(value.subarray(0, remaining));
        parts.push(part);
        remaining -= part.length;
      }
      if (remaining === 0) await reader.cancel();
    } finally {
      reader.releaseLock();
    }
    return { buffer: Buffer.concat(parts), headers: response.headers };
  }

  private async extractBoundedMetadata(
    accountId: string,
    file: CloudDriveFileItem,
  ): Promise<{
    title: string;
    artist: string | null;
    album: string | null;
    albumArtist: string | null;
    trackNumber: number | null;
    discNumber: number | null;
    genre: string | null;
    releaseYear: number | null;
    durationMs: number | null;
    codec: string | null;
    container: string | null;
    sampleRateHz: number | null;
    bitDepth: number | null;
    channels: number | null;
  }> {
    const fallbackTitle = path.basename(file.name, path.extname(file.name)) || file.name;
    const container = inferContainerFromName(file.name);
    let result = {
      title: fallbackTitle,
      artist: null as string | null,
      album: null as string | null,
      albumArtist: null as string | null,
      trackNumber: null as number | null,
      discNumber: null as number | null,
      genre: null as string | null,
      releaseYear: null as number | null,
      durationMs: null as number | null,
      codec: null as string | null,
      container,
      sampleRateHz: null as number | null,
      bitDepth: null as number | null,
      channels: null as number | null,
    };

    try {
      const headBuf = (await this.readRange(accountId, file.id, 0, 262144)).buffer;
      if (headBuf.length > 0) {
        const mm = await import('music-metadata');
        let parsed = await mm.parseBuffer(
          headBuf,
          { mimeType: file.mimeType, size: file.sizeBytes ?? undefined },
          { duration: true },
        );
        // For MP4/ALAC/M4A where moov atom sits at file tail, perform one bounded tail read if needed
        if (
          (!parsed.format.duration || !parsed.format.codec) &&
          (container === 'm4a' || container === 'mp4' || container === 'alac') &&
          file.sizeBytes &&
          file.sizeBytes > 262144
        ) {
          const tailStart = Math.max(0, file.sizeBytes - 262144);
          const tailBuf = (await this.readRange(accountId, file.id, tailStart, 262144)).buffer;
          if (tailBuf.length > 0) {
            try {
              const tailParsed = await mm.parseBuffer(
                tailBuf,
                { mimeType: file.mimeType, size: file.sizeBytes },
                { duration: true },
              );
              if (tailParsed.common.title || tailParsed.format.duration) {
                parsed = tailParsed;
              }
            } catch {
              // keep head parse
            }
          }
        }
        if (!result.codec && (container === 'm4a' || container === 'mp4' || container === 'alac')) {
          const moovHead = scanMoovContainer(headBuf, 0, headBuf.length);
          if (moovHead && moovHead.codec !== 'unknown') {
            result.codec = moovHead.codec.toUpperCase();
            result.sampleRateHz = result.sampleRateHz ?? (moovHead.sampleRateHz || null);
            result.bitDepth = result.bitDepth ?? (moovHead.bitDepth || null);
            result.channels = result.channels ?? (moovHead.channels || null);
          } else if (file.sizeBytes && file.sizeBytes > 262144) {
            const tailStart = Math.max(0, file.sizeBytes - 262144);
            const tailBuf = (await this.readRange(accountId, file.id, tailStart, 262144)).buffer;
            if (tailBuf.length > 0) {
              const moovTail = scanMoovContainer(tailBuf, 0, tailBuf.length);
              if (moovTail && moovTail.codec !== 'unknown') {
                result.codec = moovTail.codec.toUpperCase();
                result.sampleRateHz = result.sampleRateHz ?? (moovTail.sampleRateHz || null);
                result.bitDepth = result.bitDepth ?? (moovTail.bitDepth || null);
                result.channels = result.channels ?? (moovTail.channels || null);
              }
            }
          }
        }
        if (parsed.common.title) result.title = parsed.common.title;
        if (parsed.common.artist) result.artist = parsed.common.artist;
        if (parsed.common.album) result.album = parsed.common.album;
        if (parsed.common.albumartist) result.albumArtist = parsed.common.albumartist;
        if (parsed.common.track?.no) result.trackNumber = parsed.common.track.no;
        if (parsed.common.disk?.no) result.discNumber = parsed.common.disk.no;
        if (parsed.common.genre?.[0]) result.genre = parsed.common.genre[0];
        if (parsed.common.year) result.releaseYear = parsed.common.year;
        if (parsed.format.duration) result.durationMs = Math.round(parsed.format.duration * 1000);
        if (parsed.format.codec) result.codec = parsed.format.codec.toLowerCase();
        if (parsed.format.container) result.container = parsed.format.container.toLowerCase();
        if (parsed.format.sampleRate) result.sampleRateHz = parsed.format.sampleRate;
        if (parsed.format.bitsPerSample) result.bitDepth = parsed.format.bitsPerSample;
        if (parsed.format.numberOfChannels) result.channels = parsed.format.numberOfChannels;

        const pic = parsed.common.picture?.[0];
        if (pic?.data && pic.data.length > 0) {
          this.storeArtworkCache(accountId, file.id, Buffer.from(pic.data), pic.format || 'image/jpeg');
        }
        const rawLyrics = parsed.common.lyrics?.[0];
        const lyricText =
          typeof rawLyrics === 'string'
            ? rawLyrics
            : rawLyrics?.text?.trim() || rawLyrics?.syncText?.flatMap(({ timestamp, text }) => {
                if (rawLyrics.timeStampFormat === mm.TimestampFormat.mpegFrameNumber) return [text];
                if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp < 0) return [];
                const cs = Math.floor(timestamp / 10);
                const pad = (n: number) => String(n).padStart(2, '0');
                return [`[${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}]${text}`];
              }).join('\n') || '';
        if (lyricText.trim().length > 0) {
          this.storeLyricsCache(accountId, file.id, lyricText);
        }
      }
    } catch {
      // Fall back cleanly to filename without fabricating codec/quality
    }
    return result;
  }

  async scanAccountFolders(
    accountId: string,
    options?: { signal?: AbortSignal; extractMetadata?: boolean },
  ): Promise<{ scannedFolders: number; indexedTracks: number }> {
    const folders = this.listFolders(accountId).filter((f) => f.status === 'active');
    let scannedFolders = 0;
    let indexedTracks = 0;

    for (const rootFolder of folders) {
      if (options?.signal?.aborted) break;
      const visitedFolderIds = new Set<string>();
      const queue: string[] = [rootFolder.folderId];
      const discoveredFileIds = new Set<string>();

      while (queue.length > 0) {
        if (options?.signal?.aborted) break;
        const currentFolderId = queue.shift()!;
        if (visitedFolderIds.has(currentFolderId)) continue;
        visitedFolderIds.add(currentFolderId);
        scannedFolders += 1;

        let pageToken: string | undefined;
        do {
          if (options?.signal?.aborted) break;
          const page = await this.provider.listFolderChildren(accountId, currentFolderId, pageToken);
          pageToken = page.nextPageToken;

          for (const item of page.files) {
            if (item.trashed) continue;
            if (item.mimeType === FOLDER_MIME) {
              if (!visitedFolderIds.has(item.id)) {
                queue.push(item.id);
              }
              continue;
            }
            const lowerName = item.name.toLowerCase();
            if (SIDECAR_COVER_NAMES.has(lowerName) && !this.sidecarCoverByFolder.has(`${accountId}:${currentFolderId}`)) {
              this.sidecarCoverByFolder.set(`${accountId}:${currentFolderId}`, item.id);
              continue;
            }
            if (lowerName.endsWith('.lrc') || lowerName.endsWith('.txt')) {
              const base = path.basename(lowerName, path.extname(lowerName));
              const fmt: 'lrc' | 'txt' = lowerName.endsWith('.lrc') ? 'lrc' : 'txt';
              const key = `${accountId}:${currentFolderId}:${normalizeSidecarName(base)}`;
              if (fmt === 'lrc' || !this.sidecarLyricsByTrackBase.has(key)) {
                this.sidecarLyricsByTrackBase.set(key, { fileId: item.id, format: fmt });
              }
              continue;
            }
            // Shortcuts: do not expand shortcut folders outside selected application boundary
            if (item.mimeType === SHORTCUT_MIME) {
              continue;
            }
            if (!isSupportedAudioFile(item)) continue;

            discoveredFileIds.add(item.id);
            const trackId = makeGdriveTrackId(accountId, item.id);
            this.scannedFiles.set(trackId, { parentId: currentFolderId, name: item.name });
            const existing = this.db
              .prepare('SELECT revision_id FROM cloud_tracks WHERE track_id = ?')
              .get(trackId) as { revision_id: string | null } | undefined;

            const needsRemoteMeta =
              options?.extractMetadata !== false &&
              (!existing || existing.revision_id !== (item.headRevisionId ?? null));

            const meta = needsRemoteMeta
              ? await this.extractBoundedMetadata(accountId, item)
              : !existing
                ? {
                    title: path.basename(item.name, path.extname(item.name)) || item.name,
                    artist: null,
                    album: null,
                    albumArtist: null,
                    trackNumber: null,
                    discNumber: null,
                    genre: null,
                    releaseYear: null,
                    durationMs: null,
                    codec: null,
                    container: inferContainerFromName(item.name),
                    sampleRateHz: null,
                    bitDepth: null,
                    channels: null,
                  }
                : null;

            const now = new Date().toISOString();
            if (meta) {
              this.db
                .prepare(
                  `INSERT INTO cloud_tracks (
                     track_id, account_id, file_id, folder_id, revision_id,
                     title, artist, album, album_artist, track_number, disc_number, genre, release_year,
                     duration_ms, codec, container, sample_rate_hz, bit_depth, channels,
                     file_size_bytes, md5_checksum, mime_type, status, updated_at
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
                   ON CONFLICT(track_id) DO UPDATE SET
                     folder_id = excluded.folder_id,
                     revision_id = excluded.revision_id,
                     title = excluded.title,
                     artist = COALESCE(excluded.artist, cloud_tracks.artist),
                     album = COALESCE(excluded.album, cloud_tracks.album),
                     album_artist = COALESCE(excluded.album_artist, cloud_tracks.album_artist),
                     track_number = COALESCE(excluded.track_number, cloud_tracks.track_number),
                     disc_number = COALESCE(excluded.disc_number, cloud_tracks.disc_number),
                     genre = COALESCE(excluded.genre, cloud_tracks.genre),
                     release_year = COALESCE(excluded.release_year, cloud_tracks.release_year),
                     duration_ms = COALESCE(excluded.duration_ms, cloud_tracks.duration_ms),
                     codec = COALESCE(excluded.codec, cloud_tracks.codec),
                     container = COALESCE(excluded.container, cloud_tracks.container),
                     sample_rate_hz = COALESCE(excluded.sample_rate_hz, cloud_tracks.sample_rate_hz),
                     bit_depth = COALESCE(excluded.bit_depth, cloud_tracks.bit_depth),
                     channels = COALESCE(excluded.channels, cloud_tracks.channels),
                     file_size_bytes = excluded.file_size_bytes,
                     md5_checksum = excluded.md5_checksum,
                     mime_type = excluded.mime_type,
                     status = 'available',
                     updated_at = excluded.updated_at`,
                )
                .run(
                  trackId,
                  accountId,
                  item.id,
                  rootFolder.folderId,
                  item.headRevisionId ?? null,
                  meta.title,
                  meta.artist,
                  meta.album,
                  meta.albumArtist,
                  meta.trackNumber,
                  meta.discNumber,
                  meta.genre,
                  meta.releaseYear,
                  meta.durationMs,
                  meta.codec,
                  meta.container,
                  meta.sampleRateHz,
                  meta.bitDepth,
                  meta.channels,
                  item.sizeBytes ?? null,
                  item.md5Checksum ?? null,
                  item.mimeType,
                  now,
                );
            } else {
              this.db
                .prepare("UPDATE cloud_tracks SET status = 'available', updated_at = ? WHERE track_id = ?")
                .run(now, trackId);
            }
            indexedTracks += 1;
          }
        } while (pageToken);
      }

      if (!options?.signal?.aborted) {
        const startToken = await this.provider.getChangesStartPageToken(accountId).catch(() => null);
        this.db
          .prepare('UPDATE cloud_folders SET last_scanned_at = ?, last_sync_token = COALESCE(?, last_sync_token) WHERE id = ?')
          .run(new Date().toISOString(), startToken, rootFolder.id);
      }
    }

    return { scannedFolders, indexedTracks };
  }

  async syncIncrementalChanges(accountId: string): Promise<{ updated: number; removed: number; fullRescanFallback: boolean }> {
    const folders = this.listFolders(accountId).filter((f) => f.status === 'active');
    const token = folders.find((f) => f.lastSyncToken)?.lastSyncToken;
    if (!token) {
      const scan = await this.scanAccountFolders(accountId);
      return { updated: scan.indexedTracks, removed: 0, fullRescanFallback: true };
    }

    let pageToken: string | undefined = token;
    let newStartToken: string | undefined;
    let updated = 0;
    let removed = 0;

    try {
      while (pageToken) {
        const page = await this.provider.listChanges(accountId, pageToken);
        for (const change of page.changes) {
          const trackId = makeGdriveTrackId(accountId, change.fileId);
          if (change.removed || change.file?.trashed) {
            this.scannedFiles.delete(trackId);
            const res = this.db
              .prepare("UPDATE cloud_tracks SET status = 'trashed', updated_at = ? WHERE track_id = ?")
              .run(new Date().toISOString(), trackId);
            if (res.changes > 0) removed += 1;
          } else if (change.file && isSupportedAudioFile(change.file)) {
            const existing = this.db
              .prepare('SELECT folder_id FROM cloud_tracks WHERE track_id = ?')
              .get(trackId) as { folder_id: string } | undefined;
            if (existing) {
              const parentId = change.file.parents?.[0] ?? this.scannedFiles.get(trackId)?.parentId;
              if (parentId) this.scannedFiles.set(trackId, { parentId, name: change.file.name });
              const title = path.basename(change.file.name, path.extname(change.file.name)) || change.file.name;
              this.db
                .prepare(
                  `UPDATE cloud_tracks
                   SET revision_id = ?, title = ?, file_size_bytes = ?, md5_checksum = ?, status = 'available', updated_at = ?
                   WHERE track_id = ?`,
                )
                .run(
                  change.file.headRevisionId ?? null,
                  title,
                  change.file.sizeBytes ?? null,
                  change.file.md5Checksum ?? null,
                  new Date().toISOString(),
                  trackId,
                );
              updated += 1;
            }
          }
        }
        pageToken = page.nextPageToken;
        if (page.newStartPageToken) newStartToken = page.newStartPageToken;
      }

      if (newStartToken) {
        this.db
          .prepare('UPDATE cloud_folders SET last_sync_token = ?, last_scanned_at = ? WHERE account_id = ?')
          .run(newStartToken, new Date().toISOString(), accountId);
      }
      return { updated, removed, fullRescanFallback: false };
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 410 || status === 400) {
        const scan = await this.scanAccountFolders(accountId);
        return { updated: scan.indexedTracks, removed: 0, fullRescanFallback: true };
      }
      throw err;
    }
  }

  private async recoverEmbeddedMetadata(accountId: string, fileId: string): Promise<void> {
    try {
      const file = await this.provider.getFileMetadata(accountId, fileId);
      if (file.id === fileId && !file.trashed) await this.extractBoundedMetadata(accountId, file);
    } catch {
      // The provider may be offline when a previously indexed track is opened.
    }
  }

  async getCloudArtworkData(
    accountId: string,
    fileId: string,
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const key = this.safeKey(accountId, fileId);
    const mem = this.artworkMemCache.get(key);
    if (mem) return mem;

    if (this.artworkCacheDir) {
      const binPath = path.join(this.artworkCacheDir, `${key}.bin`);
      const mimePath = path.join(this.artworkCacheDir, `${key}.mime`);
      if (fs.existsSync(binPath)) {
        try {
          const buffer = fs.readFileSync(binPath);
          const mimeType = fs.existsSync(mimePath) ? fs.readFileSync(mimePath, 'utf8').trim() : 'image/jpeg';
          this.artworkMemCache.set(key, { buffer, mimeType });
          return { buffer, mimeType };
        } catch {
          // ignore
        }
      }
    }

    // Check folder sidecar cover if indexed
    const row = this.db
      .prepare('SELECT folder_id FROM cloud_tracks WHERE account_id = ? AND file_id = ?')
      .get(accountId, fileId) as { folder_id: string } | undefined;
    const scanned = this.scannedFiles.get(makeGdriveTrackId(accountId, fileId));
    const sidecarFileId = row && scanned ? this.sidecarCoverByFolder.get(`${accountId}:${scanned.parentId}`) : undefined;
    if (sidecarFileId) {
      try {
        const { buffer, headers } = await this.readRange(accountId, sidecarFileId, 0, 1048576);
        if (buffer.length > 0) {
          const mimeType = headers['content-type'] || 'image/jpeg';
          this.storeArtworkCache(accountId, fileId, buffer, mimeType);
          return { buffer, mimeType };
        }
      } catch {
        // ignore sidecar fetch failure
      }
    }
    if (row) await this.recoverEmbeddedMetadata(accountId, fileId);
    return this.artworkMemCache.get(key) ?? null;
  }

  async getCloudTrackLyrics(trackId: string): Promise<ResolvedTrackLyrics> {
    const empty: ResolvedTrackLyrics = {
      trackId,
      source: 'none',
      format: 'none',
      rawContent: '',
      timedLines: [],
      plainLines: [],
      hasCustomLyrics: false,
      sidecarPath: null,
    };
    const parsedId = parseGdriveTrackId(trackId);
    if (!parsedId) return empty;
    const { accountId, fileId } = parsedId;
    const key = this.safeKey(accountId, fileId);

    const buildFromRaw = (raw: string, source: 'sidecar' | 'embedded'): ResolvedTrackLyrics => {
      const cleaned = raw.replace(/^\uFEFF/, '');
      const lrc = parseLrcContent(cleaned);
      if (lrc.lines.length > 0) {
        return {
          trackId,
          source,
          format: 'lrc',
          rawContent: cleaned,
          timedLines: lrc.lines.map((l) => ({ timeSec: l.timeSec, text: l.text })),
          plainLines: lrc.lines.map((l) => l.text),
          hasCustomLyrics: false,
          sidecarPath: null,
        };
      }
      const plainLines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      return {
        trackId,
        source,
        format: plainLines.length > 0 ? 'txt' : 'none',
        rawContent: cleaned,
        timedLines: [],
        plainLines,
        hasCustomLyrics: false,
        sidecarPath: null,
      };
    };

    // Sidecars are indexed within the actual scanned parent, including nested folders.
    const row = this.db
      .prepare('SELECT title FROM cloud_tracks WHERE track_id = ?')
      .get(trackId) as { title: string } | undefined;
    const scanned = this.scannedFiles.get(trackId);
    if (row && scanned) {
      const stem = path.basename(scanned.name, path.extname(scanned.name));
      const matches = [stem, row.title].map(name => this.sidecarLyricsByTrackBase.get(
        `${accountId}:${scanned.parentId}:${normalizeSidecarName(name)}`,
      ));
      const sidecar = matches.find(item => item?.format === 'lrc') ?? matches.find(item => item);
      if (sidecar) {
        try {
          const { buffer } = await this.readRange(accountId, sidecar.fileId, 0, 262144);
          const text = buffer.toString('utf8');
          if (text.trim()) return buildFromRaw(text, 'sidecar');
        } catch {
          // fallback to embedded
        }
      }
    }

    // 2. Check cached embedded lyrics
    const mem = this.lyricsMemCache.get(key);
    if (mem) return buildFromRaw(mem, 'embedded');
    if (this.lyricsCacheDir) {
      const txtPath = path.join(this.lyricsCacheDir, `${key}.txt`);
      if (fs.existsSync(txtPath)) {
        try {
          const raw = fs.readFileSync(txtPath, 'utf8');
          if (raw.trim().length > 0) {
            this.lyricsMemCache.set(key, raw);
            return buildFromRaw(raw, 'embedded');
          }
        } catch {
          // ignore
        }
      }
    }
    if (row) await this.recoverEmbeddedMetadata(accountId, fileId);
    const recovered = this.lyricsMemCache.get(key);
    return recovered ? buildFromRaw(recovered, 'embedded') : empty;
  }
}
