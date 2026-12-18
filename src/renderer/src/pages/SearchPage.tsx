import { useMemo, useRef, type ReactNode } from 'react';
import { Disc3, Play, Search, X } from 'lucide-react';
import { searchLibraryTracks } from '../../../shared/utils/library-search';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { LibrarySourcePicker } from '../components/LibrarySourcePicker';
import { LibraryTrackMenu } from '../components/LibraryTrackMenu';
import { trackLibrarySource, type LibrarySourceId } from '../../../shared/contracts/library-source';
import type { PrototypeTrack } from '../data/prototype-catalog';
import { useConnectState } from '../stores/connect-store';
import { useLibraryState } from '../stores/library-store';
import { uiStore, useUiState } from '../stores/ui-store';
import { formatDurationSeconds } from '../utils/formatters';
import { useWindowedListSlice } from '../utils/use-windowed-slice';
import { useLibraryBrowseAnchor, useLibrarySource } from '../utils/use-library-browse';
import {
  matchesNormalizedVietnameseQuery,
  normalizeVietnameseText,
} from '../utils/vietnamese-search';

const QUICK_SUGGESTIONS = ['flac', '24-bit', 'alac', 'wav'];

export function SearchPage() {
  const { librarySourceId } = useUiState();
  const { source, sources } = useLibrarySource(librarySourceId);
  const sourcePicker = <LibrarySourcePicker sources={sources} value={source.id} />;
  return <LocalSearchPage sourceId={source.id} sourcePicker={sourcePicker} />;
}

function LocalSearchPage({ sourceId, sourcePicker }: { sourceId: LibrarySourceId; sourcePicker: ReactNode }) {
  const ui = useUiState();
  const library = useLibraryState();
  const connect = useConnectState();
  const query = ui.searchQuery;
  const accent = uiStore.getUserAccentPalette();
  const songsContainerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const allTracks = useMemo(() => {
    const unified = uiStore.getUnifiedTracks();
    if (sourceId === 'all') return unified;
    return unified.filter((t) => (t.sourceId ?? (t.source === 'remote' ? trackLibrarySource(t.id) : 'local')) === sourceId);
  }, [library.tracks, connect.unifiedRemoteTracks, sourceId]);
  const allAlbums = useMemo(() => {
    const albums = uiStore.getDerivedAlbums();
    if (sourceId === 'all') return albums;
    const activeAlbumIds = new Set(allTracks.map((t) => t.albumId));
    return albums.filter((a) => activeAlbumIds.has(a.id));
  }, [library.tracks, connect.unifiedRemoteTracks, sourceId, allTracks]);
  const artists = useMemo(() => Array.from(new Set([
    ...allTracks.map((track) => track.artist),
    ...allAlbums.map((album) => album.artist),
  ])), [allTracks, allAlbums]);
  const coverByArtist = useMemo(() => {
    const covers = new Map<string, string>();
    for (const album of allAlbums) if (!covers.has(album.artist)) covers.set(album.artist, album.coverUrl);
    return covers;
  }, [allAlbums]);

  const results = useMemo(() => {
    const normalizedQuery = normalizeVietnameseText(query);
    if (!normalizedQuery) {
      return { songs: [], albums: [], artists: [], playlists: [] };
    }

    const songs = searchLibraryTracks(allTracks, normalizedQuery, (track) => ({
      id: track.id, title: track.title, artist: track.artist, album: track.albumTitle,
      extra: `${track.formatBadge} ${track.genre ?? ''} ${track.year ?? ''}`,
    }));

    const albums = allAlbums.filter(
      (a) =>
        matchesNormalizedVietnameseQuery(a.title, normalizedQuery) ||
        matchesNormalizedVietnameseQuery(a.artist, normalizedQuery) ||
        matchesNormalizedVietnameseQuery(a.edition, normalizedQuery) ||
        matchesNormalizedVietnameseQuery(a.genre, normalizedQuery),
    );

    const artistNames = artists.filter((name) => matchesNormalizedVietnameseQuery(name, normalizedQuery));

    const playlists = ui.playlists.filter(
      (p) =>
        matchesNormalizedVietnameseQuery(p.name, normalizedQuery) ||
        matchesNormalizedVietnameseQuery(p.description, normalizedQuery),
    );

    return { songs, albums, artists: artistNames, playlists };
  }, [query, allTracks, allAlbums, artists, ui.playlists]);

  const songSlice = useWindowedListSlice({
    containerRef: songsContainerRef,
    totalItems: results.songs.length,
    itemHeightPx: 62,
  });
  const visibleSongs = useMemo(
    () => results.songs.slice(songSlice.startIndex, songSlice.endIndex),
    [results.songs, songSlice.startIndex, songSlice.endIndex],
  );
  const orderedSongIds = useMemo(() => results.songs.map(({ id }) => id), [results.songs]);
  useLibraryBrowseAnchor('local/search', rootRef, {
    ready: !library.isLoadingInitial, listRef: songsContainerRef, rowIds: orderedSongIds, rowHeight: 62,
  });

  const hasQuery = query.trim().length > 0;
  const totalCount =
    results.songs.length +
    results.albums.length +
    results.artists.length +
    results.playlists.length;

  function playSearchTrack(track: PrototypeTrack): void {
    const context = {
      contextId: `search-${ui.librarySourceId}`,
      label: 'Tìm kiếm trong thư viện',
      kind: 'search' as const,
      trackIds: [track.id],
      libraryScope: { source: ui.librarySourceId, closed: false },
    };
    void uiStore.playTrack(track.id, context);
  }

  return (
    <div ref={rootRef} className="mx-auto w-full max-w-[1200px] space-y-8 pb-36">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 data-browse-heading tabIndex={-1} className="font-display mt-1 text-[30px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Tìm kiếm trong thư viện
        </h1>
        {sourcePicker}
      </div>

      {/* Prominent Frosted Search Field */}
      <div className="lp-glass-panel relative flex items-center rounded-full px-5 py-3.5">
        <Search className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
        <input
          type="text"
          maxLength={120}
          aria-label="Tìm trong thư viện cục bộ"
          autoFocus={!uiStore.libraryBrowse.getAnchor('local/search')?.focus}
          value={query}
          onChange={(e) => uiStore.setSearchQuery(e.target.value)}
          placeholder='Tìm bài hát, album, nghệ sĩ, CJK hoặc tiếng Việt không dấu (vd: "den vau")...'
          className="ml-3.5 flex-1 bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => uiStore.setSearchQuery('')}
            aria-label="Xóa từ khóa"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Quick search chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-[var(--text-muted)]">Thử tìm nhanh:</span>
        {QUICK_SUGGESTIONS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => uiStore.setSearchQuery(chip)}
            className="lp-btn-ghost rounded-full px-3.5 py-1 text-[12px]"
          >
            {chip}
          </button>
        ))}
      </div>

      {!hasQuery ? (
        <div className="space-y-8">
          {allAlbums.length > 0 ? (
            <section className="space-y-3">
              <h2 className="not-type-section-title text-[var(--text-primary)]">
                Album trong thư viện
              </h2>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-6">
                {allAlbums.slice(0, 6).map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => uiStore.openAlbumDetail(album.id)}
                    className="group text-left"
                  >
                    <div className="aspect-square w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-sm transition-transform duration-200 group-hover:scale-[1.02]">
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        onError={(e) => {
                          if (e.currentTarget.src !== DEFAULT_DOREMI_ARTWORK_URL) {
                            e.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                          }
                        }}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-2 truncate text-[13px] font-medium text-[var(--text-primary)]">
                      {album.title}
                    </p>
                    <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                      {album.artist}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Disc3 className="h-10 w-10 text-[var(--text-muted)]/55" />
              <p className="mt-3 text-[14px] font-medium text-[var(--text-primary)]">
                Nhập tên bài hát, album hoặc nghệ sĩ để bắt đầu tìm kiếm
              </p>
              <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
                Hỗ trợ tiếng Việt không dấu, CJK và lọc theo định dạng FLAC, ALAC, WAV.
              </p>
            </div>
          )}

          {artists.length > 0 && (
            <section className="space-y-3">
              <h2 className="not-type-section-title text-[var(--text-primary)]">
                Nghệ sĩ nổi bật
              </h2>
              <div className="flex flex-wrap gap-2.5">
                {artists.slice(0, 8).map((name) => {
                  const cover = coverByArtist.get(name) ?? DEFAULT_DOREMI_ARTWORK_URL;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => uiStore.openArtistDetail(name)}
                      className="flex items-center gap-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] py-1.5 pl-1.5 pr-3.5 text-[12.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                    >
                      <img
                        src={cover}
                        alt={name}
                        onError={(e) => {
                          if (e.currentTarget.src !== DEFAULT_DOREMI_ARTWORK_URL) {
                            e.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                          }
                        }}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                      <span className="max-w-[140px] truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      ) : totalCount === 0 ? (
        <div className="lp-glass-panel not-search-results-enter flex flex-col items-center justify-center rounded-[26px] py-20 text-center">
          <Disc3 className="h-10 w-10 text-[var(--text-muted)]/55" />
          <p className="mt-4 text-[16px] font-medium text-[var(--text-primary)]">
            Không có kết quả cho &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Kiểm tra lại chính tả hoặc thử tìm theo tên album, nghệ sĩ hoặc định dạng FLAC/WAV.
          </p>
          {sourceId !== 'all' && (
            <button
              type="button"
              onClick={() => uiStore.setLibrarySource('all')}
              className="not-btn-secondary mt-5"
            >
              Tìm trên tất cả nguồn
            </button>
          )}
        </div>
      ) : (
        <div className="not-search-results-enter space-y-8">
          {/* Strongest Match Hero (evidence-based top ranked song) */}
          {results.songs[0] && (
            <section className="space-y-2.5" data-testid="search-top-match">
              <h2 className="font-display text-[14px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Khớp nhất
              </h2>
              <div className="lp-glass-panel flex flex-wrap items-center justify-between gap-4 rounded-[22px] p-4">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <img
                    src={results.songs[0].coverUrl}
                    alt={results.songs[0].albumTitle}
                    onError={(e) => {
                      if (e.currentTarget.src !== DEFAULT_DOREMI_ARTWORK_URL) {
                        e.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                      }
                    }}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-semibold text-[var(--text-primary)]">
                      {results.songs[0].title}
                    </p>
                    <p className="mt-0.5 truncate text-[12.5px] text-[var(--text-secondary)]">
                      {results.songs[0].artist} · {results.songs[0].albumTitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={results.songs[0].status !== 'available'}
                  onClick={() => playSearchTrack(results.songs[0])}
                  style={{ backgroundColor: accent.activeHex, color: accent.onAccentText }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold shadow-sm transition hover:brightness-110 disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Phát ngay</span>
                </button>
              </div>
            </section>
          )}

          {/* Grouped Results: Songs */}
          {results.songs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
                Bài hát ({results.songs.length})
              </h2>
              <div
                ref={songsContainerRef}
                className="lp-glass-panel divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[22px]"
              >
                {songSlice.topSpacerPx > 0 && (
                  <div aria-hidden="true" style={{ height: `${songSlice.topSpacerPx}px` }} />
                )}
                {visibleSongs.map((track) => (
                  <div key={track.id} data-browse-id={track.id} tabIndex={-1}
                    className="flex h-[62px] items-center gap-2 px-5 hover:bg-[var(--surface-glass-light)]">
                  <button
                    type="button"
                    disabled={track.status !== 'available'}
                    onClick={() => playSearchTrack(track)}
                    className="flex h-full min-w-0 flex-1 items-center gap-4 text-left disabled:opacity-55"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.albumTitle}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.dataset.fallbackApplied !== '1') {
                          img.dataset.fallbackApplied = '1';
                          img.src = DEFAULT_DOREMI_ARTWORK_URL;
                        }
                      }}
                      className="h-10 w-10 rounded-lg border border-[var(--border-subtle)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {track.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {track.artist} · {track.albumTitle}
                      </p>
                    </div>
                    <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] md:inline-block">
                      {track.formatBadge}
                    </span>
                    <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                      {formatDurationSeconds(track.durationSec)}
                    </span>
                  </button>
                  <LibraryTrackMenu trackId={track.id} unavailable={track.status !== 'available'} playlist
                    play={() => playSearchTrack(track)}
                    actions={[
                      { label: 'Đến Album', run: () => uiStore.openAlbumDetail(track.albumId) },
                      { label: 'Đến Nghệ sĩ', run: () => uiStore.openArtistDetail(track.artist) },
                    ]}
                    info={[track.title, track.artist, track.albumTitle, track.formatBadge].join(' · ')} />
                  </div>
                ))}
                {songSlice.bottomSpacerPx > 0 && (
                  <div aria-hidden="true" style={{ height: `${songSlice.bottomSpacerPx}px` }} />
                )}
              </div>
            </section>
          )}

          {/* Grouped Results: Albums */}
          {results.albums.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
                Album ({results.albums.length})
              </h2>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {results.albums.map((album) => (
                  <button
                    key={album.id}
                    data-browse-id={album.id}
                    type="button"
                    onClick={() => uiStore.openAlbumDetail(album.id)}
                    className="lp-glass-panel rounded-[20px] p-3.5 text-left transition hover:-translate-y-0.5"
                  >
                    <img
                      src={album.coverUrl}
                      alt={album.title}
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full rounded-[14px] border border-[var(--border-subtle)] object-cover"
                    />
                    <p className="mt-2.5 truncate text-[14px] font-semibold text-[var(--text-primary)]">
                      {album.title}
                    </p>
                    <p className="truncate text-[12px] text-[var(--text-muted)]">{[album.artist, album.edition].filter(Boolean).join(' · ')}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Grouped Results: Artists */}
          {results.artists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
                Nghệ sĩ ({results.artists.length})
              </h2>
              <div className="flex flex-wrap gap-3">
                {results.artists.map((artistName) => {
                  const cover = coverByArtist.get(artistName);
                  return (
                    <button
                      key={artistName}
                      data-browse-id={artistName}
                      type="button"
                      onClick={() => uiStore.openArtistDetail(artistName)}
                      className="lp-glass-subtle flex items-center gap-3 rounded-full py-2 pr-5 pl-2.5 transition hover:bg-[var(--surface-hover)]"
                    >
                      {cover && (
                        <img
                          src={cover}
                          alt={artistName}
                          loading="lazy"
                          className="h-9 w-9 rounded-full object-cover"
                        />
                      )}
                      <span className="text-[13.5px] font-medium text-[var(--text-primary)]">
                        {artistName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Grouped Results: Playlists */}
          {results.playlists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
                Playlist ({results.playlists.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {results.playlists.map((pl) => (
                  <div
                    key={pl.id}
                    data-browse-id={pl.id}
                    onClick={() => uiStore.openPlaylistDetail(pl.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        uiStore.openPlaylistDetail(pl.id);
                      }
                    }}
                    className="lp-glass-panel flex cursor-pointer items-center justify-between gap-4 rounded-[20px] p-4 text-left transition hover:-translate-y-0.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                        {pl.name}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {pl.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        uiStore.playPlaylist(pl.id);
                      }}
                      aria-label={`Phát ${pl.name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: accent.activeHex,
                        color: accent.onAccentText,
                      }}
                    >
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
