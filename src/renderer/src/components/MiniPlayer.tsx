import { memo, useCallback, useEffect, useState, type CSSProperties } from 'react';
import {
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { libraryStore, useLibraryState } from '../stores/library-store';
import {
  playerActions,
  useNativeAudioState,
  usePlaybackCoreState,
  usePlaybackTimeSeconds,
} from '../stores/player-store';
import { uiStore, useUiState } from '../stores/ui-store';
import { useUiAnimationPolicy } from '../utils/animation-policy';
import { formatDurationSeconds } from '../utils/formatters';
import { isRemoteTrackId } from '../../../shared/contracts/connect-api';
import { getVolumeSliderVisualState } from '../utils/volume-slider';
import { CrossfadeArtwork } from './CrossfadeArtwork';
import { HybridWaveformSeekBar } from './HybridWaveformSeekBar';
import { PlaybackErrorBanner } from './PlaybackErrorBanner';
import { ShuffleButton } from './PlaybackModeControls';
import { PlaybackOptionsPopover } from './PlaybackOptionsPopover';

const MiniPlayerTimeReadout = memo(function MiniPlayerTimeReadout({
  hasTrack,
  duration,
}: {
  hasTrack: boolean;
  duration: number;
}) {
  const currentTime = usePlaybackTimeSeconds();
  return (
    <span
      data-testid="mini-player-time-readout"
      className="font-mono-tabular shrink-0 text-[11px] text-[var(--text-muted)]"
    >
      {formatDurationSeconds(hasTrack ? currentTime : 0)} / {formatDurationSeconds(duration)}
    </span>
  );
});

export function MiniPlayer() {
  const ui = useUiState();
  const policy = useUiAnimationPolicy(ui.preferences);
  const playback = usePlaybackCoreState();
  const nativeAudio = useNativeAudioState();
  const library = useLibraryState();
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [isVolumeDragging, setIsVolumeDragging] = useState(false);
  const [isVolumeFocused, setIsVolumeFocused] = useState(false);

  const handleWaveformSeek = useCallback((timeSec: number) => {
    uiStore.seek(timeSec);
  }, []);

  useEffect(() => {
    if (!isVolumeDragging) {
      return;
    }
    const handlePointerEnd = () => setIsVolumeDragging(false);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [isVolumeDragging]);

  // Never show duplicate players while Now Playing fullscreen is active
  if (ui.route === 'now-playing') {
    return null;
  }

  const userAccent = uiStore.getUserAccentPalette();
  const isLight = ui.preferences.themeMode === 'light';
  void library.tracks;
  const localTrack = playback.currentTrackId
    ? libraryStore.getTrackById(playback.currentTrackId) ?? playback.currentTrack ?? null
    : null;

  const hasTrack = Boolean(localTrack);
  const activeTrackId = localTrack?.id ?? '';
  const title = localTrack ? localTrack.title : 'Chưa phát bài hát';
  const artist = localTrack ? localTrack.artist ?? 'Chưa rõ nghệ sĩ' : 'Chọn nhạc từ Thư viện';
  const coverUrl = localTrack
    ? uiStore.getCoverForTrack(localTrack.id, 'thumb')
    : DEFAULT_DOREMI_ARTWORK_URL;
  const formatSummary = localTrack
    ? `${(localTrack.container ?? localTrack.codec ?? 'AUDIO').toUpperCase()}${
        localTrack.bit_depth ? ` · ${localTrack.bit_depth}-bit` : ''
      }`
    : 'Sẵn sàng phát lossless';

  const isPlaying = Boolean(localTrack && playback.status === 'playing');
  const isRemote = Boolean(activeTrackId && isRemoteTrackId(activeTrackId));
  const audioLabSettings = uiStore.getAudioLabSettings();
  const spectrumEnabled = audioLabSettings.spectrumEnabled !== false;
  const pureAudioRequested = Boolean(nativeAudio.pureAudioRequested);
  const playbackError =
    localTrack && playback.status === 'error' ? playback.errorMessage : null;
  const duration = localTrack
    ? playback.durationSeconds || (localTrack.duration_ms ? localTrack.duration_ms / 1000 : 0)
    : 0;
  const rawVolume = playback.volume;
  const rawMuted = playback.muted;
  const volumeVisual = getVolumeSliderVisualState(rawVolume, rawMuted);
  const showVolumeTooltip = isVolumeHovered || isVolumeDragging || isVolumeFocused;
  const isFavorite = Boolean(activeTrackId && uiStore.isFavoriteTrack(activeTrackId));

  return (
    <div
      className="not-mini-player-enter pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center justify-end gap-2 pt-8 pb-4 pl-4 pr-4 sm:pb-5 sm:pl-[76px] sm:pr-6"
      style={{
        background: isLight
          ? 'linear-gradient(0deg, rgba(236,238,245,0.92) 0%, rgba(236,238,245,0.32) 60%, rgba(236,238,245,0) 100%)'
          : 'linear-gradient(0deg, rgba(9,10,13,0.90) 0%, rgba(9,10,13,0.35) 60%, rgba(9,10,13,0) 100%)',
      }}
    >
      {playbackError && (
        <PlaybackErrorBanner
          errorMessage={playbackError}
          playbackError={playback.playbackError}
          onRetry={() => void playerActions.resume()}
          compact
          className="pointer-events-auto w-full max-w-[clamp(720px,62vw,1220px)]"
        />
      )}

      <div
        role="region"
        aria-label="Trình phát thu gọn"
        data-testid="windows-minibar-root"
        className="lp-floating-player pointer-events-auto relative flex h-[78px] w-full max-w-[clamp(560px,72vw,1200px)] items-center justify-between gap-3 rounded-full px-4 sm:gap-4 sm:px-5"
      >
        {/* Left: Layout Sample 2 — strictly 5 transport controls: Shuffle | Previous | Play/Pause | Next | Playback Options */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1" data-testid="mini-player-transport-bar">
          <ShuffleButton
            enabled={ui.shuffle}
            accentColor={userAccent.activeHex}
            onToggle={() => uiStore.toggleShuffle()}
            size="sm"
            testId="mini-player-shuffle-btn"
          />

          <button
            type="button"
            disabled={!hasTrack && !playback.canPrevious}
            onClick={() => uiStore.previousTrack()}
            title="Bài trước"
            aria-label="Bài trước"
            data-testid="mini-player-prev-btn"
            className="not-icon-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 sm:h-9 sm:w-9"
          >
            <SkipBack className="h-[17px] w-[17px]" />
          </button>

          <button
            type="button"
            onClick={() => uiStore.togglePlayPause()}
            title={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
            data-testid="mini-player-play-pause-btn"
            style={
              isLight
                ? {
                    backgroundColor: userAccent.activeHex,
                    color: userAccent.onAccentText,
                    boxShadow: `0 8px 22px rgba(${userAccent.glowRgb}, 0.34)`,
                  }
                : undefined
            }
            className={`not-btn-press flex h-10 w-10 items-center justify-center rounded-full hover:scale-[1.04] sm:h-11 sm:w-11 ${
              isLight
                ? ''
                : 'bg-[#F5F6F8] text-[#090A0D] shadow-[0_6px_22px_rgba(255,255,255,0.22)]'
            }`}
          >
            {isPlaying ? (
              <Pause className="h-[18px] w-[18px] fill-current" />
            ) : (
              <Play className="ml-0.5 h-[18px] w-[18px] fill-current" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasTrack && !playback.canNext}
            onClick={() => uiStore.nextTrack()}
            title="Bài tiếp theo"
            aria-label="Bài tiếp theo"
            data-testid="mini-player-next-btn"
            className="not-icon-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 sm:h-9 sm:w-9"
          >
            <SkipForward className="h-[17px] w-[17px]" />
          </button>

          <PlaybackOptionsPopover
            repeatMode={ui.repeat}
            autoNextEnabled={ui.autoNext}
            remainingReplays={playback.remainingReplays}
            hasActiveTrack={hasTrack}
            accentColor={userAccent.activeHex}
            onSelectRepeat={(mode) => uiStore.setRepeatMode(mode)}
            onToggleAutoNext={() => uiStore.toggleAutoNext()}
            size="sm"
            placement="top"
            testId="mini-player-options-btn"
          />
        </div>

        {/* Center: Artwork + Title/Artist + Thin Interactive Progress */}
        <div className="flex min-w-0 flex-1 items-center gap-3.5 px-2">
          <button
            type="button"
            onClick={() => (hasTrack ? uiStore.openNowPlaying() : uiStore.openLibraryTab('songs'))}
            title={hasTrack ? 'Mở màn hình Đang phát' : 'Mở Thư viện nhạc'}
            className="group relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] shadow-md"
          >
            {hasTrack ? (
              <CrossfadeArtwork
                src={coverUrl}
                fallbackSrc={DEFAULT_DOREMI_ARTWORK_URL}
                alt={title}
                testId="mini-player-artwork"
                reducedMotion={policy.reducedMotionEffective}
                crossfadeMs={policy.effectiveMotionMode === 'lite' ? 180 : 480}
                className="h-full w-full object-cover transition-transform duration-[var(--not-dur-control)] ease-[var(--not-ease-standard)] group-hover:scale-105"
              />
            ) : (
              <Disc3 className="h-5 w-5 text-[var(--text-muted)]" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <button
                  key={`title-${activeTrackId}`}
                  type="button"
                  onClick={() => (hasTrack ? uiStore.openNowPlaying() : uiStore.openLibraryTab('songs'))}
                  data-testid="mini-player-title"
                  title={title}
                  className="not-track-info-enter max-w-[58%] shrink-0 truncate py-[1px] text-left text-[13.5px] font-semibold leading-[1.35] text-[var(--text-primary)] hover:underline"
                >
                  {title}
                </button>
                <span aria-hidden="true" className="shrink-0 text-[11px] text-[var(--text-muted)]">·</span>
                <button
                  type="button"
                  disabled={!hasTrack}
                  onClick={() => {
                    if (hasTrack) uiStore.openArtistDetail(artist);
                  }}
                  data-testid="mini-player-artist"
                  title={artist}
                  className="min-w-0 truncate py-[1px] text-[12px] leading-[1.35] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:hover:text-[var(--text-secondary)]"
                >
                  {artist}
                </button>
              </div>
              <div className="flex shrink-0 items-baseline gap-2">
                <span
                  title={formatSummary}
                  className="font-mono-tabular hidden shrink-0 text-[10px] font-medium tracking-[0.04em] text-[var(--text-muted)] xl:inline"
                >
                  {formatSummary}
                </span>
                <MiniPlayerTimeReadout hasTrack={hasTrack} duration={duration} />
              </div>
            </div>

            {/* Hybrid Waveform Seek Bar across full center width */}
            <HybridWaveformSeekBar
              trackId={activeTrackId}
              modifiedAtMs={localTrack?.modified_at_ms}
              fileSizeBytes={localTrack?.file_size_bytes}
              isRemoteTrack={isRemote}
              hasTrack={hasTrack}
              duration={duration}
              accentColor={userAccent.activeHex}
              isPlaying={isPlaying}
              spectrumEnabled={spectrumEnabled}
              pureAudioRequested={pureAudioRequested}
              reducedMotion={policy.reducedMotionEffective}
              isLight={isLight}
              onSeek={handleWaveformSeek}
              className="mt-1"
            />
          </div>
        </div>

        {/* Right: Favorite, Queue, Expand, Volume */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={!hasTrack}
            onClick={() => {
              if (activeTrackId) void uiStore.toggleFavorite(activeTrackId);
            }}
            title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
            aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
            data-testid="mini-player-favorite-btn"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <Heart
              className="h-4 w-4 transition"
              style={
                isFavorite
                  ? { color: userAccent.activeHex, fill: userAccent.activeHex }
                  : undefined
              }
            />
          </button>

          <button
            type="button"
            onClick={() => uiStore.toggleQueue()}
            title="Hàng đợi"
            aria-label="Mở hàng đợi"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
              ui.isQueueOpen
                ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListMusic className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="enter-desktop-mini-btn"
            onClick={() => {
              void window.losslessApi?.miniPlayerEnter?.({ minimizeMain: true });
            }}
            title="Mở NỐT Mini (Cửa sổ nổi trên Desktop)"
            aria-label="Mở trình phát nổi NỐT Mini"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <PictureInPicture2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => uiStore.openNowPlaying()}
            title="Mở rộng toàn màn hình Đang phát"
            aria-label="Mở rộng Đang phát"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Maximize2 className="h-4 w-4" />
          </button>

          <div className="ml-1 hidden items-center gap-2 border-l border-[var(--border-subtle)] pl-3 lg:flex">
            <button
              type="button"
              onClick={() => uiStore.toggleMute()}
              title={volumeVisual.isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
              aria-label={volumeVisual.isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
              aria-pressed={volumeVisual.isMuted}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              {volumeVisual.isMuted ? (
                <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <div
              className="relative flex h-6 w-[76px] items-center"
              onMouseEnter={() => setIsVolumeHovered(true)}
              onMouseLeave={() => setIsVolumeHovered(false)}
            >
              {showVolumeTooltip && (
                <div
                  role="tooltip"
                  data-testid="mini-volume-tooltip"
                  className="font-mono-tabular pointer-events-none absolute bottom-full mb-2 -translate-x-1/2 rounded-md border border-[var(--border-glass)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-[var(--text-primary)] shadow-lg"
                  style={{ left: volumeVisual.thumbCenterLeftCss }}
                >
                  {volumeVisual.tooltipLabel}
                </div>
              )}

              <div
                data-testid="mini-volume-track"
                className="pointer-events-none h-[5px] w-full overflow-hidden rounded-full bg-[var(--volume-track-empty)] ring-1 ring-black/10"
              >
                <div
                  data-testid="mini-volume-fill"
                  className="h-full rounded-full"
                  style={{
                    width: volumeVisual.fillWidthCss,
                    background: `linear-gradient(90deg, ${userAccent.activeHex}, ${userAccent.hex})`,
                    boxShadow:
                      volumeVisual.percent > 0
                        ? `0 0 8px rgba(${userAccent.glowRgb}, 0.45)`
                        : 'none',
                  }}
                />
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volumeVisual.effectiveVolume}
                onChange={(e) => uiStore.setVolume(Number(e.target.value))}
                onPointerDown={() => setIsVolumeDragging(true)}
                onFocus={() => setIsVolumeFocused(true)}
                onBlur={() => setIsVolumeFocused(false)}
                title={`Âm lượng: ${volumeVisual.tooltipLabel}`}
                aria-label="Âm lượng"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={volumeVisual.percent}
                aria-valuetext={volumeVisual.tooltipLabel}
                style={{ '--volume-accent-rgb': userAccent.glowRgb } as CSSProperties}
                className="lp-volume-range absolute inset-0 h-full w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
