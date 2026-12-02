import { useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Disc3, Play, Shuffle } from 'lucide-react';
import { buildRemoteArtworkMediaUrl } from '../../../shared/contracts/media-protocol';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { LibraryTrackMenu } from '../components/LibraryTrackMenu';
import { connectStore, useConnectState } from '../stores/connect-store';
import { useLibraryState } from '../stores/library-store';
import { usePlaybackTrackId } from '../stores/player-store';
import { uiStore, useUiState } from '../stores/ui-store';
import { formatDurationSeconds } from '../utils/formatters';

export function MixDetailPage() {
  const ui = useUiState();
  const library = useLibraryState();
  const connect = useConnectState();
  const activeTrackId = usePlaybackTrackId();
  const userAccent = uiStore.getUserAccentPalette();
  const isLight = ui.preferences.themeMode === 'light';
  const [savedPlaylistId, setSavedPlaylistId] = useState<string | null>(null);

  const mix = uiStore.getSelectedMix();

  const localTrackMap = useMemo(() => {
    const map = new Map(uiStore.getUnifiedTracks().map((t) => [t.id, t]));
    return map;
  }, [library.tracks, ui.metadataOverridesByTrackId, ui.customCoversByTrackId]);

  if (!mix) {
    return (
      <div data-testid="mix-detail-missing" className="mx-auto max-w-2xl py-20 text-center">
        <p className="text-[15px] text-[var(--text-secondary)]">
          Mix gợi ý này không còn trong phiên hiện tại.
        </p>
        <button
          type="button"
          onClick={() => uiStore.navigate('home')}
          className="lp-btn-ghost mt-4 rounded-full px-5 py-2 text-[13px] font-medium"
        >
          Quay lại Trang chủ
        </button>
      </div>
    );
  }

  const isLocal = mix.source === 'local';
  const hostId = !isLocal ? mix.source.slice('connect:'.length) : '';
  const snapshot = connect.clientSnapshot;
  const resolvedTracks = mix.trackIds
    .map((id) => {
      if (isLocal) {
        const t = localTrackMap.get(id);
        if (!t) return null;
        return {
          id: t.id,
          title: t.title,
          artist: t.artist,
          album: t.albumTitle,
          durationSec: t.durationSec,
          coverUrl: t.coverUrl,
          formatBadge: t.formatBadge,
          available: t.status === 'available',
        };
      }
      const rt = connectStore.getRemoteTrackRecord(id);
      if (!rt) return null;
      const rawTrackId = id.startsWith(`remote::${hostId}::`)
        ? id.slice(`remote::${hostId}::`.length)
        : rt.id;
      const coverUrl =
        snapshot?.activeHost?.hostId === hostId
          ? buildRemoteArtworkMediaUrl(hostId, rawTrackId)
          : DEFAULT_DOREMI_ARTWORK_URL;
      return {
        id,
        title: rt.title,
        artist: rt.artist,
        album: rt.album ?? '',
        durationSec: rt.duration_ms ? Math.round(rt.duration_ms / 1000) : 0,
        coverUrl,
        formatBadge: rt.codec?.toUpperCase() ?? 'REMOTE',
        available: true,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const collageUrls = mix.artworkTrackIds
    .map((id) => resolvedTracks.find((t) => t.id === id)?.coverUrl ?? DEFAULT_DOREMI_ARTWORK_URL)
    .slice(0, 4);

  const totalSec = resolvedTracks.reduce((acc, t) => acc + t.durationSec, 0);

  const handlePlayAll = async (shuffle: boolean) => {
    await uiStore.playGeneratedMix(mix, undefined, undefined, { shuffle });
  };

  const handleSaveAsPlaylist = async () => {
    const id = await uiStore.saveGeneratedMixAsPlaylist(mix);
    if (id) setSavedPlaylistId(id);
  };

  return (
    <div data-testid="mix-detail-page" className="mx-auto w-full max-w-[1360px] space-y-7 pb-36">
      <button
        type="button"
        data-testid="mix-detail-back-btn"
        onClick={() => uiStore.goBack()}
        className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại Trang chủ
      </button>

      <section
        className="lp-glass-panel relative overflow-hidden rounded-[28px] p-7 md:p-8"
        style={{
          background: isLight
            ? `linear-gradient(135deg, rgba(${userAccent.glowRgb}, 0.14) 0%, rgba(255, 255, 255, 0.90) 56%, rgba(246, 247, 251, 0.96) 100%)`
            : `linear-gradient(135deg, rgba(${userAccent.glowRgb}, 0.22) 0%, rgba(22, 25, 32, 0.86) 55%, rgba(12, 14, 18, 0.96) 100%)`,
        }}
      >
        <div className="flex flex-col items-start gap-7 md:flex-row md:items-end">
          <div className="h-[200px] w-[200px] shrink-0 overflow-hidden rounded-[22px] border border-[var(--border-glass)] bg-black/25 shadow-[0_24px_54px_rgba(0,0,0,0.4)]">
            {collageUrls.length >= 4 ? (
              <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[1px] bg-black/30">
                {collageUrls.map((url, idx) => (
                  <img
                    key={`${mix.id}-art-${idx}`}
                    src={url}
                    alt=""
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
            ) : collageUrls[0] ? (
              <img
                src={collageUrls[0]}
                alt={mix.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Disc3 className="h-14 w-14 text-[var(--text-muted)]" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <span
              className="inline-block rounded-full border px-3 py-0.5 text-[11px] font-medium"
              style={{
                borderColor: `rgba(${userAccent.glowRgb}, 0.4)`,
                backgroundColor: `rgba(${userAccent.glowRgb}, 0.14)`,
                color: 'var(--text-primary)',
              }}
            >
              {mix.subtitle} · Tuyển chọn tự động
            </span>

            <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.025em] text-[var(--text-primary)] md:text-[36px]">
              {mix.title}
            </h1>

            <p className="max-w-2xl text-[14px] leading-relaxed text-[var(--text-secondary)]">
              {mix.reason}
            </p>

            <p className="text-[12.5px] text-[var(--text-muted)]">
              {resolvedTracks.length} bài hát · {Math.max(1, Math.round(totalSec / 60))} phút
              {!isLocal && ' · Nguồn từ xa'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                data-testid="mix-detail-play-btn"
                onClick={() => void handlePlayAll(false)}
                style={{
                  backgroundColor: userAccent.activeHex,
                  color: userAccent.onAccentText,
                }}
                className="flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold shadow-md transition hover:brightness-110"
              >
                <Play className="h-4 w-4 fill-current" />
                Phát Mix
              </button>

              <button
                type="button"
                data-testid="mix-detail-shuffle-btn"
                onClick={() => void handlePlayAll(true)}
                className="lp-btn-ghost flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium"
              >
                <Shuffle className="h-4 w-4" />
                Trộn bài
              </button>

              {isLocal && !savedPlaylistId && (
                <button
                  type="button"
                  data-testid="mix-detail-save-playlist-btn"
                  onClick={() => void handleSaveAsPlaylist()}
                  className="lp-btn-ghost flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium"
                >
                  <BookmarkPlus className="h-4 w-4" />
                  Lưu thành Playlist
                </button>
              )}

              {savedPlaylistId && (
                <button
                  type="button"
                  onClick={() => uiStore.openPlaylistDetail(savedPlaylistId)}
                  className="lp-btn-ghost flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium text-emerald-400"
                >
                  Mở Playlist đã lưu
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="lp-glass-panel overflow-hidden rounded-[22px]">
        <div className="divide-y divide-[var(--border-subtle)]">
          {resolvedTracks.map((track, idx) => {
            const isPlayingThis = activeTrackId === track.id;
            return (
              <div
                key={track.id}
                onDoubleClick={() => void uiStore.playGeneratedMix(mix, track.id)}
                className={`group flex items-center gap-3.5 px-4 py-2.5 transition hover:bg-[var(--surface-hover)] ${
                  isPlayingThis ? 'bg-[var(--surface-active)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => void uiStore.playGeneratedMix(mix, track.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-medium text-[var(--text-muted)] transition group-hover:bg-[var(--surface-glass-strong)] group-hover:text-[var(--text-primary)]"
                  aria-label={`Phát ${track.title}`}
                >
                  <span className="group-hover:hidden">{idx + 1}</span>
                  <Play className="hidden h-3.5 w-3.5 fill-current group-hover:block" />
                </button>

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
                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                />

                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[13.5px] font-medium ${
                      isPlayingThis ? 'text-[var(--user-accent)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="truncate text-[12px] text-[var(--text-secondary)]">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''}
                  </p>
                </div>

                <span className="hidden rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)] sm:inline-block">
                  {track.formatBadge}
                </span>

                <span className="w-12 text-right font-mono text-[12px] text-[var(--text-muted)]">
                  {track.durationSec > 0 ? formatDurationSeconds(track.durationSec) : '--:--'}
                </span>

                {isLocal && (
                  <LibraryTrackMenu
                    trackId={track.id}
                    unavailable={!track.available}
                    play={() => void uiStore.playGeneratedMix(mix, track.id)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
