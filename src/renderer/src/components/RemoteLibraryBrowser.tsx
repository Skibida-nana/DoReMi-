import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ArrowLeft, Disc3, Play } from 'lucide-react';
import { buildRemoteTrackId } from '../../../shared/contracts/connect-api';
import type { librarySources } from '../../../shared/contracts/library-source';
import { buildRemoteArtworkMediaUrl } from '../../../shared/contracts/media-protocol';
import type {
  ConnectClientSnapshot, RemoteAlbumDto, RemoteArtistDto, RemoteBrowseTrackOptions,
  RemoteLibraryPage, RemoteTrackDto,
} from '../../../shared/types/connect';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { connectStore } from '../stores/connect-store';
import { usePlaybackTrackId } from '../stores/player-store';
import { uiStore } from '../stores/ui-store';
import { formatDurationSeconds } from '../utils/formatters';
import { useLibraryBrowseAnchor, useLibraryBrowseView } from '../utils/use-library-browse';
import { LibraryTrackMenu } from './LibraryTrackMenu';
import { CustomSelect } from './CustomSelect';

type Source = Extract<ReturnType<typeof librarySources>[number], { id: `connect:${string}` }>;
type Item = RemoteTrackDto | RemoteAlbumDto | RemoteArtistDto;
type Page = RemoteLibraryPage<Item>;
const PAGE_SIZE = 100;
const VIEWS = [
  { id: 'tracks', label: 'Bài hát', capability: 'songs' },
  { id: 'albums', label: 'Album', capability: 'albums' },
  { id: 'artists', label: 'Nghệ sĩ', capability: 'artists' },
] as const;
const STATUS = {
  offline: 'Máy chủ đang ngoại tuyến.',
  unavailable: 'Nguồn này chưa kết nối.',
  revoked: 'Quyền truy cập nguồn này không còn hiệu lực.',
  connecting: 'Đang kết nối tới máy chủ…',
};
const BUTTON = 'lp-btn-ghost rounded-full px-3 py-1.5 text-[12px] disabled:opacity-40';
const INPUT = 'lp-surface-input h-9 rounded-full px-3 text-[12px]';

function isTrack(item: Item): item is RemoteTrackDto {
  return 'trackId' in item;
}

export function RemoteLibraryBrowser({ source, snapshot, search = false }: {
  source: Source;
  snapshot: ConnectClientSnapshot | null;
  search?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostId = source.id.slice('connect:'.length);
  const sourceKey = `${source.id}/${search ? 'search' : 'library'}`;
  const [navigation, setNavigation] = useLibraryBrowseView(sourceKey);
  const view = VIEWS.find(({ id }) => id === navigation.view)?.id ?? 'tracks';
  const detail = navigation.detail;
  const viewKey = `${sourceKey}/${detail ? detail.kind + '/' + detail.id : view}`;
  const [browse, updateBrowse] = useLibraryBrowseView(viewKey, `${sourceKey}/${detail ? detail.kind : view}`);
  const query = (search && !detail ? navigation.query : browse.query).slice(0, 120).trim();
  const canFetch = source.status === 'ready' && (!search || Boolean(query) || Boolean(detail));
  const generationKey = JSON.stringify([sourceKey, source.status, snapshot?.connectionGeneration, snapshot?.summary?.updatedAt]);
  const [sortSupport, setSortSupport] = useState('');
  const supportsHostSort = sortSupport === generationKey;
  const sort = supportsHostSort && ['title', 'artist', 'album', 'track_number'].includes(browse.sort)
    ? browse.sort as RemoteBrowseTrackOptions['sort'] : undefined;
  const descending = Boolean(sort && browse.descending);
  const scopeKey = JSON.stringify([generationKey, viewKey, query, sort, descending]);
  const offset = browse.pageScope === scopeKey ? browse.pageOffset : 0;
  const catalogRevision = browse.catalogRevision;
  const [refresh, setRefresh] = useState(0);
  const requestKey = JSON.stringify([scopeKey, offset, refresh]);
  const [result, setResult] = useState<{ key: string; page?: Page; error?: true }>({ key: '' });
  const page = canFetch && result.key === requestKey ? result.page : undefined;
  const failed = canFetch && result.key === requestKey && result.error;
  const tracks = useMemo(() => page?.items.filter(isTrack) ?? [], [page]);
  const activeTrack = usePlaybackTrackId();
  const inFlight = useRef<Promise<void>>(Promise.resolve());
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>({ key: '', ids: new Set() });
  const lastClicked = useRef<{ key: string; index: number } | null>(null);
  const selected = selection.key === requestKey ? selection.ids : undefined;

  useLibraryBrowseAnchor(`${viewKey}/${offset}`, rootRef, { ready: page !== undefined });

  useEffect(() => {
    if (source.status === 'revoked') {
      uiStore.libraryBrowse.clearSourceSession(source.id);
      setResult({ key: '' });
      setSelection({ key: '', ids: new Set() });
    }
  }, [source.id, source.status]);

  useEffect(() => {
    if (!canFetch) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      inFlight.current = inFlight.current.then(async () => {
        if (cancelled) return;
        try {
          const value = await connectStore.browseLibraryPage(hostId, detail ? 'tracks' : view, {
            offset, limit: PAGE_SIZE, query: query || undefined, sort, descending,
            albumKey: detail?.kind === 'album' ? detail.id : undefined,
            artist: detail?.kind === 'artist' ? detail.id : undefined,
          });
          if (cancelled) return;
          if (value.catalogRevision) setSortSupport(generationKey);
          if (offset && catalogRevision && value.catalogRevision !== catalogRevision) {
            updateBrowse({ pageOffset: 0, pageScope: scopeKey, catalogRevision: undefined });
            setRefresh((revision) => revision + 1);
            return;
          }
          setResult({ key: requestKey, page: value });
        } catch {
          if (!cancelled) setResult({ key: requestKey, error: true });
        }
      });
    }, query ? 220 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canFetch, hostId, detail, view, offset, query, sort, descending, generationKey, scopeKey, requestKey, catalogRevision, updateBrowse]);

  function selectRow(event: MouseEvent, track: RemoteTrackDto, index: number) {
    if (event.shiftKey) {
      const start = lastClicked.current?.key === requestKey ? lastClicked.current.index : index;
      const between = tracks.slice(Math.min(start, index), Math.max(start, index) + 1);
      setSelection({ key: requestKey, ids: new Set([...(selected ?? []), ...between.map((entry) => entry.trackId)]) });
    } else {
      lastClicked.current = { key: requestKey, index };
      const ids = new Set(selected);
      if (ids.has(track.trackId)) ids.delete(track.trackId);
      else ids.add(track.trackId);
      setSelection({ key: requestKey, ids });
    }
  }

  function playTrack(track: RemoteTrackDto) {
    if (track.availabilityState !== 'available' || !page) return;
    const visibleTracks = search && !detail ? [track] : tracks.filter((item) => item.availabilityState === 'available');
    const ids = connectStore.registerLibraryTracks(hostId, visibleTracks);
    if (ids.length === 0) return;
    uiStore.playFromContext({
      contextId: `remote-${search && !detail ? 'search' : 'library'}-${hostId}`,
      label: detail?.name ?? source.name,
      kind: search && !detail ? 'search' : detail?.kind ?? 'library',
      trackIds: ids,
      libraryScope: { source: source.id, closed: detail !== null || (!search && Boolean(query)) },
    }, buildRemoteTrackId(hostId, track.trackId));
  }

  function queueTracks(items: RemoteTrackDto[], origin: 'manual' | 'play-next') {
    const ids = connectStore.registerLibraryTracks(hostId, items);
    if (ids.length) uiStore.queueTrackBatch(ids, origin);
  }

  function changePage(nextOffset: number) {
    updateBrowse({ pageOffset: nextOffset, pageScope: scopeKey, catalogRevision: page?.catalogRevision });
    setRefresh((revision) => revision + 1);
  }

  function openDetail(kind: 'album' | 'artist', id: string, name: string) {
    if (detail?.kind === kind && detail.id === id) return;
    const detailTrail = detail ? [...navigation.detailTrail.slice(-15), detail] : [];
    setNavigation({ detail: { kind, id, name }, detailTrail });
  }

  function closeDetail() {
    setNavigation({ detail: navigation.detailTrail.at(-1) ?? null, detailTrail: navigation.detailTrail.slice(0, -1) });
  }

  return (
    <div ref={rootRef} className="space-y-4" onKeyDown={(event) => {
      if ((event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') ||
          event.target instanceof HTMLSelectElement) return;
      if (event.key === 'Escape') setSelection({ key: requestKey, ids: new Set() });
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && tracks.length) {
        event.preventDefault();
        setSelection({ key: requestKey, ids: new Set(tracks.map((track) => track.trackId)) });
      }
    }}>
      {source.status !== 'ready' ? (
        <div role="status" className="lp-glass-panel space-y-3 rounded-[22px] p-6 text-[13px] text-[var(--text-secondary)]">
          <p>{STATUS[source.status]}</p>
          <button type="button" className={BUTTON} onClick={() => {
            connectStore.setServerPageTab('connect');
            uiStore.navigate('server');
          }}>Mở NỐT Connect</button>
        </div>
      ) : (
        <>
          <div className="lp-glass-panel flex flex-wrap items-center gap-2 rounded-[22px] px-4 py-3">
            {detail ? (
              <>
                <button type="button" className={BUTTON} onClick={closeDetail}>
                  <ArrowLeft className="mr-1 inline h-4 w-4" />Quay lại
                </button>
                <h2 tabIndex={-1} data-browse-heading className="mr-3 text-sm font-semibold">{detail.name}</h2>
              </>
            ) : (
              VIEWS.filter(({ capability }) => source.capabilities[capability]).map(({ id, label }) => (
                <button type="button" key={id} aria-pressed={view === id}
                  className={`${BUTTON} ${view === id ? 'bg-[var(--surface-hover)] font-semibold' : ''}`}
                  onClick={() => setNavigation({ view: id })}>{label}</button>
              ))
            )}
            <input type="search" maxLength={120} data-testid="remote-search-input"
              aria-label={search && !detail ? 'Tìm trên nguồn nhạc' : 'Lọc danh sách'}
              className={`min-w-40 flex-1 ${INPUT}`}
              placeholder={search && !detail ? 'Tìm trên nguồn nhạc…' : 'Lọc danh sách…'}
              value={search && !detail ? navigation.query : browse.query}
              onChange={(event) => (search && !detail ? setNavigation : updateBrowse)({ query: event.target.value })} />
            {supportsHostSort && (detail || view === 'tracks') && (!search || detail) && (
              <>
                <CustomSelect
                  ariaLabel="Sắp xếp bài hát"
                  className="h-9 rounded-full text-[12px]"
                  value={sort ?? ''}
                  options={[
                    { value: '', label: 'Thứ tự của máy chủ' },
                    { value: 'title', label: 'Tên bài' },
                    { value: 'artist', label: 'Nghệ sĩ' },
                    { value: 'album', label: 'Album' },
                    { value: 'track_number', label: 'Đĩa và số bài' },
                  ]}
                  onChange={(nextSort) => updateBrowse({ sort: nextSort })}
                />
                {sort && <button type="button" className={BUTTON} onClick={() => updateBrowse({ descending: !browse.descending })}>
                  {browse.descending ? 'Giảm dần' : 'Tăng dần'}
                </button>}
              </>
            )}
            <button type="button" className={BUTTON} disabled={!canFetch} onClick={() => changePage(0)}>Làm mới</button>
          </div>

          {selected?.size ? (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span>{selected.size} bài đã chọn</span>
              <button type="button" className={BUTTON} onClick={() =>
                queueTracks(tracks.filter((track) => selected.has(track.trackId)), 'play-next')}>Phát tiếp theo</button>
              <button type="button" className={BUTTON} onClick={() =>
                queueTracks(tracks.filter((track) => selected.has(track.trackId)), 'manual')}>Thêm vào hàng đợi</button>
              <button type="button" className={BUTTON} onClick={() =>
                setSelection({ key: requestKey, ids: new Set() })}>Bỏ chọn</button>
            </div>
          ) : null}

          {!canFetch || failed || !page || page.items.length === 0 ? (
            <div role="status" className="lp-glass-panel rounded-[22px] p-6 text-[13px] text-[var(--text-secondary)]">
              {!canFetch ? 'Nhập từ khóa để tìm nhạc trên máy chủ.'
                : failed ? 'Không thể tải thư viện. Hãy thử làm mới hoặc kiểm tra kết nối.'
                : !page ? 'Đang tải thư viện…'
                : query ? 'Không có kết quả phù hợp.' : 'Máy chủ chưa chia sẻ nhạc trong mục này.'}
            </div>
          ) : (
            <div className="lp-glass-panel divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[22px]">
              {page.items.map((item, index) => {
                if (!isTrack(item)) {
                  const album = 'albumKey' in item;
                  const id = album ? item.albumKey : item.name;
                  const title = album ? item.title : item.name;
                  return (
                    <button type="button" key={id} data-browse-id={id}
                      onClick={() => openDetail(album ? 'album' : 'artist', id, title)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--surface-hover)]">
                      <Disc3 className="h-5 w-5 text-[var(--text-muted)]" />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{title}</span>
                      <span className="text-[12px] text-[var(--text-muted)]">
                        {album && [item.artist, item.edition].filter(Boolean).join(' · ')} {item.trackCount} bài
                      </span>
                    </button>
                  );
                }
                const compositeId = buildRemoteTrackId(hostId, item.trackId);
                if (connectStore.isTrackExcluded(compositeId)) return null;
                const focusedTrack = activeTrack === compositeId;
                const unavailable = item.availabilityState !== 'available';
                return (
                  <div key={item.trackId} data-browse-id={item.trackId} tabIndex={-1}
                    data-testid={`remote-track-row-${item.trackId}`}
                    className={`flex items-center gap-3 px-4 py-2.5 ${focusedTrack || selected?.has(item.trackId) ? 'bg-[var(--surface-hover)]' : ''}`}>
                    <input type="checkbox" aria-label={`Chọn ${item.title}`} checked={selected?.has(item.trackId) ?? false}
                      onClick={(event) => selectRow(event, item, index)} onChange={() => {}} />
                    <button type="button" disabled={unavailable} aria-label={`Phát ${item.title}`}
                      onClick={(event) => {
                        if (event.ctrlKey || event.metaKey || event.shiftKey) selectRow(event, item, index);
                        else playTrack(item);
                      }} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-55">
                      <img src={item.hasArtwork ? buildRemoteArtworkMediaUrl(hostId, item.trackId, 'thumb', item.artworkHash)
                        : DEFAULT_DOREMI_ARTWORK_URL} alt="" loading="lazy" decoding="async"
                        onError={(event) => {
                          if (event.currentTarget.getAttribute('src') !== DEFAULT_DOREMI_ARTWORK_URL) {
                            event.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                          }
                        }} className="h-10 w-10 rounded-lg object-cover" />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold">{item.title}</span>
                        <span className="block truncate text-[12px] text-[var(--text-muted)]">
                          {[item.artist, item.album, item.codec?.toUpperCase(), unavailable && 'Không khả dụng'].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                    <span className="text-[12px] text-[var(--text-muted)]">
                      {item.durationMs ? formatDurationSeconds(Math.round(item.durationMs / 1000)) : '—'}
                    </span>
                    <button type="button" aria-label="Phát" disabled={unavailable} onClick={() => playTrack(item)} className={BUTTON}>
                      <Play className="h-4 w-4" />
                    </button>
                    <LibraryTrackMenu trackId={item.trackId} unavailable={unavailable} play={() => playTrack(item)}
                      queue={(origin) => queueTracks([item], origin)}
                      actions={[
                        ...(item.albumKey && item.album ? [{
                          label: 'Đến Album', run: () => openDetail('album', item.albumKey!, item.album!),
                        }] : []),
                        { label: 'Đến Nghệ sĩ', run: () => openDetail('artist', item.artist, item.artist) },
                      ]}
                      info={[item.title, item.artist, item.album, item.codec?.toUpperCase(), item.bitDepth && `${item.bitDepth}-bit`,
                        item.sampleRateHz && `${item.sampleRateHz} Hz`].filter(Boolean).join(' · ')} />
                  </div>
                );
              })}
            </div>
          )}
          {page && (offset > 0 || page.hasMore) && (
            <nav aria-label="Trang danh sách" className="flex items-center justify-end gap-3 text-[12px]">
              <button type="button" className={BUTTON} disabled={!offset} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}>Trang trước</button>
              <span>{offset + 1}–{offset + page.items.length} / {page.total}</span>
              <button type="button" className={BUTTON} disabled={!page.hasMore} onClick={() => changePage(offset + PAGE_SIZE)}>Trang sau</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
