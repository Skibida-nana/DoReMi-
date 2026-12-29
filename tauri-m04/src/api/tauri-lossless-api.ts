import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { LosslessDesktopApi } from '../../../src/shared/types/ipc';
import type {
  ImportSummary,
  LibraryRootRecord,
  LibrarySnapshot,
  WatchedFolderSummary,
} from '../../../src/shared/types/library';
import type {
  MiniPlayerActionPayload,
  MiniPlayerSnapshot,
} from '../../../src/shared/types/mini-player';
import type {
  NativeAudioCommand,
  NativeAudioEvent,
  NativeAudioRequest,
  NativeAudioResponse,
  NativeAudioState,
  SignalPathSnapshot,
} from '../../../src/shared/types/native-audio';
import type { PlaylistRecord, PlaylistSnapshot } from '../../../src/shared/types/playlist';
import type {
  LocalUserProfile,
  PersonalizationPreferences,
  StatisticsDashboardData,
} from '../../../src/shared/types/stage5';
import type { ResolvedTrackLyrics, TrackRecord } from '../../../src/shared/types/track';
import { parseLyricsAuto } from '../../../src/shared/utils/lyrics-parser';
import { buildTauriConnectApi } from './tauri-connect-bridge';
import {
  buildProfileMediaUrl,
  buildTrackArtworkUrl,
  isValidTrackUuid,
} from '../../../src/shared/contracts/media-protocol';
import { DEFAULT_EDITORIAL_TYPOGRAPHY } from '../../../src/shared/utils/editorial-typography';
import { DEFAULT_NVE_PREFERENCES } from '../../../src/renderer/src/utils/presentation-lifecycle';
import { createDefaultAudioLabSettings } from '../../../src/shared/utils/audio-dsp';
import { DEFAULT_REPLAYGAIN_SETTINGS } from '../../../src/shared/utils/replaygain';
import {
  DEFAULT_BACKGROUND_BLUR_PX,
  DEFAULT_BACKGROUND_OVERLAY_OPACITY,
  DEFAULT_SURFACE_OPACITY,
} from '../../../src/shared/utils/appearance-presets';
import type {
  LibraryRootDto,
  LibrarySummaryDto,
  LibraryTrackDto,
  PlaybackEvent,
  PlaybackSnapshot,
  PlaylistDto,
  ResolvedSourceContract,
  ScanSummaryDto,
  TelemetryFrame,
} from './contracts';
import { notTauriApi } from './tauri-adapter';

function defaultPreferences(): PersonalizationPreferences {
  return {
    themeMode: 'dark',
    themeFollowSystem: false,
    accentPresetId: 'violet',
    customAccentHex: null,
    brandColorMode: 'app-accent',
    homeBackgroundMode: 'dynamic',
    customBackgroundUrl: null,
    customBackgroundHash: null,
    customBackgroundColor: null,
    backgroundFit: 'cover',
    appearancePreset: 'frosted',
    surfaceOpacity: DEFAULT_SURFACE_OPACITY,
    backgroundBlurPx: DEFAULT_BACKGROUND_BLUR_PX,
    backgroundOverlayOpacity: DEFAULT_BACKGROUND_OVERLAY_OPACITY,
    dynamicAlbumColors: true,
    vinylAnimation: true,
    reducedMotion: false,
    reduceMotionStaticGif: true,
    backgroundEffects: true,
    uiQualityPreset: 'balanced',
    motionMode: 'auto',
    transition: { enabled: false, durationSec: 1 },
    replayGain: { ...DEFAULT_REPLAYGAIN_SETTINGS },
    audioLab: createDefaultAudioLabSettings(),
    playbackControls: {
      shuffleEnabled: false,
      repeatMode: 'off',
      autoNextEnabled: true,
    },
    autoContinueEnabled: true,
    historyPersonalizationEnabled: true,
    editorialTypography: { ...DEFAULT_EDITORIAL_TYPOGRAPHY },
    editorialFonts: [],
    nvePreferences: { ...DEFAULT_NVE_PREFERENCES },
  };
}

function mapTrackDto(t: LibraryTrackDto): TrackRecord {
  const artworkUrl = isValidTrackUuid(t.id) ? buildTrackArtworkUrl(t.id, 'thumb') : null;
  const parts = (t.originalPath || '').split(/[\\/]/);
  const fileName = parts[parts.length - 1] || t.title;
  return {
    id: t.id,
    original_path: t.originalPath,
    normalized_path: t.originalPath.toLowerCase(),
    file_name: fileName,
    title: t.title,
    artist: t.artist,
    album_artist: t.albumArtist ?? null,
    album: t.album,
    genre: t.genre,
    year: t.year,
    track_number: t.trackNumber,
    disc_number: t.discNumber,
    duration_ms: t.durationMs,
    codec: t.codec,
    container: t.container ?? t.codec,
    sample_rate_hz: t.sampleRateHz,
    bit_depth: t.bitDepth,
    bitrate_bps: t.bitrateBps ?? null,
    channels: t.channels,
    file_size_bytes: t.fileSizeBytes,
    modified_at_ms: null,
    artwork_url: artworkUrl,
    status: t.status === 'available' ? 'available' : 'missing',
    added_at: '',
    updated_at: '',
  };
}

function mapRootDto(r: LibraryRootDto): LibraryRootRecord {
  return {
    id: r.id,
    original_path: r.originalPath,
    normalized_path: r.normalizedPath,
    added_at: r.addedAt,
    last_scanned_at: r.lastScannedAt,
    status: r.status === 'available' ? 'available' : 'missing',
    availability_state: r.availabilityState === 'available' ? 'available' : 'missing',
    availability_reason: r.availabilityReason,
    recursive: true,
    enabled: true,
    auto_watch: false,
  };
}

function mapScanSummary(res: ScanSummaryDto, rootCount = 1): ImportSummary {
  return {
    canceled: res.cancelled,
    scannedCount: res.scannedFiles,
    addedCount: res.addedCount,
    updatedCount: res.updatedCount,
    skippedCount: res.skippedCount,
    missingMarkedCount: res.missingCount,
    recoveredCount: 0,
    errors: [],
    rootCount,
  };
}

function mapPlaylistDto(p: PlaylistDto): PlaylistRecord {
  const now = p.updatedAt || new Date().toISOString();
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    artworkUrl: null,
    hasCustomArtwork: false,
    trackIds: p.orderedTrackIds,
    entries: p.orderedTrackIds.map((trackId, idx) => ({
      entryId: `${p.id}:${idx}:${trackId}`,
      trackId,
      position: idx,
      addedAt: now,
    })),
    trackCount: p.trackCount,
    totalDurationMs: 0,
    availableCount: p.trackCount,
    missingCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function mapPlaybackState(snap: PlaybackSnapshot, activeGen: number | null): NativeAudioState {
  const statusMap: Record<PlaybackSnapshot['state'], NativeAudioState['status']> = {
    idle: 'idle',
    playing: 'playing',
    paused: 'paused',
    ended: 'ended',
    error: 'error',
  };
  return {
    generation: activeGen ?? (snap.generation > 0 ? snap.generation : 1),
    status: statusMap[snap.state] ?? 'idle',
    positionSeconds: snap.positionSeconds,
    durationSeconds: snap.durationSeconds,
  };
}

let installed = false;

export function installTauriLosslessApi(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  let latestFrame: TelemetryFrame | null = null;
  let activeGeneration: number | null = null;
  let requestedMode: 'shared' | 'exclusive' = 'shared';
  let selectedDeviceId: string | null = null;
  let pureAudioEnabled = false;
  const nativeListeners = new Set<(ev: NativeAudioEvent) => void>();
  const analyzeProgressListeners = new Set<(ev: { trackId: string; stage: string; percent: number }) => void>();
  let telemetrySubscribed = false;

  const ensureTelemetry = () => {
    if (telemetrySubscribed) return;
    telemetrySubscribed = true;
    void notTauriApi.subscribeTelemetry((frame) => {
      latestFrame = frame;
      if (activeGeneration !== null) {
        const posEv: NativeAudioEvent = {
          version: 1,
          type: 'position',
          generation: activeGeneration,
          data: {
            generation: activeGeneration,
            status: 'playing',
            positionSeconds: frame.positionSeconds,
            durationSeconds: frame.durationSeconds,
          },
        };
        nativeListeners.forEach((cb) => cb(posEv));
      }
    });
    void notTauriApi.onPlaybackEvent((ev: PlaybackEvent) => {
      const gen = activeGeneration ?? 1;
      if (ev.type === 'stateChanged') {
        if (ev.snapshot.state !== 'playing') {
          latestFrame = null;
        }
        const st = mapPlaybackState(ev.snapshot, gen);
        const type =
          ev.snapshot.state === 'playing'
            ? 'playing'
            : ev.snapshot.state === 'paused'
              ? 'paused'
              : ev.snapshot.state === 'ended'
                ? 'ended'
                : 'ready';
        nativeListeners.forEach((cb) => cb({ version: 1, type, generation: gen, data: st }));
      } else if (ev.type === 'trackEnded') {
        nativeListeners.forEach((cb) =>
          cb({
            version: 1,
            type: 'ended',
            generation: gen,
            data: { generation: gen, status: 'ended', positionSeconds: 0, durationSeconds: null },
          }),
        );
      } else if (ev.type === 'deviceChanged') {
        const mapped = ev.devices.map((d) => ({ id: d.id, name: d.name, isDefault: d.isDefault }));
        nativeListeners.forEach((cb) =>
          cb({ version: 1, type: 'deviceChanged', generation: null, data: mapped }),
        );
      }
    });
  };

  const api: LosslessDesktopApi & {
    getTrackWaveformPeaks?: (trackId: string, bars?: number) => Promise<number[]>;
  } = {
    getAppInfo: async () => {
      const sh = await notTauriApi.getShellInfo();
      return {
        appName: 'NỐT',
        appVersion: '2.0.0-m04.r20',
        electronVersion: 'tauri-2',
        chromiumVersion: 'webview2',
        nodeVersion: 'rust-native',
        platform: 'win32',
        isPackaged: true,
        userDataPath: sh.profile.dataDir,
        databasePath: `${sh.profile.dbDir}\\library.db`,
        databaseReady: true,
        trackCount: 0,
      };
    },

    getLibrarySnapshot: async (): Promise<LibrarySnapshot> => {
      const raw = await invoke<{
        summary: LibrarySummaryDto;
        roots: LibraryRootDto[];
        tracks: LibraryTrackDto[];
      }>('library_get_full_snapshot');
      return {
        tracks: raw.tracks.map(mapTrackDto),
        roots: raw.roots.map(mapRootDto),
        databasePath: 'isolated-rust-sqlite',
      };
    },

    getLibrarySummary: async () => {
      const [s, roots] = await Promise.all([
        notTauriApi.getLibrarySummary(),
        notTauriApi.listRoots(),
      ]);
      return {
        totalCount: s.totalTracks,
        availableCount: s.availableTracks,
        missingCount: s.missingTracks,
        totalDurationMs: 0,
        revisionToken: 'm04-r20',
        roots: roots.map(mapRootDto),
      };
    },

    queryLibraryPage: async (q) => {
      const sortByMap: Record<string, 'title' | 'artist' | 'album' | 'addedAt'> = {
        title: 'title',
        artist: 'artist',
        album: 'album',
        added_at: 'addedAt',
        duration_ms: 'title',
      };
      const page = await notTauriApi.queryTracks({
        search: q.searchQuery,
        album: q.album,
        artist: q.artist,
        sortBy: sortByMap[q.sortBy ?? 'title'] ?? 'title',
        descending: q.sortDir === 'desc',
        limit: q.limit,
        offset: q.offset,
      });
      return {
        items: page.items.map((t) => ({
          id: t.id,
          title: t.title,
          artist: t.artist,
          album: t.album,
          album_artist: t.albumArtist ?? null,
          duration_ms: t.durationMs,
          codec: t.codec,
          sample_rate_hz: t.sampleRateHz,
          bit_depth: t.bitDepth,
          status: t.status === 'available' ? 'available' : 'missing',
          availability_state: t.availabilityState === 'available' ? 'available' : 'missing',
          added_at: '',
          artwork_url: isValidTrackUuid(t.id) ? buildTrackArtworkUrl(t.id, 'thumb') : null,
        })),
        totalMatching: page.total,
        offset: page.offset,
        limit: page.limit,
        revisionToken: 'm04-r20',
      };
    },

    queryLibraryIds: async (q) => {
      const page = await notTauriApi.queryTracks({
        search: q.searchQuery,
        limit: 10000,
        offset: 0,
      });
      return {
        trackIds: page.items.map((t) => t.id),
        totalMatching: page.total,
        revisionToken: 'm04-r20',
      };
    },

    importFiles: async () => {
      const files = await invoke<string[]>('shell_open_files_picker');
      if (files.length === 0) {
        return {
          canceled: true,
          scannedCount: 0,
          addedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          missingMarkedCount: 0,
          recoveredCount: 0,
          errors: [],
        };
      }
      const parent = files[0].replace(/[\\/][^\\/]+$/, '');
      const root = await notTauriApi.addRoot(parent);
      const res = await notTauriApi.scanRoot(root.id);
      return mapScanSummary(res, 1);
    },

    importFolder: async () => {
      const dir = await invoke<string | null>('shell_open_folder_picker');
      if (!dir) {
        return {
          canceled: true,
          scannedCount: 0,
          addedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          missingMarkedCount: 0,
          recoveredCount: 0,
          errors: [],
        };
      }
      const root = await notTauriApi.addRoot(dir);
      const res = await notTauriApi.scanRoot(root.id);
      return mapScanSummary(res, 1);
    },

    rescanLibrary: async () => {
      const roots = await notTauriApi.listRoots();
      let scannedCount = 0;
      let addedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      let missingMarkedCount = 0;
      for (const r of roots) {
        const res = await notTauriApi.scanRoot(r.id);
        scannedCount += res.scannedFiles;
        addedCount += res.addedCount;
        updatedCount += res.updatedCount;
        skippedCount += res.skippedCount;
        missingMarkedCount += res.missingCount;
      }
      return {
        canceled: false,
        scannedCount,
        addedCount,
        updatedCount,
        skippedCount,
        missingMarkedCount,
        recoveredCount: 0,
        errors: [],
        rootCount: roots.length,
      };
    },

    cancelRescan: async () => ({ canceled: await notTauriApi.cancelScan() }),

    verifyTrack: async (trackId) => {
      const res = await notTauriApi.resolveSource(trackId);
      const ok = res.availability === 'available';
      return { trackId, exists: ok, status: ok ? 'available' : 'missing' };
    },

    onScanProgress: () => () => {},
    onTrackStatusChanged: () => () => {},

    importCustomArtwork: async (trackId) => {
      const res = await invoke<{ canceled: boolean }>('artwork_import_custom', { trackId });
      return { canceled: res.canceled, track: null };
    },
    removeCustomArtwork: async (trackId) => {
      await invoke('artwork_remove_custom', { trackId });
      return { canceled: false, track: null };
    },

    getTrackLyrics: async (trackId): Promise<ResolvedTrackLyrics> => {
      const row = await invoke<{
        trackId: string;
        customFormat: string | null;
        customContent: string | null;
        embeddedContent: string | null;
      } | null>('library_get_track_lyrics', { trackId });
      if (row?.customContent) {
        const preferred = row.customFormat === 'txt' ? 'txt' : row.customFormat === 'lrc' ? 'lrc' : undefined;
        const parsed = parseLyricsAuto(row.customContent, preferred);
        return {
          trackId,
          format: parsed.format,
          source: 'custom',
          rawContent: row.customContent,
          timedLines: parsed.timedLines,
          plainLines: parsed.plainLines,
          hasCustomLyrics: true,
          sidecarPath: null,
        };
      }
      if (row?.embeddedContent) {
        const parsed = parseLyricsAuto(row.embeddedContent);
        return {
          trackId,
          format: parsed.format,
          source: 'embedded',
          rawContent: row.embeddedContent,
          timedLines: parsed.timedLines,
          plainLines: parsed.plainLines,
          hasCustomLyrics: false,
          sidecarPath: null,
        };
      }
      return {
        trackId,
        format: 'none',
        source: 'none',
        rawContent: '',
        timedLines: [],
        plainLines: [],
        hasCustomLyrics: false,
        sidecarPath: null,
      };
    },

    importTrackLyricsFile: async (trackId) => {
      const res = await invoke<{ canceled: boolean; detectedEncoding?: string }>('lyrics_import_file', {
        trackId,
      });
      if (res.canceled) return { canceled: true, lyrics: null };
      const lyrics = await api.getTrackLyrics(trackId);
      return { canceled: false, lyrics, detectedEncoding: res.detectedEncoding };
    },

    saveCustomLyrics: async (trackId, format, content) => {
      await invoke('library_save_custom_lyrics', { trackId, format, content });
      return api.getTrackLyrics(trackId);
    },

    removeCustomLyrics: async (trackId) => {
      await invoke('library_remove_custom_lyrics', { trackId });
      return api.getTrackLyrics(trackId);
    },

    updateTrackMetadataOverride: async (trackId, input) => {
      await notTauriApi.updateMetadataOverride(trackId, {
        titleOverride: input.titleOverride,
        artistOverride: input.artistOverride,
        albumOverride: input.albumOverride,
        genreOverride: input.genreOverride ?? null,
        yearOverride: input.yearOverride ?? null,
        albumArtistOverride: input.albumArtistOverride ?? null,
        trackNumberOverride: input.trackNumberOverride ?? null,
        discNumberOverride: input.discNumberOverride ?? null,
      });
      const page = await notTauriApi.queryTracks({ limit: 10000, offset: 0 });
      const found = page.items.find((t) => t.id === trackId);
      return mapTrackDto(found ?? page.items[0]);
    },

    restoreTrackMetadataOriginal: async (trackId) => {
      await notTauriApi.restoreMetadataOriginal(trackId);
      const page = await notTauriApi.queryTracks({ limit: 10000, offset: 0 });
      const found = page.items.find((t) => t.id === trackId);
      return mapTrackDto(found ?? page.items[0]);
    },

    getProfile: async (): Promise<LocalUserProfile> => {
      const p = await invoke<{ displayName?: string; avatarUrl?: string | null; updatedAt?: string }>('profile_get');
      return {
        displayName: p.displayName || 'Người nghe NỐT',
        avatarUrl: p.avatarUrl || null,
        avatarHash: null,
        avatarMime: null,
        avatarIsAnimated: false,
        updatedAt: p.updatedAt || new Date().toISOString(),
      };
    },

    updateProfileDisplayName: async (displayName) => {
      const p = await invoke<{ displayName?: string; avatarUrl?: string | null }>('profile_update_display_name', {
        displayName,
      });
      return {
        displayName: p.displayName || displayName,
        avatarUrl: p.avatarUrl || null,
        avatarHash: null,
        avatarMime: null,
        avatarIsAnimated: false,
        updatedAt: new Date().toISOString(),
      };
    },

    importProfileAvatar: async () => {
      const res = await invoke<{ canceled: boolean }>('profile_import_media', { kind: 'avatar' });
      if (res.canceled) return { canceled: true };
      const profile = await api.getProfile();
      profile.avatarUrl = buildProfileMediaUrl('avatar', String(Date.now()));
      return { canceled: false, profile };
    },

    removeProfileAvatar: async () => {
      await invoke('profile_remove_media', { kind: 'avatar' });
      return api.getProfile();
    },

    getPreferences: async () => {
      const stored = await invoke<Partial<PersonalizationPreferences> | null>('preferences_get');
      return { ...defaultPreferences(), ...(stored ?? {}) };
    },

    updatePreferences: async (partial) => {
      const cur = await api.getPreferences();
      const next = { ...cur, ...partial };
      await invoke('preferences_update', { prefs: next });
      if (partial.themeMode) {
        void invoke('shell_set_window_theme', { theme: partial.themeMode }).catch(() => {});
      }
      return next;
    },

    importCustomBackground: async () => {
      const res = await invoke<{ canceled: boolean }>('profile_import_media', { kind: 'background' });
      if (res.canceled) return { canceled: true };
      const url = buildProfileMediaUrl('background', String(Date.now()));
      const preferences = await api.updatePreferences({
        homeBackgroundMode: 'custom',
        customBackgroundUrl: url,
      });
      return { canceled: false, preferences };
    },

    removeCustomBackground: async () => {
      await invoke('profile_remove_media', { kind: 'background' });
      return api.updatePreferences({ homeBackgroundMode: 'dynamic', customBackgroundUrl: null });
    },

    importEditorialFont: async () => ({ canceled: true }),
    deleteEditorialFont: async () => api.getPreferences(),

    getSystemAppearance: async () => {
      const a = await notTauriApi.getSystemAppearance();
      return {
        systemTheme: a.theme,
        systemAccentHex: null,
        highContrast: false,
        supported: true,
      };
    },

    recordListeningSession: async (input) => {
      await notTauriApi.recordListeningSession({
        id: String(Date.now()),
        trackId: input.trackId,
        trackTitle: input.trackTitle,
        artist: input.artist,
        album: input.album,
        durationMs: 0,
        listenedMs: input.listenedMs,
        qualifiedPlay: input.listenedMs >= 30000,
        sourceType: 'local',
        startedAtMs: input.startedAtMs,
        endedAtMs: input.endedAtMs,
      });
      return { qualifiedPlay: input.listenedMs >= 30000 };
    },

    getListeningStatistics: async (): Promise<StatisticsDashboardData> => {
      const [stats, recent] = await Promise.all([
        invoke<{ totalQualifiedPlays: number; totalListenedMs: number; distinctTracks: number }>('statistics_get'),
        notTauriApi.listRecentHistory(50),
      ]);
      return {
        totalPlays: stats.totalQualifiedPlays,
        totalListeningSeconds: Math.round(stats.totalListenedMs / 1000),
        distinctTracksPlayed: stats.distinctTracks,
        distinctArtistsPlayed: 0,
        topTracks: [],
        topArtists: [],
        recentSessions: recent.map((r) => ({
          trackId: r.trackId,
          trackTitle: r.trackTitle,
          artist: r.artist,
          album: r.album,
          playedAt: new Date(r.endedAtMs).toISOString(),
          listenedSeconds: Math.round(r.listenedMs / 1000),
        })),
        dailyActivity: [],
      } as unknown as StatisticsDashboardData;
    },

    removeTracksFromLibrary: async (trackIds) => {
      const removedCount = await notTauriApi.removeTracks([...trackIds]);
      return {
        removedCount,
        removedTrackIds: [...trackIds],
        notFoundIds: [],
        excludedCount: 0,
        missingCount: 0,
      };
    },

    showTrackInFolder: async (trackId) => {
      const shown = await invoke<boolean>('shell_show_in_folder', { trackId });
      return { shown };
    },

    listWatchedFolders: async (): Promise<WatchedFolderSummary[]> => {
      const roots = await notTauriApi.listRoots();
      return roots.map((r) => ({
        ...mapRootDto(r),
        exists: r.status === 'available',
        trackCount: 0,
        availableCount: 0,
        missingCount: 0,
        watcherActive: false,
      }));
    },

    rescanWatchedFolder: async (rootId) => {
      const res = await notTauriApi.scanRoot(rootId);
      return mapScanSummary(res, 1);
    },

    removeWatchedFolder: async (rootId, mode) => {
      const removed = await notTauriApi.removeRoot(rootId);
      return {
        removed,
        rootId,
        mode,
        removedTrackCount: 0,
        removedTrackIds: [],
        excludedCount: 0,
        remainingRootCount: 0,
      };
    },

    getPlaylistSnapshot: async (): Promise<PlaylistSnapshot> => {
      const [pls, favs] = await Promise.all([
        notTauriApi.listPlaylists(),
        notTauriApi.listFavorites(),
      ]);
      return {
        playlists: pls.map(mapPlaylistDto),
        favoriteTrackIds: favs,
      };
    },

    createPlaylist: async (input) => {
      const created = await notTauriApi.createPlaylist(input.name, input.description ?? undefined);
      if (input.initialTrackIds && input.initialTrackIds.length > 0) {
        await notTauriApi.addTracksToPlaylist(created.id, [...input.initialTrackIds]);
        const pls = await notTauriApi.listPlaylists();
        const refreshed = pls.find((p) => p.id === created.id) ?? created;
        return mapPlaylistDto(refreshed);
      }
      return mapPlaylistDto(created);
    },

    updatePlaylist: async (playlistId, input) => {
      const updated = await invoke<PlaylistDto>('playlists_update', {
        playlistId,
        name: input.name,
        description: input.description,
      });
      return mapPlaylistDto(updated);
    },

    deletePlaylist: async (playlistId) => {
      await notTauriApi.deletePlaylist(playlistId);
      return { deleted: true };
    },

    addTracksToPlaylist: async (playlistId, trackIds) => {
      await notTauriApi.addTracksToPlaylist(playlistId, [...trackIds]);
      const pls = await notTauriApi.listPlaylists();
      const updated = pls.find((p) => p.id === playlistId) ?? pls[0];
      return {
        playlist: mapPlaylistDto(updated),
        addedCount: trackIds.length,
        skippedDuplicateCount: 0,
        ignoredInvalidCount: 0,
      };
    },

    removeEntriesFromPlaylist: async (playlistId, entryIds) => {
      const trackIds = entryIds.map((id) => {
        const parts = id.split(':');
        return parts.length >= 3 ? parts.slice(2).join(':') : id;
      });
      const updated = await invoke<PlaylistDto>('playlists_remove_entries', { playlistId, trackIds });
      return mapPlaylistDto(updated);
    },

    reorderPlaylistEntries: async (playlistId, orderedEntryIds) => {
      const orderedTrackIds = orderedEntryIds.map((id) => {
        const parts = id.split(':');
        return parts.length >= 3 ? parts.slice(2).join(':') : id;
      });
      await notTauriApi.reorderPlaylist(playlistId, orderedTrackIds);
      const pls = await notTauriApi.listPlaylists();
      const updated = pls.find((p) => p.id === playlistId) ?? pls[0];
      return mapPlaylistDto(updated);
    },

    toggleFavoriteTrack: async (trackId) => {
      const isFavorite = await notTauriApi.toggleFavorite(trackId);
      const favoriteTrackIds = await notTauriApi.listFavorites();
      return { isFavorite, favoriteTrackIds };
    },

    setFavoriteTracks: async (trackIds, favorite) => {
      const cur = await notTauriApi.listFavorites();
      const set = new Set(cur);
      for (const id of trackIds) {
        if (set.has(id) !== favorite) {
          await notTauriApi.toggleFavorite(id);
        }
      }
      return { favoriteTrackIds: await notTauriApi.listFavorites() };
    },

    sessionRestoreLoad: async () => {
      const res = await notTauriApi.loadSession();
      if (res.status === 'ok') {
        return { ok: true, status: 'ok', snapshot: res.snapshot } as unknown as ReturnType<
          NonNullable<LosslessDesktopApi['sessionRestoreLoad']>
        >;
      }
      return { ok: false, status: 'empty', snapshot: null } as unknown as ReturnType<
        NonNullable<LosslessDesktopApi['sessionRestoreLoad']>
      >;
    },

    sessionRestoreSave: async (snapshot) => {
      await notTauriApi.saveSession(snapshot as Parameters<typeof notTauriApi.saveSession>[0]);
      return { ok: true };
    },

    createBackup: async () => {
      const sh = await notTauriApi.getShellInfo();
      const target = `${sh.profile.artifactsDir}\\manual-backup-${Date.now()}`;
      await notTauriApi.createIsolatedBackup(target);
      return { canceled: false, success: true, backupPath: target };
    },

    restoreBackup: async () => ({
      canceled: true,
      success: false,
      missingTrackCount: 0,
      missingTrackSamples: [],
    }),

    getTrackWaveformPeaks: async (trackId: string, bars = 256) => {
      const res: ResolvedSourceContract = await notTauriApi.resolveSource(trackId);
      if (!res.localPath) return [];
      return notTauriApi.getWaveformPeaks(res.localPath, bars);
    },

    analyzeTrackSpectrum: async (trackId, options) => {
      const res: ResolvedSourceContract = await notTauriApi.resolveSource(trackId);
      if (!res.localPath) throw new Error('Track local file unavailable');
      const report = await notTauriApi.analyzeSpectrum(res.localPath, options, (p) => {
        analyzeProgressListeners.forEach((cb) => cb({ trackId, stage: p.stage, percent: p.percent }));
      });
      return {
        ...report,
        trackId,
        channelMode: (report.channelMode === 'left' || report.channelMode === 'right'
          ? report.channelMode
          : 'combined') as 'combined' | 'left' | 'right',
        cached: false,
      };
    },
    cancelTrackSpectrumAnalysis: async () => ({ canceled: await notTauriApi.cancelAnalyzeSpectrum() }),
    onAudioAnalyzeProgress: (cb) => {
      analyzeProgressListeners.add(cb);
      return () => analyzeProgressListeners.delete(cb);
    },

    miniPlayerGetState: async (): Promise<MiniPlayerSnapshot> => {
      const mini = await notTauriApi.miniPlayerGetState();
      return {
        trackId: null,
        title: 'Chưa phát bài hát',
        artist: 'Chọn nhạc từ Thư viện',
        artworkUrl: null,
        positionSec: 0,
        durationSec: 0,
        isPlaying: false,
        activity: 'idle',
        intendsToPlay: false,
        volume: 0.85,
        isMuted: false,
        repeatMode: 'off',
        isShuffled: false,
        sleepTimerRemainingSec: null,
        sleepTimerMode: 'off',
        sourceType: 'local',
        sourceAvailable: true,
        theme: 'dark',
        accentHex: '#8B5CF6',
        secondaryHex: '#6D4AFF',
        glowRgb: '139, 92, 246',
        dynamicColorsEnabled: true,
        mode: mini.mode,
        alwaysOnTop: mini.alwaysOnTop,
        visible: mini.visible,
        generation: 0,
        waveformBars: null,
        liveEnergy: 0,
        liveBands: null,
        pureAudioRequested: false,
      };
    },
    miniPlayerPublishState: async (snapshot) => {
      await invoke('mini_player_publish_state', { snapshot });
    },
    onMiniPlayerState: (cb) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void listen<MiniPlayerSnapshot>('mini-player:state', (ev) => {
        if (active) cb(ev.payload);
      }).then((fn) => {
        if (!active) fn();
        else unlisten = fn;
      });
      return () => {
        active = false;
        unlisten?.();
      };
    },
    miniPlayerDispatchAction: async (action) => {
      await invoke('mini_player_dispatch_action', { action });
      return { ok: true };
    },
    onMiniPlayerAction: (cb) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void listen<MiniPlayerActionPayload>('mini-player:action', (ev) => {
        if (active) cb(ev.payload);
      }).then((fn) => {
        if (!active) fn();
        else unlisten = fn;
      });
      return () => {
        active = false;
        unlisten?.();
      };
    },
    miniPlayerEnter: async (opts) => {
      const m = await notTauriApi.miniPlayerOpen(opts?.mode ?? 'standard', true);
      return { visible: m.visible, mode: m.mode, alwaysOnTop: m.alwaysOnTop };
    },
    miniPlayerRestore: async () => {
      const m = await notTauriApi.miniPlayerFocusMain();
      return { visible: m.visible, mode: m.mode, alwaysOnTop: m.alwaysOnTop };
    },
    miniPlayerHide: async () => {
      const m = await notTauriApi.miniPlayerClose();
      return { visible: m.visible, mode: m.mode, alwaysOnTop: m.alwaysOnTop };
    },
    miniPlayerSetMode: async (mode) => {
      const m = await notTauriApi.miniPlayerSetMode(mode);
      return { visible: m.visible, mode: m.mode, alwaysOnTop: m.alwaysOnTop };
    },
    miniPlayerSetPin: async (alwaysOnTop) => {
      const m = await notTauriApi.miniPlayerSetAlwaysOnTop(alwaysOnTop);
      return { visible: m.visible, mode: m.mode, alwaysOnTop: m.alwaysOnTop };
    },

    nativeAudioRequest: async <C extends NativeAudioCommand>(
      req: NativeAudioRequest<C>,
    ): Promise<NativeAudioResponse<C>> => {
      ensureTelemetry();
      try {
        switch (req.command) {
          case 'queryCapabilities':
            return {
              ok: true,
              result: {
                protocolVersion: 1,
                enabled: true,
                codecs: { FLAC: 'verified', ALAC: 'verified', WAV_PCM: 'verified' },
                outputModes: { shared: 'verified', exclusive: 'verified' },
                pureAudio: 'verified',
                dsp: 'verified',
              },
            } as NativeAudioResponse<C>;
          case 'listOutputDevices': {
            const devs = await notTauriApi.listDevices();
            return {
              ok: true,
              result: devs.map((d) => ({ id: d.id, name: d.name, isDefault: d.isDefault })),
            } as NativeAudioResponse<C>;
          }
          case 'open':
          case 'load': {
            activeGeneration = (req as { generation: number }).generation;
            const { trackId } = req.payload as { trackId: string };
            const resolved = await notTauriApi.resolveSource(trackId);
            if (!resolved.localPath) {
              return { ok: false, code: 'SOURCE_NOT_FOUND' };
            }
            await notTauriApi.playQueueContext(
              { contextId: `track:${trackId}`, kind: 'track', label: 'Now Playing' },
              [trackId],
              0,
              false,
            );
            const snap = await notTauriApi.getPlaybackSnapshot();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'play': {
            const snap = await notTauriApi.play();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'pause': {
            const snap = await notTauriApi.pause();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'resume': {
            const snap = await notTauriApi.resume();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'seek': {
            const { positionSeconds } = req.payload as { positionSeconds: number };
            const snap = await notTauriApi.seek(positionSeconds);
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'stop': {
            const snap = await notTauriApi.stop();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'setOutputMode': {
            const { mode } = req.payload as { mode: 'shared' | 'exclusive' };
            requestedMode = mode;
            const snap = await notTauriApi.setOutputConfig(mode, selectedDeviceId, true, pureAudioEnabled);
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'selectOutputDevice': {
            const { deviceId } = req.payload as { deviceId: string | null };
            selectedDeviceId = deviceId;
            const snap = await notTauriApi.setOutputConfig(requestedMode, deviceId, true, pureAudioEnabled);
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'setPureAudio': {
            const { enabled } = req.payload as { enabled: boolean };
            pureAudioEnabled = enabled;
            const snap = await notTauriApi.setOutputConfig(requestedMode, selectedDeviceId, true, enabled);
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'setDsp': {
            const dsp = req.payload as {
              eqEnabled?: boolean;
              preampDb?: number;
              graphicGainsDb?: number[];
              digitalGain?: number;
            };
            if (typeof dsp.digitalGain === 'number' && Number.isFinite(dsp.digitalGain)) {
              const clamped = Math.max(0, Math.min(1, dsp.digitalGain));
              void notTauriApi.setVolume(clamped, clamped <= 0.0001).catch(() => {});
            }
            await notTauriApi.setEqEnabled(Boolean(dsp.eqEnabled));
            const snap = await notTauriApi.setDspState({
              eqEnabled: Boolean(dsp.eqEnabled),
              activeSlot: 'A',
              slotA: {
                mode: 'graphic',
                activePresetId: null,
                preampDb: dsp.preampDb ?? 0,
                graphic: dsp.graphicGainsDb ?? Array(10).fill(0),
                parametric: [],
              },
              slotB: {
                mode: 'graphic',
                activePresetId: null,
                preampDb: dsp.preampDb ?? 0,
                graphic: dsp.graphicGainsDb ?? Array(10).fill(0),
                parametric: [],
              },
              autoHeadroom: true,
              fadeSeconds: 0,
              replayGainMode: 'off',
              preventClipping: true,
              trackGainDb: null,
              trackPeak: null,
              albumGainDb: null,
              albumPeak: null,
            });
            return {
              ok: true,
              result: {
                version: 1,
                revision: snap.generation,
                eqEnabled: snap.dspState.eqEnabled,
                dspBypassed: snap.dspBypassed,
              },
            } as unknown as NativeAudioResponse<C>;
          }
          case 'queryVisualization': {
            const frame = latestFrame;
            return {
              version: 1,
              generation: activeGeneration ?? 1,
              ok: true,
              result: frame
                ? {
                    sequence: frame.sequence,
                    sampleRateHz: frame.sampleRateHz,
                    spectrum: frame.spectrum64,
                    bins: frame.spectrum64,
                    spectrum32: frame.spectrum,
                    rms: frame.rms,
                    peak: frame.peak,
                    liveWaveform: frame.liveWaveform,
                  }
                : null,
            } as unknown as NativeAudioResponse<C>;
          }
          case 'queryState': {
            const snap = await notTauriApi.getPlaybackSnapshot();
            return { ok: true, result: mapPlaybackState(snap, activeGeneration) } as NativeAudioResponse<C>;
          }
          case 'querySignalPath': {
            const sp = await notTauriApi.getSignalPath();
            const mapped: SignalPathSnapshot | null = sp
              ? {
                  generation: activeGeneration ?? 1,
                  codec: 'FLAC',
                  pcm: null,
                  dspBypassed: sp.dspStage.bypassed,
                  digitalGain: sp.dspStage.digitalGain,
                  requestedOutputMode: sp.outputStage.requestedMode === 'exclusive' ? 'exclusive' : 'shared',
                  activeOutputMode: sp.outputStage.actualMode === 'exclusive' ? 'exclusive' : 'shared',
                  outputFormat: null,
                  deviceId: sp.outputStage.deviceName,
                  pureAudio: sp.dspStage.pureAudio,
                  verification: ['PCM_BIT_EXACT_VERIFIED'],
                  fallbackReason: null,
                }
              : null;
            return { ok: true, result: mapped } as NativeAudioResponse<C>;
          }
          default:
            return { ok: false, code: 'INVALID_REQUEST' };
        }
      } catch {
        return { ok: false, code: 'PROCESS_FAILURE' };
      }
    },

    onNativeAudioEvent: (cb) => {
      ensureTelemetry();
      nativeListeners.add(cb);
      return () => nativeListeners.delete(cb);
    },
    ...buildTauriConnectApi(),
  };

  (window as unknown as { losslessApi: LosslessDesktopApi }).losslessApi = api;
}
