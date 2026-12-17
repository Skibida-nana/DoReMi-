import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  FolderPlus,
  History,
  ListMusic,
  Play,
  RefreshCw,
  Server,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  trackLibrarySource,
  unifiedLibrarySources,
  type LibrarySourceId,
} from '../../../shared/contracts/library-source';
import { buildRemoteArtworkMediaUrl } from '../../../shared/contracts/media-protocol';
import type { RemoteTrackDto } from '../../../shared/types/connect';
import {
  formatLocalDateKey,
  type GeneratedMix,
  type RecommendedAlbum,
  type RecommendedArtist,
} from '../../../shared/utils/discovery-engine';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { LibrarySourcePicker } from '../components/LibrarySourcePicker';
import { LibraryTrackMenu } from '../components/LibraryTrackMenu';
import { connectStore, useConnectState } from '../stores/connect-store';
import { libraryStore, useLibraryState } from '../stores/library-store';
import { playerActions, usePlaybackCoreState } from '../stores/player-store';
import { uiStore, useUiState } from '../stores/ui-store';

const EMPTY_REMOTE_TRACKS: RemoteTrackDto[] = [];

interface DisplayTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  source: LibrarySourceId;
}

function MixCollageArtwork({
  urls,
  alt,
  sizeClass = 'h-full w-full',
}: {
  urls: readonly string[];
  alt: string;
  sizeClass?: string;
}) {
  if (urls.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 gap-[1px] bg-black/30 ${sizeClass}`}>
        {urls.slice(0, 4).map((url, idx) => (
          <img
            key={`${alt}-${idx}`}
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied !== '1') {
                img.dataset.fallbackApplied = '1';
                img.src = DEFAULT_DOREMI_ARTWORK_URL;
              }
            }}
            className="h-full w-full object-cover"
          />
        ))}
      </div>
    );
  }
  const single = urls[0] || DEFAULT_DOREMI_ARTWORK_URL;
  return (
    <img
      src={single}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        const img = e.currentTarget;
        if (img.dataset.fallbackApplied !== '1') {
          img.dataset.fallbackApplied = '1';
          img.src = DEFAULT_DOREMI_ARTWORK_URL;
        }
      }}
      className={`object-cover ${sizeClass}`}
    />
  );
}

/**
 * Phase 7.10 RC4: Personalized Music Discovery Home.
 * Answers "What should I listen to now?" while preserving Editorial Playlist Gallery on /playlists.
 */
export function HomePage() {
  const ui = useUiState();
  const library = useLibraryState();
  const connect = useConnectState();
  const player = usePlaybackCoreState();
  const userAccent = uiStore.getUserAccentPalette();
  const isLight = uiStore.getEffectiveThemeMode() === 'light';
  const [dateKey, setDateKey] = useState(() => formatLocalDateKey());

  useEffect(() => {
    const syncDate = () => {
      const next = formatLocalDateKey();
      setDateKey((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  const sources = useMemo(
    () => unifiedLibrarySources(connect.clientSnapshot),
    [connect.clientSnapshot],
  );
  const activeSource =
    sources.find((s) => s.id === ui.librarySourceId) ?? sources[0];
  const isLocal = activeSource.id === 'local' || activeSource.id === 'all';
  const hostId = activeSource.id.startsWith('connect:') ? activeSource.id.slice('connect:'.length) : '';

  const [remoteState, setRemoteState] = useState<{
    key: string;
    tracks: RemoteTrackDto[];
    hasMore: boolean;
    total: number;
    revision?: string;
    loading: boolean;
    error: boolean;
  }>({ key: '', tracks: EMPTY_REMOTE_TRACKS, hasMore: false, total: 0, loading: false, error: false });

  const requestGenRef = useRef(0);
  const remoteScopeKey = `${activeSource.id}:${activeSource.status}:${connect.clientSnapshot?.connectionGeneration ?? 0}:${ui.homeDiscoveryRefreshTick}`;

  useEffect(() => {
    if (isLocal || activeSource.status !== 'ready') {
      return;
    }
    const gen = ++requestGenRef.current;
    setRemoteState((prev) =>
      prev.key === remoteScopeKey
        ? { ...prev, loading: false, error: false }
        : {
            key: remoteScopeKey,
            tracks: EMPTY_REMOTE_TRACKS,
            hasMore: false,
            total: 0,
            revision: undefined,
            loading: true,
            error: false,
          },
    );

    const fetchHostSample = (silent = false) => {
      void connectStore
        .browseLibraryPage(hostId, 'tracks', { limit: 100, offset: 0 })
        .then((page) => {
          if (requestGenRef.current !== gen) return;
          const tracks = page.items as RemoteTrackDto[];
          connectStore.registerLibraryTracks(hostId, tracks);
          setRemoteState((prev) => {
            if (
              silent &&
              prev.key === remoteScopeKey &&
              prev.revision &&
              page.catalogRevision &&
              prev.revision === page.catalogRevision &&
              prev.tracks.length === tracks.length
            ) {
              return prev;
            }
            return {
              key: remoteScopeKey,
              tracks,
              hasMore: Boolean(page.hasMore),
              total: page.total,
              revision: page.catalogRevision,
              loading: false,
              error: false,
            };
          });
        })
        .catch(() => {
          if (requestGenRef.current !== gen || silent) return;
          setRemoteState({
            key: remoteScopeKey,
            tracks: EMPTY_REMOTE_TRACKS,
            hasMore: false,
            total: 0,
            revision: undefined,
            loading: false,
            error: true,
          });
        });
    };

    fetchHostSample(false);

    const onWindowFocus = () => {
      if (requestGenRef.current === gen) {
        fetchHostSample(true);
      }
    };
    window.addEventListener('focus', onWindowFocus);
    return () => {
      requestGenRef.current += 1;
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [isLocal, activeSource.status, hostId, remoteScopeKey]);

  const remoteTracks =
    !isLocal && remoteState.key === remoteScopeKey ? remoteState.tracks : EMPTY_REMOTE_TRACKS;
  const remoteHasMore =
    !isLocal && remoteState.key === remoteScopeKey ? remoteState.hasMore : false;
  const remoteRevision =
    !isLocal && remoteState.key === remoteScopeKey ? remoteState.revision : undefined;
  const isRemoteLoading = !isLocal && activeSource.status === 'ready' && remoteState.loading;
  const isRemoteError = !isLocal && activeSource.status === 'ready' && remoteState.error;

  // Restore Home scroll position once async Host content has finished loading
  useEffect(() => {
    if (isRemoteLoading) return;
    const saved = uiStore.getRouteScrollTop(`home:${activeSource.id}`);
    if (saved <= 0) return;
    const rafId = window.requestAnimationFrame(() => {
      const mainEl = document.querySelector('main');
      if (mainEl && mainEl.scrollTop !== saved) {
        mainEl.scrollTop = saved;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeSource.id, isRemoteLoading, remoteTracks.length]);

  const snapshot = useMemo(
    () => uiStore.getHomeDiscoverySnapshot(activeSource.id, remoteTracks, remoteRevision),
    [
      activeSource.id,
      remoteTracks,
      remoteRevision,
      dateKey,
      ui.homeDiscoveryRefreshTick,
      library.tracks,
      connect.unifiedRemoteTracks,
      ui.favoriteIds,
      ui.statsVersion,
      ui.preferences.historyPersonalizationEnabled,
      ui.metadataOverridesByTrackId,
      ui.customCoversByTrackId,
      ui.recentlyPlayedIds,
    ],
  );

  const trackMap = useMemo(() => {
    const map = new Map<string, DisplayTrack>();
    if (isLocal) {
      for (const t of uiStore.getUnifiedTracks()) {
        map.set(t.id, {
          id: t.id,
          title: t.title,
          artist: t.artist,
          album: t.albumTitle,
          coverUrl: t.coverUrl,
          source: 'local',
        });
      }
    } else {
      for (const rt of remoteTracks) {
        const id = `remote::${hostId}::${rt.trackId}`;
        map.set(id, {
          id,
          title: rt.title,
          artist: rt.artist,
          album: rt.album ?? '',
          coverUrl:
            rt.hasArtwork && connect.clientSnapshot?.activeHost?.hostId === hostId
              ? buildRemoteArtworkMediaUrl(hostId, rt.trackId)
              : DEFAULT_DOREMI_ARTWORK_URL,
          source: activeSource.id,
        });
      }
    }
    return map;
  }, [
    isLocal,
    hostId,
    activeSource.id,
    remoteTracks,
    connect.clientSnapshot?.activeHost?.hostId,
    library.tracks,
    ui.metadataOverridesByTrackId,
    ui.customCoversByTrackId,
  ]);

  const getArtworkUrlsForMix = (mix: GeneratedMix): string[] => {
    const urls = mix.artworkTrackIds
      .map((id) => trackMap.get(id)?.coverUrl)
      .filter((u): u is string => Boolean(u));
    return urls.length > 0 ? urls : [DEFAULT_DOREMI_ARTWORK_URL];
  };

  // Active / restored paused session card (Continue Listening) strictly scoped to activeSource
  const activeSessionTrack = useMemo(() => {
    if (!player.currentTrackId) return null;
    if (activeSource.id !== 'all' && trackLibrarySource(player.currentTrackId) !== activeSource.id) {
      return null;
    }
    if (isLocal) {
      const localHit = trackMap.get(player.currentTrackId);
      if (localHit) {
        return {
          id: localHit.id,
          title: localHit.title,
          artist: localHit.artist,
          coverUrl: localHit.coverUrl,
        };
      }
      return null;
    }
    const remoteHit = trackMap.get(player.currentTrackId);
    if (remoteHit) {
      return {
        id: remoteHit.id,
        title: remoteHit.title,
        artist: remoteHit.artist,
        coverUrl: remoteHit.coverUrl,
      };
    }
    // Fallback for restored remote tracks outside the first 100 browse page
    const record = connectStore.getRemoteTrackRecord(player.currentTrackId);
    if (record) {
      const rawId = player.currentTrackId.startsWith(`remote::${hostId}::`)
        ? player.currentTrackId.slice(`remote::${hostId}::`.length)
        : record.id;
      return {
        id: player.currentTrackId,
        title: record.title,
        artist: record.artist,
        coverUrl:
          connect.clientSnapshot?.activeHost?.hostId === hostId
            ? buildRemoteArtworkMediaUrl(hostId, rawId)
            : DEFAULT_DOREMI_ARTWORK_URL,
      };
    }
    return null;
  }, [player.currentTrackId, activeSource.id, isLocal, hostId, trackMap, connect.clientSnapshot?.activeHost?.hostId]);

  const handleOpenAlbum = (album: RecommendedAlbum) => {
    if (isLocal) {
      const derived = uiStore.getDerivedAlbums().find((a) => a.id === album.albumKey);
      if (derived) {
        uiStore.openAlbumDetail(derived.id);
        return;
      }
      uiStore.openLibraryTab('albums');
      return;
    }
    void uiStore.playGeneratedMix(
      {
        id: `mix:${activeSource.id}:album:${album.albumKey}`,
        kind: 'personal-daily',
        title: album.albumTitle,
        subtitle: album.artist,
        reason: album.reason,
        source: activeSource.id,
        trackIds: album.trackIds,
        artworkTrackIds: [album.coverTrackId],
        dateKey: snapshot.dateKey,
        isPersonalized: false,
      },
      album.trackIds[0],
      remoteTracks,
    );
  };

  const handleOpenArtist = (artist: RecommendedArtist) => {
    if (isLocal) {
      uiStore.openArtistDetail(artist.artistName);
      return;
    }
    void uiStore.playGeneratedMix(
      {
        id: `mix:${activeSource.id}:artist:${artist.artistKey}`,
        kind: 'artist-mix',
        title: `Mix · ${artist.artistName}`,
        subtitle: 'Nghệ sĩ từ máy chủ',
        reason: artist.reason,
        source: activeSource.id,
        trackIds: artist.trackIds,
        artworkTrackIds: [artist.coverTrackId],
        seedArtist: artist.artistName,
        dateKey: snapshot.dateKey,
        isPersonalized: false,
      },
      artist.trackIds[0],
      remoteTracks,
    );
  };

  const handleImportLocalFolder = async () => {
    if (window.losslessApi?.importFolder) {
      await libraryStore.importFolder();
    } else {
      uiStore.openLibraryTab('songs');
    }
  };

  const renderRemoteBlockedState = () => (
    <section
      data-testid="home-remote-unavailable"
      className="lp-glass-panel mx-auto mt-6 max-w-xl rounded-[26px] p-8 text-center"
    >
      <Server className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
      <h2 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
        {activeSource.status === 'revoked'
          ? 'Quyền truy cập máy chủ đã bị thu hồi'
          : activeSource.status === 'connecting'
            ? 'Đang kết nối tới máy chủ…'
            : 'Máy chủ nhạc hiện đang ngoại tuyến'}
      </h2>
      <p className="mt-2 text-[13.5px] text-[var(--text-secondary)]">
        Thư viện cục bộ trên máy tính này vẫn luôn sẵn sàng hoạt động offline.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={() => uiStore.setLibrarySource('local')}
          style={{
            backgroundColor: userAccent.activeHex,
            color: userAccent.onAccentText,
          }}
          className="rounded-full px-5 py-2 text-[13px] font-semibold transition hover:brightness-110"
        >
          Chuyển về Máy tính này
        </button>
        <button
          type="button"
          onClick={() => uiStore.navigate('server')}
          className="lp-btn-ghost rounded-full px-5 py-2 text-[13px] font-medium"
        >
          Mở NỐT Connect
        </button>
      </div>
    </section>
  );

  const renderEmptyLibraryState = () => (
    <section
      data-testid="home-empty-library"
      className="lp-glass-panel mx-auto mt-8 max-w-2xl rounded-[28px] p-9 text-center"
    >
      <div
        className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--border-glass)]"
        style={{ backgroundColor: `rgba(${userAccent.glowRgb}, 0.14)` }}
      >
        <Disc3 className="h-8 w-8" style={{ color: userAccent.activeHex }} />
      </div>
      <h2 className="mt-5 font-display text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
        Bắt đầu không gian âm nhạc của bạn
      </h2>
      <p className="mx-auto mt-2.5 max-w-md text-[14px] leading-relaxed text-[var(--text-secondary)]">
        Thêm thư mục nhạc lossless/hi-res từ máy tính hoặc kết nối tới máy chủ NỐT Connect để khám phá Daily Mix, gợi ý album và nghệ sĩ.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          data-testid="home-empty-import-btn"
          onClick={() => void handleImportLocalFolder()}
          style={{
            backgroundColor: userAccent.activeHex,
            color: userAccent.onAccentText,
          }}
          className="flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold shadow-md transition hover:brightness-110"
        >
          <FolderPlus className="h-4 w-4" />
          Thêm thư mục nhạc
        </button>
        <button
          type="button"
          onClick={() => uiStore.navigate('server')}
          className="lp-btn-ghost flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-medium"
        >
          <Server className="h-4 w-4" />
          Kết nối NỐT Connect
        </button>
      </div>
    </section>
  );

  const quickPickTracks = snapshot.quickPicks
    .map((id) => trackMap.get(id))
    .filter((t): t is DisplayTrack => Boolean(t));

  const rediscoverTracks =
    isLocal && snapshot.personalizationEnabled
      ? snapshot.rediscoverTrackIds
          .slice(0, 6)
          .map((id) => trackMap.get(id))
          .filter((t): t is DisplayTrack => Boolean(t))
      : [];

  const recentlyAddedTracks = isLocal
    ? snapshot.recentlyAddedTrackIds
        .slice(0, 6)
        .map((id) => trackMap.get(id))
        .filter((t): t is DisplayTrack => Boolean(t))
    : [];

  const unplayedTracks =
    isLocal && snapshot.personalizationEnabled
      ? snapshot.unplayedTrackIds
          .slice(0, 6)
          .map((id) => trackMap.get(id))
          .filter((t): t is DisplayTrack => Boolean(t))
      : [];

  const recentPlayedTracks = snapshot.recentlyPlayedTrackIds
    .slice(0, 6)
    .map((id) => trackMap.get(id))
    .filter((t): t is DisplayTrack => Boolean(t));

  return (
    <div data-testid="home-discovery-page" className="mx-auto w-full max-w-[1400px] space-y-8 pb-36 pt-2">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--text-muted)]">
            {isLocal
              ? snapshot.isColdStart
                ? 'Khám phá bộ sưu tập'
                : 'Dành cho bạn hôm nay'
              : `Khám phá từ ${activeSource.name}`}
          </p>
          <h1 className="mt-1 font-display text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[40px]">
            Nghe gì hôm nay?
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sources.length > 1 && (
            <LibrarySourcePicker
              sources={sources}
              value={activeSource.id}
            />
          )}
          <button
            type="button"
            data-testid="home-refresh-btn"
            onClick={() => uiStore.refreshHomeDiscovery()}
            title="Làm mới gợi ý"
            className="lp-btn-ghost flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
          <button
            type="button"
            data-testid="home-open-playlist-gallery-btn"
            onClick={() => uiStore.navigate('playlists')}
            className="lp-btn-ghost flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium"
          >
            <ListMusic className="h-3.5 w-3.5" />
            <span>Playlist Gallery</span>
          </button>
        </div>
      </div>

      {!isLocal && activeSource.status !== 'ready' ? (
        renderRemoteBlockedState()
      ) : isRemoteLoading ? (
        <div className="lp-glass-panel rounded-[24px] p-8 text-center text-[14px] text-[var(--text-secondary)]">
          Đang tải gợi ý từ {activeSource.name}…
        </div>
      ) : isRemoteError ? (
        <section
          data-testid="home-remote-error"
          className="lp-glass-panel mx-auto mt-6 max-w-xl rounded-[26px] p-8 text-center"
        >
          <Server className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h2 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
            Không thể tải gợi ý từ {activeSource.name}
          </h2>
          <p className="mt-2 text-[13.5px] text-[var(--text-secondary)]">
            Vui lòng thử làm mới kết nối hoặc chuyển về thư viện cục bộ trên máy tính này.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => uiStore.refreshHomeDiscovery()}
              style={{
                backgroundColor: userAccent.activeHex,
                color: userAccent.onAccentText,
              }}
              className="rounded-full px-5 py-2 text-[13px] font-semibold transition hover:brightness-110"
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => uiStore.setLibrarySource('local')}
              className="lp-btn-ghost rounded-full px-5 py-2 text-[13px] font-medium"
            >
              Chuyển về Máy tính này
            </button>
          </div>
        </section>
      ) : snapshot.trackCount === 0 ? (
        renderEmptyLibraryState()
      ) : (
        <>
          {!isLocal && (
            <p className="text-[12px] text-[var(--text-muted)]">
              {remoteHasMore
                ? `Đang khám phá từ ${remoteTracks.length} bản thu đầu của máy chủ ${activeSource.name}. Lịch sử nghe cá nhân luôn được giữ riêng trên thiết bị này.`
                : `Đang khám phá theo metadata từ máy chủ ${activeSource.name}. Lịch sử nghe cá nhân luôn được giữ riêng trên thiết bị này.`}
            </p>
          )}

          {/* Editorial Asymmetric Top Composition: Featured Mix + Continue Listening */}
          <div
            className={
              snapshot.featuredMix && (activeSessionTrack || recentPlayedTracks.length > 0)
                ? 'grid items-stretch gap-5 lg:grid-cols-12'
                : 'space-y-6'
            }
          >
            {snapshot.featuredMix && (
              <section
                data-testid="home-featured-mix"
                className={`lp-glass-panel relative overflow-hidden rounded-[20px] p-5 sm:p-6 ${
                  activeSessionTrack || recentPlayedTracks.length > 0
                    ? 'lg:col-span-7 flex items-center'
                    : 'max-w-4xl'
                }`}
                style={{
                  backgroundImage: `radial-gradient(circle at 12% 45%, rgba(${userAccent.glowRgb}, ${
                    isLight ? '0.14' : '0.18'
                  }) 0%, transparent 62%)`,
                }}
              >
                <div className="flex w-full flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-[14px] border border-[var(--border-glass)] shadow-xl sm:h-40 sm:w-40">
                    <MixCollageArtwork
                      urls={getArtworkUrlsForMix(snapshot.featuredMix)}
                      alt={snapshot.featuredMix.title}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        {snapshot.featuredMix.subtitle}
                      </span>
                    </div>
                    <h2 className="font-display text-[22px] font-bold leading-snug tracking-tight text-[var(--text-primary)] sm:text-[26px]">
                      {snapshot.featuredMix.title}
                    </h2>
                    <p className="max-w-xl text-[13.5px] text-[var(--text-secondary)]">
                      {snapshot.featuredMix.reason} · {snapshot.featuredMix.trackIds.length} bài hát
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                      <button
                        type="button"
                        data-testid="home-featured-play-btn"
                        onClick={() =>
                          void uiStore.playGeneratedMix(
                            snapshot.featuredMix!,
                            undefined,
                            remoteTracks,
                          )
                        }
                        style={{
                          backgroundColor: userAccent.activeHex,
                          color: userAccent.onAccentText,
                        }}
                        className="flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-semibold shadow-md transition hover:brightness-110"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Phát ngay
                      </button>
                      <button
                        type="button"
                        data-testid="home-featured-open-btn"
                        onClick={() => uiStore.openMixDetail(snapshot.featuredMix!)}
                        className="lp-btn-ghost rounded-full px-4 py-2 text-[13px] font-medium"
                      >
                        Xem danh sách
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {(activeSessionTrack || recentPlayedTracks.length > 0) && (
              <section
                data-testid="home-continue-listening"
                className={`flex flex-col justify-between space-y-3 ${
                  snapshot.featuredMix ? 'lg:col-span-5' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-[17px] font-semibold text-[var(--text-primary)]">
                    <History className="h-4 w-4 text-[var(--text-muted)]" />
                    Tiếp tục nghe
                  </h2>
                </div>

                <div
                  className={
                    snapshot.featuredMix
                      ? 'flex flex-1 flex-col justify-center gap-2.5'
                      : 'grid gap-3 md:grid-cols-2 lg:grid-cols-3'
                  }
                >
                  {activeSessionTrack && (
                    <div
                      data-testid="home-resume-session-card"
                      className="lp-glass-panel flex items-center gap-3.5 rounded-[14px] p-3 transition hover:border-[var(--border-glass)]"
                    >
                      <img
                        src={activeSessionTrack.coverUrl}
                        alt={activeSessionTrack.title}
                        className="h-14 w-14 shrink-0 rounded-[10px] object-cover"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallbackApplied !== '1') {
                            img.dataset.fallbackApplied = '1';
                            img.src = DEFAULT_DOREMI_ARTWORK_URL;
                          }
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--user-accent)]">
                          {player.status === 'playing' ? 'Đang phát' : 'Phiên gần nhất · Tạm dừng'}
                        </span>
                        <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                          {activeSessionTrack.title}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-secondary)]">
                          {activeSessionTrack.artist}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="home-resume-session-btn"
                        onClick={() => void playerActions.togglePlayPause()}
                        style={{
                          backgroundColor: userAccent.activeHex,
                          color: userAccent.onAccentText,
                        }}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md transition hover:scale-105"
                        aria-label={player.status === 'playing' ? 'Tạm dừng' : 'Tiếp tục phát'}
                      >
                        <Play className="h-4 w-4 fill-current" />
                      </button>
                    </div>
                  )}

                  {recentPlayedTracks
                    .filter((t) => t.id !== activeSessionTrack?.id)
                    .slice(0, snapshot.featuredMix ? (activeSessionTrack ? 1 : 2) : activeSessionTrack ? 2 : 3)
                    .map((track) => (
                      <button
                        key={`recent-${track.id}`}
                        type="button"
                        onClick={() => void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)}
                        className="lp-glass-subtle group flex items-center gap-3.5 rounded-[14px] p-2.5 text-left transition hover:border-[var(--border-glass)] hover:bg-[var(--surface-hover)]"
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-[10px] object-cover"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied !== '1') {
                              img.dataset.fallbackApplied = '1';
                              img.src = DEFAULT_DOREMI_ARTWORK_URL;
                            }
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                            Vừa nghe gần đây
                          </span>
                          <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                            {track.title}
                          </p>
                          <p className="truncate text-[12px] text-[var(--text-secondary)]">
                            {track.artist}
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-glass-strong)] text-[var(--text-primary)] opacity-75 transition group-hover:opacity-100">
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </span>
                      </button>
                    ))}
                </div>
              </section>
            )}
          </div>

          {/* Quick Picks */}
          {quickPickTracks.length > 0 && (
            <section data-testid="home-quick-picks" className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                    Chọn nhanh
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    <span className="lp-wallpaper-caption">
                      {snapshot.isColdStart
                        ? 'Một số bản thu nổi bật để bắt đầu ngay'
                        : 'Cân bằng giữa bài bạn thích và gợi ý mới'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => uiStore.openLibraryTab('songs')}
                  className="text-[12px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  Mở Thư viện →
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
                {quickPickTracks.map((track) => {
                  const isActive = player.currentTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      data-testid={`quick-pick-item-${track.id}`}
                      className={`group flex items-center gap-3.5 rounded-[12px] border p-2 transition hover:border-[var(--border-subtle)] hover:bg-[var(--surface-glass-subtle)] ${
                        isActive
                          ? 'border-[var(--user-accent)]/50 bg-[var(--surface-glass-subtle)]'
                          : 'border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)
                        }
                        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl"
                        aria-label={`Phát ${track.title}`}
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied !== '1') {
                              img.dataset.fallbackApplied = '1';
                              img.src = DEFAULT_DOREMI_ARTWORK_URL;
                            }
                          }}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                          <Play className="h-4 w-4 fill-white text-white" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`truncate text-[13.5px] font-semibold ${
                            isActive ? 'text-[var(--user-accent)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-secondary)]">
                          {track.artist}
                          {track.album ? ` · ${track.album}` : ''}
                        </p>
                      </button>

                      {isLocal && (
                        <LibraryTrackMenu
                          trackId={track.id}
                          unavailable={false}
                          play={() => void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Made For You / Daily Mixes */}
          {snapshot.mixes.length > 0 && (
            <section data-testid="home-daily-mixes" className="space-y-3.5">
              <div>
                <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                  {snapshot.isColdStart ? 'Tuyển tập gợi ý' : 'Dành riêng cho bạn'}
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {snapshot.isColdStart
                    ? 'Tạo tự động từ bộ sưu tập hiện có — không trộn vào Playlist đã lưu'
                    : 'Mix tự động theo thói quen nghe nhạc và thể loại'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {snapshot.mixes.map((mix) => (
                  <div
                    key={mix.id}
                    data-testid={`daily-mix-card-${mix.kind}`}
                    className="lp-glass-panel group flex flex-col overflow-hidden rounded-[22px] p-3 transition hover:border-[var(--border-glass)] hover:bg-[var(--surface-hover)]"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black/25">
                      <button
                        type="button"
                        onClick={() => uiStore.openMixDetail(mix)}
                        className="h-full w-full text-left"
                        aria-label={`Mở ${mix.title}`}
                      >
                        <MixCollageArtwork
                          urls={getArtworkUrlsForMix(mix)}
                          alt={mix.title}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void uiStore.playGeneratedMix(mix, undefined, remoteTracks)}
                        style={{
                          backgroundColor: userAccent.activeHex,
                          color: userAccent.onAccentText,
                        }}
                        aria-label={`Phát ${mix.title}`}
                        className="absolute right-2.5 bottom-2.5 flex h-10 w-10 items-center justify-center rounded-full shadow-lg opacity-0 translate-y-1 transition group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100"
                      >
                        <Play className="h-4 w-4 fill-current" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => uiStore.openMixDetail(mix)}
                      className="mt-3 min-w-0 text-left"
                    >
                      <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {mix.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[var(--text-secondary)]">
                        {mix.subtitle} · {mix.trackIds.length} bài
                      </p>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recommended Albums */}
          {snapshot.recommendedAlbums.length > 0 && (
            <section data-testid="home-recommended-albums" className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                  Album nên nghe
                </h2>
                {isLocal && (
                  <button
                    type="button"
                    onClick={() => uiStore.openLibraryTab('albums')}
                    className="text-[12px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    Xem tất cả Album →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {snapshot.recommendedAlbums.slice(0, 5).map((album) => {
                  const coverUrl =
                    trackMap.get(album.coverTrackId)?.coverUrl ?? DEFAULT_DOREMI_ARTWORK_URL;
                  return (
                    <button
                      key={album.albumKey}
                      type="button"
                      data-testid={`recommended-album-${album.albumKey}`}
                      onClick={() => handleOpenAlbum(album)}
                      className="not-card-interactive lp-glass-panel group flex flex-col overflow-hidden rounded-[22px] p-3 text-left hover:border-[var(--border-glass)] hover:bg-[var(--surface-hover)]"
                    >
                      <div className="aspect-square w-full overflow-hidden rounded-2xl bg-black/25">
                        <img
                          src={coverUrl}
                          alt={album.albumTitle}
                          loading="lazy"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied !== '1') {
                              img.dataset.fallbackApplied = '1';
                              img.src = DEFAULT_DOREMI_ARTWORK_URL;
                            }
                          }}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                        />
                      </div>
                      <p className="mt-3 truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {album.albumTitle}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                        {album.artist}
                      </p>
                      <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                        {album.reason}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recommended Artists */}
          {snapshot.recommendedArtists.length > 0 && (
            <section data-testid="home-recommended-artists" className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                  Nghệ sĩ gợi ý
                </h2>
                {isLocal && (
                  <button
                    type="button"
                    onClick={() => uiStore.openLibraryTab('artists')}
                    className="text-[12px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    Xem tất cả Nghệ sĩ →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {snapshot.recommendedArtists.slice(0, 5).map((artist) => {
                  const coverUrl =
                    trackMap.get(artist.coverTrackId)?.coverUrl ?? DEFAULT_DOREMI_ARTWORK_URL;
                  return (
                    <button
                      key={artist.artistKey}
                      type="button"
                      data-testid={`recommended-artist-${artist.artistKey}`}
                      onClick={() => handleOpenArtist(artist)}
                      className="not-card-interactive lp-glass-panel group flex flex-col items-center rounded-[22px] p-4 text-center hover:border-[var(--border-glass)] hover:bg-[var(--surface-hover)]"
                    >
                      <div className="h-24 w-24 overflow-hidden rounded-full border border-[var(--border-glass)] bg-black/25 shadow-md">
                        <img
                          src={coverUrl}
                          alt={artist.artistName}
                          loading="lazy"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied !== '1') {
                              img.dataset.fallbackApplied = '1';
                              img.src = DEFAULT_DOREMI_ARTWORK_URL;
                            }
                          }}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-3 w-full truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {artist.artistName}
                      </p>
                      <p className="mt-0.5 w-full truncate text-[11.5px] text-[var(--text-muted)]">
                        {artist.reason}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Rediscover / Recently Added / Unplayed */}
          {(rediscoverTracks.length >= 2 || recentlyAddedTracks.length > 0 || unplayedTracks.length > 0) && (
            <section data-testid="home-smart-collections" className="grid gap-5 lg:grid-cols-2">
              {rediscoverTracks.length >= 2 && (
                <div className="lp-glass-panel space-y-3 rounded-[24px] p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-[16px] font-semibold text-[var(--text-primary)]">
                        Gặp lại giai điệu cũ
                      </h3>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        Đã từng nghe nhưng lâu rồi chưa mở lại
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void uiStore.playSmartCollection('rediscover')}
                      className="lp-btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Phát tất cả
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {rediscoverTracks.slice(0, 4).map((track) => (
                      <button
                        key={`redisc-${track.id}`}
                        type="button"
                        onClick={() =>
                          void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)
                        }
                        className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-[var(--surface-hover)]"
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {track.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                            {track.artist}
                          </p>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {recentlyAddedTracks.length > 0 && isLocal && (
                <div className="lp-glass-panel space-y-3 rounded-[24px] p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-[16px] font-semibold text-[var(--text-primary)]">
                        Mới thêm vào thư viện
                      </h3>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        Những bản thu mới nhập gần đây
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void uiStore.playSmartCollection('recently-added')}
                      className="lp-btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Phát mới nhất
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {recentlyAddedTracks.slice(0, 4).map((track) => (
                      <button
                        key={`added-${track.id}`}
                        type="button"
                        onClick={() =>
                          void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)
                        }
                        className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-[var(--surface-hover)]"
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {track.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                            {track.artist}
                          </p>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {unplayedTracks.length > 0 && rediscoverTracks.length < 2 && (
                <div className="lp-glass-panel space-y-3 rounded-[24px] p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-[16px] font-semibold text-[var(--text-primary)]">
                        Chưa từng nghe
                      </h3>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        Những bản thu đang chờ bạn khám phá
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void uiStore.playSmartCollection('unplayed')}
                      className="lp-btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Nghe thử
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {unplayedTracks.slice(0, 4).map((track) => (
                      <button
                        key={`unplayed-${track.id}`}
                        type="button"
                        onClick={() =>
                          void uiStore.playQuickPick(track.id, activeSource.id, remoteTracks)
                        }
                        className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-[var(--surface-hover)]"
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {track.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                            {track.artist}
                          </p>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
