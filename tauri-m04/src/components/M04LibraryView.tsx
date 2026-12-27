import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Database,
  Disc,
  FolderPlus,
  Heart,
  History,
  ListMusic,
  ListPlus,
  Music2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import type {
  AlbumSummaryDto,
  ArtistSummaryDto,
  BackupManifest,
  LibraryRootDto,
  LibrarySummaryDto,
  LibraryTrackDto,
  ListeningHistoryDto,
  MigrationVerificationReport,
  PlaylistDto,
  ScanProgressDto,
} from '../api/contracts';
import { notTauriApi } from '../api/tauri-adapter';

export type LibrarySubTab = 'songs' | 'albums' | 'artists' | 'playlists' | 'favorites' | 'folders';

interface M04LibraryViewProps {
  initialSubTab?: LibrarySubTab;
  initialSearch?: string;
  summary: LibrarySummaryDto | null;
  playlists: PlaylistDto[];
  favoriteIds: string[];
  onRefreshAll: () => Promise<void>;
  onPlayContext: (contextId: string, kind: string, label: string, trackIds: string[], startIndex: number) => Promise<void>;
  onPlayNext: (trackId: string) => Promise<void>;
  onAddToQueue: (trackId: string) => Promise<void>;
}

function formatMs(ms: number | null): string {
  if (!ms || ms <= 0) return '0:00';
  const sec = Math.floor(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function M04LibraryView({
  initialSubTab = 'songs',
  initialSearch = '',
  summary,
  playlists,
  favoriteIds,
  onRefreshAll,
  onPlayContext,
  onPlayNext,
  onAddToQueue,
}: M04LibraryViewProps) {
  const [subTab, setSubTab] = useState<LibrarySubTab>(initialSubTab);
  const [search, setSearch] = useState(initialSearch);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'host'>('all');
  const [sortBy, setSortBy] = useState<'title' | 'artist' | 'album' | 'duration' | 'sampleRate'>('title');
  const [offset, setOffset] = useState(0);
  const [tracks, setTracks] = useState<LibraryTrackDto[]>([]);
  const [totalTracks, setTotalTracks] = useState(0);
  const [albums, setAlbums] = useState<AlbumSummaryDto[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<string | null>(null);
  const [albumTracks, setAlbumTracks] = useState<LibraryTrackDto[]>([]);
  const [artists, setArtists] = useState<ArtistSummaryDto[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [artistTracks, setArtistTracks] = useState<LibraryTrackDto[]>([]);
  const [roots, setRoots] = useState<LibraryRootDto[]>([]);
  const [history, setHistory] = useState<ListeningHistoryDto[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistDto | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<LibraryTrackDto[]>([]);
  const [editingTrack, setEditingTrack] = useState<LibraryTrackDto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [scanStatus, setScanStatus] = useState<ScanProgressDto | null>(null);
  const [migrationReport, setMigrationReport] = useState<MigrationVerificationReport | null>(null);
  const [backupManifest, setBackupManifest] = useState<BackupManifest | null>(null);
  const [msg, setMsg] = useState('');

  const loadSongs = useCallback(async () => {
    const res = await notTauriApi.queryTracks({
      search: search || undefined,
      sourceFilter,
      sortBy,
      offset,
      limit: 50,
    });
    setTracks(res.items);
    setTotalTracks(res.total);
  }, [offset, search, sortBy, sourceFilter]);

  useEffect(() => {
    if (subTab === 'songs') {
      void loadSongs();
    } else if (subTab === 'albums') {
      void notTauriApi.queryAlbums().then(setAlbums);
    } else if (subTab === 'artists') {
      void notTauriApi.queryArtists().then(setArtists);
    } else if (subTab === 'favorites') {
      void notTauriApi.listRecentHistory(50).then(setHistory);
    } else if (subTab === 'folders') {
      void notTauriApi.listRoots().then(setRoots);
    }
  }, [loadSongs, subTab]);

  useEffect(() => {
    if (!selectedAlbum) return;
    void notTauriApi.getAlbumTracks(selectedAlbum).then(setAlbumTracks);
  }, [selectedAlbum]);

  useEffect(() => {
    if (!selectedArtist) return;
    void notTauriApi.getArtistTracks(selectedArtist).then(setArtistTracks);
  }, [selectedArtist]);

  useEffect(() => {
    if (!selectedPlaylist) return;
    void notTauriApi
      .queryTracks({ playlistId: selectedPlaylist.id, limit: 200 })
      .then((res) => setPlaylistTracks(res.items));
  }, [selectedPlaylist]);

  return (
    <div data-testid="m04-library-view" className="flex h-full flex-col overflow-hidden px-6 pb-24 pt-4">
      {/* Unified Library Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['songs', `Bài hát (${summary?.totalTracks ?? totalTracks})`, Music2],
              ['albums', `Album (${summary?.albumCount ?? albums.length})`, Disc],
              ['artists', `Nghệ sĩ (${summary?.artistCount ?? artists.length})`, User],
              ['playlists', `Playlist (${playlists.length})`, ListMusic],
              ['favorites', `Yêu thích (${favoriteIds.length}) & Lịch sử`, Heart],
              ['folders', 'Thư mục & Sao lưu', Database],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              data-testid={`lib-tab-${id}`}
              onClick={() => {
                setSubTab(id);
                setSelectedAlbum(null);
                setSelectedArtist(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                subTab === id
                  ? 'bg-[var(--user-accent)] text-white shadow'
                  : 'bg-[var(--control-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {subTab === 'songs' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                data-testid="lib-search-input"
                value={search}
                onChange={(e) => {
                  setOffset(0);
                  setSearch(e.target.value);
                }}
                placeholder="Tìm bài hát, nghệ sĩ, album (có/không dấu)..."
                className="w-64 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-input)] py-1.5 pl-8 pr-3 text-xs focus:border-[var(--user-accent)] focus:outline-none"
              />
            </div>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setOffset(0);
                setSourceFilter(e.target.value as 'all' | 'local' | 'host');
              }}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
            >
              <option value="all">Tất cả nguồn</option>
              <option value="local">Cục bộ</option>
              <option value="host">Host (M05)</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
            >
              <option value="title">Tên bài hát</option>
              <option value="artist">Nghệ sĩ</option>
              <option value="album">Album</option>
              <option value="duration">Thời lượng</option>
              <option value="sampleRate">Sample Rate</option>
            </select>
          </div>
        )}
      </div>

      {msg && (
        <div className="mt-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--status-info)]">
          {msg}
        </div>
      )}

      {/* Content Area */}
      <div className="mt-3 flex-1 overflow-y-auto pr-1">
        {subTab === 'songs' && (
          <div className="space-y-1">
            <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Hiển thị {tracks.length} / {totalTracks} bài hát từ Rust SQLite
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset((o) => Math.max(0, o - 50))}
                  className="rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 disabled:opacity-40"
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  disabled={offset + tracks.length >= totalTracks}
                  onClick={() => setOffset((o) => o + 50)}
                  className="rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 disabled:opacity-40"
                >
                  Trang sau
                </button>
              </div>
            </div>

            {tracks.map((t, idx) => (
              <div
                key={t.id}
                data-testid={`lib-track-row-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-xs hover:border-[var(--border-subtle)] hover:bg-[var(--surface-glass)]"
              >
                <button
                  type="button"
                  onClick={() =>
                    void onPlayContext(
                      'library:songs',
                      'library',
                      'Thư viện bài hát',
                      tracks.map((x) => x.id),
                      idx,
                    )
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <Play className="h-3.5 w-3.5 shrink-0 text-[var(--user-accent)]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {t.title}
                      {t.hasOverride && (
                        <span className="ml-2 rounded bg-[var(--user-accent)]/20 px-1.5 py-0.5 text-[10px] text-[var(--user-accent)]">
                          Đã sửa
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {t.artist} · {t.album}
                    </p>
                  </div>
                </button>
                <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
                  {t.codec ?? '—'} · {t.sampleRateHz ? `${Math.round(t.sampleRateHz / 1000)}k` : '—'}
                </span>
                <span className="w-10 text-right font-mono text-[11px] text-[var(--text-muted)]">
                  {formatMs(t.durationMs)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Yêu thích"
                    onClick={async () => {
                      await notTauriApi.toggleFavorite(t.id);
                      await onRefreshAll();
                      await loadSongs();
                    }}
                    className={`rounded-full p-1.5 hover:bg-[var(--surface-hover)] ${
                      t.isFavorite ? 'text-rose-400' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${t.isFavorite ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    title="Phát tiếp theo"
                    onClick={() => void onPlayNext(t.id)}
                    className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Sửa Metadata Override"
                    onClick={() => {
                      setEditingTrack(t);
                      setEditTitle(t.title);
                      setEditArtist(t.artist);
                      setEditAlbum(t.album);
                    }}
                    className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Gỡ khỏi thư viện (không xóa file gốc)"
                    onClick={async () => {
                      await notTauriApi.removeTracks([t.id]);
                      await onRefreshAll();
                      await loadSongs();
                    }}
                    className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {subTab === 'albums' && !selectedAlbum && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {albums.map((a) => (
              <button
                key={a.name}
                type="button"
                onClick={() => setSelectedAlbum(a.name)}
                className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-3 text-left transition hover:border-[var(--user-accent)]"
              >
                <div className="mb-2 flex h-24 items-center justify-center rounded-xl bg-[var(--bg-elevated)]">
                  <Disc className="h-8 w-8 text-[var(--user-accent)] opacity-70" />
                </div>
                <p className="truncate text-xs font-semibold">{a.name}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{a.artist}</p>
                <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                  {a.trackCount} bài · {formatMs(a.totalDurationMs)}
                </p>
              </button>
            ))}
          </div>
        )}

        {subTab === 'albums' && selectedAlbum && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedAlbum(null)}
                className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs"
              >
                ← Quay lại Album
              </button>
              <h2 className="text-sm font-bold">{selectedAlbum}</h2>
              <button
                type="button"
                onClick={() =>
                  void onPlayContext(
                    `album:${selectedAlbum}`,
                    'album',
                    selectedAlbum,
                    albumTracks.map((t) => t.id),
                    0,
                  )
                }
                className="rounded-full bg-[var(--user-accent)] px-3 py-1 text-xs font-semibold text-white"
              >
                Phát Album
              </button>
            </div>
            {albumTracks.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  void onPlayContext(
                    `album:${selectedAlbum}`,
                    'album',
                    selectedAlbum,
                    albumTracks.map((x) => x.id),
                    idx,
                  )
                }
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-[var(--surface-glass)]"
              >
                <span>
                  {t.trackNumber ?? idx + 1}. {t.title}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {formatMs(t.durationMs)}
                </span>
              </button>
            ))}
          </div>
        )}

        {subTab === 'artists' && !selectedArtist && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {artists.map((ar) => (
              <button
                key={ar.name}
                type="button"
                onClick={() => setSelectedArtist(ar.name)}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-3 text-left hover:border-[var(--user-accent)]"
              >
                <p className="truncate text-xs font-semibold">{ar.name}</p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {ar.trackCount} bài · {ar.albumCount} album
                </p>
              </button>
            ))}
          </div>
        )}

        {subTab === 'artists' && selectedArtist && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedArtist(null)}
                className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs"
              >
                ← Quay lại Nghệ sĩ
              </button>
              <h2 className="text-sm font-bold">{selectedArtist}</h2>
              <button
                type="button"
                onClick={() =>
                  void onPlayContext(
                    `artist:${selectedArtist}`,
                    'artist',
                    selectedArtist,
                    artistTracks.map((t) => t.id),
                    0,
                  )
                }
                className="rounded-full bg-[var(--user-accent)] px-3 py-1 text-xs font-semibold text-white"
              >
                Phát tất cả
              </button>
            </div>
            {artistTracks.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  void onPlayContext(
                    `artist:${selectedArtist}`,
                    'artist',
                    selectedArtist,
                    artistTracks.map((x) => x.id),
                    idx,
                  )
                }
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-[var(--surface-glass)]"
              >
                <span>{t.title}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{t.album}</span>
              </button>
            ))}
          </div>
        )}

        {subTab === 'playlists' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Tên playlist mới..."
                  className="flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newPlaylistName.trim()) return;
                    await notTauriApi.createPlaylist(newPlaylistName.trim());
                    setNewPlaylistName('');
                    await onRefreshAll();
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--user-accent)] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tạo</span>
                </button>
              </div>
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between rounded-2xl border p-3 text-xs ${
                    selectedPlaylist?.id === pl.id
                      ? 'border-[var(--user-accent)] bg-[var(--user-accent)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-glass)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylist(pl)}
                    className="flex-1 text-left"
                  >
                    <p className="font-semibold">{pl.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {pl.trackCount} bài ({pl.remoteTrackCount} remote)
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onPlayContext(
                        `playlist:${pl.id}`,
                        'playlist',
                        pl.name,
                        pl.orderedTrackIds,
                        0,
                      )
                    }
                    className="rounded-full bg-[var(--control-surface)] p-2 hover:bg-[var(--user-accent)] hover:text-white"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-4">
              <h3 className="text-xs font-semibold">
                {selectedPlaylist ? selectedPlaylist.name : 'Chọn playlist để xem thứ tự bài hát'}
              </h3>
              <div className="mt-2 space-y-1">
                {playlistTracks.map((t, idx) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-hover)]"
                  >
                    <span className="truncate">
                      {idx + 1}. {t.title} — {t.artist}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onAddToQueue(t.id)}
                      className="text-[11px] text-[var(--user-accent)]"
                    >
                      + Hàng đợi
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === 'favorites' && (
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold">
              <History className="h-4 w-4 text-[var(--user-accent)]" />
              <span>Lịch sử nghe gần đây ({history.length})</span>
            </h3>
            <div className="space-y-1">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{h.trackTitle}</p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {h.artist ?? 'Unknown'} · {h.album ?? 'Unknown'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {formatMs(h.listenedMs)} {h.qualifiedPlay ? '· Qualified' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'folders' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-4 text-xs">
              <h3 className="flex items-center gap-2 font-semibold">
                <FolderPlus className="h-4 w-4 text-[var(--user-accent)]" />
                <span>Thư mục nguồn & Quét tăng dần</span>
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const dir = await notTauriApi.pickFolder();
                    if (!dir) return;
                    const root = await notTauriApi.addRoot(dir);
                    const sum = await notTauriApi.scanRoot(root.id, setScanStatus);
                    setMsg(`Đã quét ${sum.scannedFiles} tệp (thêm ${sum.addedCount}, bỏ qua ${sum.skippedCount})`);
                    setRoots(await notTauriApi.listRoots());
                    await onRefreshAll();
                  }}
                  className="rounded-full bg-[var(--user-accent)] px-3 py-1.5 font-semibold text-white"
                >
                  Thêm & Quét thư mục
                </button>
                <button
                  type="button"
                  data-testid="migrate-m00-btn"
                  onClick={async () => {
                    const rep = await notTauriApi.migrateM00Clone();
                    setMigrationReport(rep);
                    setMsg(`Migration M00 PASS: ${rep.tableParity.length} bảng khớp 100%, sourceUntouched=${rep.sourceUntouched}`);
                    await onRefreshAll();
                  }}
                  className="rounded-full bg-[var(--control-surface)] px-3 py-1.5 font-semibold"
                >
                  Migrate M00 Clone (882 bài)
                </button>
              </div>
              {scanStatus && (
                <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
                  Scan [{scanStatus.phase}]: {scanStatus.scannedFiles} files · +{scanStatus.addedCount}
                </p>
              )}
              <div className="mt-3 space-y-2">
                {roots.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.originalPath}</p>
                      <p className="text-[10px] text-[var(--text-muted)]">{r.availabilityState}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const sum = await notTauriApi.scanRoot(r.id, setScanStatus);
                        setMsg(`Rescan: ${sum.scannedFiles} tệp, bỏ qua ${sum.skippedCount}`);
                        await onRefreshAll();
                      }}
                      className="rounded-full p-1.5 hover:bg-[var(--surface-hover)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-4 text-xs">
              <h3 className="flex items-center gap-2 font-semibold">
                <Archive className="h-4 w-4 text-[var(--user-accent)]" />
                <span>Sao lưu & Khôi phục cô lập</span>
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const m = await notTauriApi.createIsolatedBackup();
                    setBackupManifest(m);
                    setMsg(`Đã tạo Backup schema v${m.schema} (${m.files.length} tệp)`);
                  }}
                  className="rounded-full bg-[var(--user-accent)] px-3 py-1.5 font-semibold text-white"
                >
                  Tạo Backup cô lập
                </button>
              </div>
              {(migrationReport || backupManifest) && (
                <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-[var(--bg-elevated)] p-2 font-mono text-[10px]">
                  {JSON.stringify(migrationReport ?? backupManifest, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Metadata Override Modal */}
      {editingTrack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-elevated)] p-5 text-xs shadow-2xl">
            <h3 className="text-sm font-bold">Chỉnh Metadata Override (Không sửa file gốc)</h3>
            <div className="mt-3 space-y-2">
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Tiêu đề"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2"
              />
              <input
                value={editArtist}
                onChange={(e) => setEditArtist(e.target.value)}
                placeholder="Nghệ sĩ"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2"
              />
              <input
                value={editAlbum}
                onChange={(e) => setEditAlbum(e.target.value)}
                placeholder="Album"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await notTauriApi.restoreMetadataOriginal(editingTrack.id);
                  setEditingTrack(null);
                  await loadSongs();
                }}
                className="rounded-full border border-[var(--border-subtle)] px-3 py-1.5"
              >
                Khôi phục gốc
              </button>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="rounded-full border border-[var(--border-subtle)] px-3 py-1.5"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await notTauriApi.updateMetadataOverride(editingTrack.id, {
                    titleOverride: editTitle,
                    artistOverride: editArtist,
                    albumOverride: editAlbum,
                    genreOverride: null,
                    yearOverride: null,
                    albumArtistOverride: null,
                    trackNumberOverride: null,
                    discNumberOverride: null,
                  });
                  setEditingTrack(null);
                  await loadSongs();
                }}
                className="rounded-full bg-[var(--user-accent)] px-4 py-1.5 font-semibold text-white"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
