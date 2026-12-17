import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type { BrowserWindow } from 'electron';
import type {
  RecapArchiveSummary,
  RecapExportDataFormat,
  RecapExportImageFormat,
  RecapPeriodQuery,
  RecapSmartPlaylistKind,
  RecapSnapshot,
} from '../../shared/contracts/recap';
import type { PlaylistRecord } from '../../shared/types/playlist';
import { generateRecapSnapshot } from '../../shared/utils/recap-engine';
import {
  computeRecapStatistics,
  formatRecapCsv,
  resolveRecapPeriod,
  splitMultiValueCredits,
  type RecapDailyBucketRow,
  type RecapEventInputRow,
  type RecapPriorFirstSeen,
} from '../../shared/utils/recap-statistics-engine';
import type { ArtworkService } from './artwork-service';
import type { PlaylistService } from './playlist-service';

interface EventDbRow {
  id: string;
  canonical_track_id: string;
  source_track_id: string;
  source_type: RecapEventInputRow['sourceType'];
  track_title_snapshot: string;
  artist_snapshot: string | null;
  album_snapshot: string | null;
  genre_snapshot: string | null;
  release_year: number | null;
  started_at_ms: number;
  ended_at_ms: number;
  actual_listened_ms: number;
  track_duration_ms: number | null;
  qualified_play: number;
  repeat_count: number;
  source_codec: string | null;
  source_container: string | null;
  source_sample_rate_hz: number | null;
  source_bit_depth: number | null;
  playback_engine: RecapEventInputRow['playbackEngine'];
  output_mode: RecapEventInputRow['outputMode'];
  output_sample_rate_hz: number | null;
  output_bit_depth: number | null;
  output_device_name: string | null;
  dsp_active: number | null;
  bit_perfect_verified: number | null;
  provenance: 'ecu-v11' | 'legacy-v3-backfill';
  track_exists: number | null;
}

interface BucketDbRow {
  event_id: string;
  local_date: string;
  local_hour: number;
  listened_ms: number;
}

export function sanitizeWindowsFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\s+/g, ' ').trim() || 'NOT-Recap';
}

export function getExportImageDimensions(format: RecapExportImageFormat): { width: number; height: number } {
  switch (format) {
    case 'png-square':
      return { width: 1080, height: 1080 };
    case 'png-landscape':
      return { width: 1920, height: 1080 };
    case 'png-vertical':
    default:
      return { width: 1080, height: 1920 };
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildExportStoryHtml(
  snapshot: RecapSnapshot,
  storyId: string,
  format: RecapExportImageFormat,
  artworkDataUrls: Record<string, string> = {},
): string {
  const { width, height } = getExportImageDimensions(format);
  const story = snapshot.stories.find((s) => s.id === storyId) ?? snapshot.stories[snapshot.stories.length - 1];
  const isLandscape = format === 'png-landscape';
  const isSquare = format === 'png-square';

  const rankings = story?.rankingPayload?.slice(0, isSquare ? 4 : 5) ?? [];
  const artId = story?.artworkTrackIds[0];
  const artSrc = artId ? artworkDataUrls[artId] : undefined;

  const rankingHtml = rankings
    .map(
      (r) => `
      <div class="rank-row">
        <span class="rank-num">${String(r.rank).padStart(2, '0')}</span>
        <div class="rank-meta">
          <div class="rank-title">${escapeHtml(r.title)}</div>
          ${r.subtitle ? `<div class="rank-sub">${escapeHtml(r.subtitle)}</div>` : ''}
        </div>
        <span class="rank-val">${escapeHtml(r.valueLabel)}</span>
      </div>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: #171717;
    color: #F1EDE5;
    font-family: "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif;
  }
  .canvas {
    position: relative;
    width: 100%;
    height: 100%;
    padding: ${isLandscape ? '64px 88px' : '84px 72px'};
    display: flex;
    flex-direction: ${isLandscape ? 'row' : 'column'};
    justify-content: space-between;
    gap: ${isLandscape ? '64px' : '40px'};
    background: radial-gradient(circle at 85% 15%, rgba(241, 107, 50, 0.24), transparent 55%), #171717;
  }
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.045;
    pointer-events: none;
    background-image: radial-gradient(#F1EDE5 1px, transparent 0);
    background-size: 24px 24px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid rgba(241, 237, 229, 0.2);
    padding-bottom: 24px;
  }
  .brand { font-size: 40px; font-weight: 900; letter-spacing: -0.04em; color: #F16B32; }
  .period { font-size: 22px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #F1EDE5; opacity: 0.82; }
  .main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 28px; z-index: 1; }
  .eyebrow { font-size: 22px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: #F16B32; }
  .heading { font-size: ${isLandscape ? '84px' : isSquare ? '72px' : '92px'}; font-weight: 900; line-height: 0.96; letter-spacing: -0.03em; color: #F1EDE5; word-break: break-word; }
  .subtitle { font-size: 28px; line-height: 1.4; color: rgba(241, 237, 229, 0.85); }
  .art-box { width: ${isLandscape ? '360px' : isSquare ? '300px' : '420px'}; height: ${isLandscape ? '360px' : isSquare ? '300px' : '420px'}; border: 3px solid #F1EDE5; overflow: hidden; flex-shrink: 0; background: #242424; display: flex; align-items: center; justify-content: center; }
  .art-box img { width: 100%; height: 100%; object-fit: cover; }
  .ranks { display: flex; flex-direction: column; gap: 16px; margin-top: 12px; }
  .rank-row { display: flex; align-items: center; gap: 20px; padding: 16px 20px; background: rgba(241, 237, 229, 0.06); border-left: 6px solid #F16B32; }
  .rank-num { font-size: 32px; font-weight: 900; color: #F16B32; width: 48px; }
  .rank-meta { flex: 1; min-width: 0; }
  .rank-title { font-size: 26px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rank-sub { font-size: 20px; opacity: 0.72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rank-val { font-size: 22px; font-weight: 700; color: #F1EDE5; }
  .footer { display: flex; justify-content: space-between; align-items: center; border-top: 2px solid rgba(241, 237, 229, 0.2); padding-top: 20px; font-size: 18px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.7; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="grain"></div>
    <div style="flex:1; display:flex; flex-direction:column; justify-content:space-between; min-width:0; z-index:1;">
      <div class="header">
        <span class="brand">nốt.</span>
        <span class="period">${escapeHtml(snapshot.period.labelVi)}</span>
      </div>
      <div class="main">
        <div class="eyebrow">${escapeHtml(story?.eyebrow ?? 'YOUR SOUNDTRACK')}</div>
        <div class="heading">${escapeHtml(story?.heading ?? snapshot.period.labelVi)}</div>
        <div class="subtitle">${escapeHtml(story?.subtitle ?? '')}</div>
        ${rankingHtml ? `<div class="ranks">${rankingHtml}</div>` : ''}
      </div>
      <div class="footer">
        <span>YOUR MUSIC. YOUR WORLD.</span>
        <span>${snapshot.core.totalMinutes.toLocaleString('vi-VN')} PHÚT · ${snapshot.core.qualifiedPlays} LƯỢT NGHE</span>
      </div>
    </div>
    ${artSrc ? `<div class="art-box"><img src="${artSrc}" alt="" /></div>` : ''}
  </div>
</body>
</html>`;
}

export class RecapService {
  private readonly db: Database.Database;
  private readonly playlistService?: PlaylistService;
  private readonly artworkService?: ArtworkService;
  private readonly snapshotCache = new Map<string, RecapSnapshot>();

  constructor(options: {
    db: Database.Database;
    playlistService?: PlaylistService;
    artworkService?: ArtworkService;
  }) {
    this.db = options.db;
    this.playlistService = options.playlistService;
    this.artworkService = options.artworkService;
  }

  invalidateCache(): void {
    this.snapshotCache.clear();
  }

  getRecapSnapshot(query: RecapPeriodQuery, options?: { bypassCache?: boolean; now?: Date }): RecapSnapshot {
    const cacheKey = JSON.stringify(query);
    if (!options?.bypassCache) {
      const cached = this.snapshotCache.get(cacheKey);
      if (cached) return cached;
    }

    const bounds = this.db
      .prepare('SELECT MIN(started_at_ms) AS earliest, MAX(ended_at_ms) AS latest FROM listening_events')
      .get() as { earliest: number | null; latest: number | null } | undefined;

    const earliestAtMs = bounds?.earliest ?? null;
    const latestAtMs = bounds?.latest ?? null;
    const resolved = resolveRecapPeriod(query, {
      now: options?.now,
      earliestAtMs,
      latestAtMs,
    });

    const eventRows = this.db
      .prepare(
        `SELECT le.*, CASE WHEN t.id IS NOT NULL THEN 1 ELSE 0 END AS track_exists
         FROM listening_events le
         LEFT JOIN tracks t ON t.id = le.source_track_id
         WHERE le.started_at_ms < ?`,
      )
      .all(resolved.endAtMsExclusive) as EventDbRow[];

    const events: RecapEventInputRow[] = [];
    const priorTracks = new Set<string>();
    const priorArtists = new Set<string>();
    const priorAlbums = new Set<string>();

    for (const r of eventRows) {
      if (r.started_at_ms < resolved.startAtMs) {
        if (r.qualified_play === 1 || r.actual_listened_ms > 0) {
          priorTracks.add(r.canonical_track_id);
          for (const a of splitMultiValueCredits(r.artist_snapshot)) {
            priorArtists.add(a.toLocaleLowerCase('vi'));
          }
          if (r.album_snapshot) {
            priorAlbums.add(
              `${r.album_snapshot.toLocaleLowerCase('vi')}::${(r.artist_snapshot || '').toLocaleLowerCase('vi')}`,
            );
          }
        }
      }
      events.push({
        id: r.id,
        canonicalTrackId: r.canonical_track_id,
        sourceTrackId: r.source_track_id,
        sourceType: r.source_type,
        trackTitle: r.track_title_snapshot,
        artist: r.artist_snapshot,
        album: r.album_snapshot,
        genre: r.genre_snapshot,
        releaseYear: r.release_year,
        startedAtMs: r.started_at_ms,
        endedAtMs: r.ended_at_ms,
        actualListenedMs: r.actual_listened_ms,
        trackDurationMs: r.track_duration_ms,
        qualifiedPlay: r.qualified_play === 1,
        repeatCount: r.repeat_count,
        sourceCodec: r.source_codec,
        sourceContainer: r.source_container,
        sourceSampleRateHz: r.source_sample_rate_hz,
        sourceBitDepth: r.source_bit_depth,
        playbackEngine: r.playback_engine,
        outputMode: r.output_mode,
        outputSampleRateHz: r.output_sample_rate_hz,
        outputBitDepth: r.output_bit_depth,
        outputDeviceName: r.output_device_name,
        dspActive: r.dsp_active === null ? null : r.dsp_active === 1,
        bitPerfectVerified: r.bit_perfect_verified === null ? null : r.bit_perfect_verified === 1,
        provenance: r.provenance,
        trackAvailable: r.track_exists === 1,
      });
    }

    const bucketRows = this.db
      .prepare(
        `SELECT event_id, local_date, local_hour, listened_ms
         FROM listening_event_daily_buckets
         WHERE local_date >= ? AND local_date <= ?`,
      )
      .all(resolved.startDate, resolved.endDate) as BucketDbRow[];

    const buckets: RecapDailyBucketRow[] = bucketRows.map((b) => ({
      eventId: b.event_id,
      localDate: b.local_date,
      localHour: b.local_hour,
      listenedMs: b.listened_ms,
    }));

    const priorFirstSeen: RecapPriorFirstSeen = {
      tracksBeforePeriod: priorTracks,
      artistsBeforePeriod: priorArtists,
      albumsBeforePeriod: priorAlbums,
    };

    const stats = computeRecapStatistics({
      query,
      events,
      buckets,
      earliestAtMs,
      latestAtMs,
      priorFirstSeen,
      now: options?.now,
    });

    const snapshot = generateRecapSnapshot(stats, { now: options?.now });
    this.snapshotCache.set(cacheKey, snapshot);
    return snapshot;
  }

  saveArchive(snapshot: RecapSnapshot): RecapArchiveSummary {
    const id = snapshot.recapId || crypto.randomUUID();
    const generatedAt = snapshot.generatedAt || new Date().toISOString();
    const payloadJson = JSON.stringify(snapshot);
    this.db
      .prepare(
        `INSERT INTO recap_archives (id, period_type, period_key, payload_json, generated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, generated_at = excluded.generated_at`,
      )
      .run(id, snapshot.period.type, snapshot.period.periodKey, payloadJson, generatedAt);

    return {
      id,
      periodType: snapshot.period.type,
      periodKey: snapshot.period.periodKey,
      labelVi: snapshot.period.labelVi,
      generatedAt,
      totalMinutes: snapshot.core.totalMinutes,
      qualifiedPlays: snapshot.core.qualifiedPlays,
      isPartialPeriod: snapshot.period.isPartialPeriod,
    };
  }

  listArchives(): RecapArchiveSummary[] {
    const rows = this.db
      .prepare('SELECT id, period_type, period_key, payload_json, generated_at FROM recap_archives ORDER BY generated_at DESC')
      .all() as Array<{
      id: string;
      period_type: RecapArchiveSummary['periodType'];
      period_key: string;
      payload_json: string;
      generated_at: string;
    }>;

    const list: RecapArchiveSummary[] = [];
    for (const r of rows) {
      try {
        const parsed = JSON.parse(r.payload_json) as RecapSnapshot;
        list.push({
          id: r.id,
          periodType: r.period_type,
          periodKey: r.period_key,
          labelVi: parsed.period?.labelVi ?? r.period_key,
          generatedAt: r.generated_at,
          totalMinutes: parsed.core?.totalMinutes ?? 0,
          qualifiedPlays: parsed.core?.qualifiedPlays ?? 0,
          isPartialPeriod: Boolean(parsed.period?.isPartialPeriod),
        });
      } catch {
        // skip corrupt archive row
      }
    }
    return list;
  }

  getArchive(id: string): RecapSnapshot | null {
    const row = this.db
      .prepare('SELECT payload_json FROM recap_archives WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.payload_json) as RecapSnapshot;
    } catch {
      return null;
    }
  }

  deleteArchive(id: string): boolean {
    const res = this.db.prepare('DELETE FROM recap_archives WHERE id = ?').run(id);
    return res.changes > 0;
  }

  createSmartPlaylist(input: {
    snapshot: RecapSnapshot;
    kind: RecapSmartPlaylistKind;
    customName?: string;
  }): { playlist: PlaylistRecord; unavailableSkippedCount: number } {
    if (!this.playlistService) {
      throw new Error('PlaylistService chưa được khởi tạo.');
    }
    const def = input.snapshot.playlistDefinitions.find((d) => d.kind === input.kind);
    if (!def || def.trackIds.length === 0) {
      throw new Error('Không có đủ bài hát khả dụng trong thư viện để tạo playlist này.');
    }

    // Never overwrite user playlists silently: append timestamp suffix if name already exists
    const existing = this.playlistService.getSnapshot().playlists;
    const desiredBase = (input.customName || def.name).trim();
    const hasCollision = existing.some(
      (p) => p.name.toLocaleLowerCase('vi') === desiredBase.toLocaleLowerCase('vi'),
    );
    const finalName = hasCollision
      ? `${desiredBase} (${new Date().toLocaleTimeString('vi-VN', { hour12: false }).replace(/:/g, '')})`
      : desiredBase;

    const created = this.playlistService.createPlaylist({
      name: finalName,
      description: def.description,
    });
    this.playlistService.addTracksToPlaylist(created.id, def.trackIds, { allowDuplicates: false });
    const playlist =
      this.playlistService.getSnapshot().playlists.find((p) => p.id === created.id) ?? created;
    return {
      playlist,
      unavailableSkippedCount: def.unavailableSkippedCount,
    };
  }

  async exportData(input: {
    snapshot: RecapSnapshot;
    format: RecapExportDataFormat;
    targetPath?: string;
    parentWindow?: BrowserWindow | null;
  }): Promise<{ canceled: boolean; filePath?: string }> {
    const defaultName = `${sanitizeWindowsFilename(`NOT-Recap-${input.snapshot.period.periodKey}-Summary`)}.${input.format}`;
    let filePath = input.targetPath;
    if (!filePath) {
      const { dialog } = await import('electron');
      const dialogOpts: Electron.SaveDialogOptions = {
        defaultPath: defaultName,
        filters:
          input.format === 'csv'
            ? [{ name: 'CSV (UTF-8)', extensions: ['csv'] }]
            : [{ name: 'JSON Snapshot', extensions: ['json'] }],
      };
      const res = input.parentWindow
        ? await dialog.showSaveDialog(input.parentWindow, dialogOpts)
        : await dialog.showSaveDialog(dialogOpts);
      if (res.canceled || !res.filePath) {
        return { canceled: true };
      }
      filePath = res.filePath;
    }

    const content =
      input.format === 'csv'
        ? formatRecapCsv(input.snapshot)
        : JSON.stringify(input.snapshot, null, 2);

    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, content, 'utf8');
    return { canceled: false, filePath };
  }

  async exportImage(input: {
    snapshot: RecapSnapshot;
    storyId: string;
    format: RecapExportImageFormat;
    targetPath?: string;
    parentWindow?: BrowserWindow | null;
  }): Promise<{ canceled: boolean; filePath?: string; width: number; height: number }> {
    const { width, height } = getExportImageDimensions(input.format);
    const defaultName = `${sanitizeWindowsFilename(`NOT-Recap-${input.snapshot.period.periodKey}-${input.storyId}`)}.png`;
    let filePath = input.targetPath;
    if (!filePath) {
      const { dialog } = await import('electron');
      const dialogOpts: Electron.SaveDialogOptions = {
        defaultPath: defaultName,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      };
      const res = input.parentWindow
        ? await dialog.showSaveDialog(input.parentWindow, dialogOpts)
        : await dialog.showSaveDialog(dialogOpts);
      if (res.canceled || !res.filePath) {
        return { canceled: true, width, height };
      }
      filePath = res.filePath;
    }

    const artworkDataUrls: Record<string, string> = {};
    const story = input.snapshot.stories.find((s) => s.id === input.storyId);
    if (this.artworkService && story) {
      for (const trackId of story.artworkTrackIds.slice(0, 2)) {
        try {
          const req = new Request(`lossless-media://artwork/${encodeURIComponent(trackId)}?variant=full`);
          const resp = await this.artworkService.resolveArtworkHttpResponse(req);
          if (resp.ok) {
            const ct = resp.headers.get('content-type') || 'image/jpeg';
            const buf = Buffer.from(await resp.arrayBuffer());
            if (buf.length > 0) {
              artworkDataUrls[trackId] = `data:${ct};base64,${buf.toString('base64')}`;
            }
          }
        } catch {
          // ignore missing artwork
        }
      }
    }

    const { BrowserWindow: ElectronBrowserWindow } = await import('electron');
    const html = buildExportStoryHtml(input.snapshot, input.storyId, input.format, artworkDataUrls);
    const win = new ElectronBrowserWindow({
      width,
      height,
      show: false,
      frame: false,
      enableLargerThanScreen: true,
      backgroundColor: '#171717',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

    try {
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      await win.webContents.executeJavaScript('document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true');
      const image = await win.webContents.capturePage({ x: 0, y: 0, width, height });
      const pngBuffer = image.toPNG();
      if (!pngBuffer || pngBuffer.length === 0) {
        throw new Error('Không thể xuất ảnh PNG Recap (buffer rỗng).');
      }
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      await fs.promises.writeFile(filePath, pngBuffer);
      return { canceled: false, filePath, width, height };
    } finally {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    }
  }
}
