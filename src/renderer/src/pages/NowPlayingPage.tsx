import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type CSSProperties,
} from 'react';
import { CustomSelect } from '../components/CustomSelect';
import {
  Activity,
  ArrowLeft,
  Bookmark,
  ChevronDown,
  Disc3,
  Heart,
  ImagePlus,
  ListMusic,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Orbit,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { isRemoteTrackId, parseRemoteTrackId } from '../../../shared/contracts/connect-api';
import { parseGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import type { LyricsEncodingOption } from '../../../shared/types/stage5';
import type {
  ResolvedTrackLyrics,
  TrackMetadataOverrideInput,
} from '../../../shared/types/track';
import { classifyTrackAudioCodec } from '../../../shared/utils/audio-codec';
import {
  decodeLyricsBuffer,
  getSupportedLyricsEncodings,
  LyricsEncodingError,
} from '../../../shared/utils/lyrics-encoding';
import {
  groupTimedLyricLines,
} from '../../../shared/utils/lyrics-parser';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import { CrossfadeArtwork } from '../components/CrossfadeArtwork';
import { FocusMinimalLyrics } from '../components/FocusMinimalLyrics';
import { NowPlayingLyricsPanel } from '../components/NowPlayingLyricsPanel';
import { OrbitalMinimalLyrics } from '../components/OrbitalMinimalLyrics';
import { NveSharedControls } from '../components/NveSharedControls';
import { NveSpectrumCanvas } from '../components/NveSpectrumCanvas';
import { AnchoredPopover, OverlayPortal } from '../components/OverlayLayer';
import { PlaybackErrorBanner } from '../components/PlaybackErrorBanner';
import { ShuffleButton } from '../components/PlaybackModeControls';
import { PlaybackOptionsPopover } from '../components/PlaybackOptionsPopover';
import { PlaybackQueuePanel } from '../components/PlaybackQueuePanel';
import { PlaybackTransitionControl } from '../components/PlaybackTransitionControl';
import { QuickEqPopover } from '../components/QuickEqPopover';
import {
  TrackMetadataModal,
  buildMetadataEditTargetFromTrack,
  type TrackMetadataEditTarget,
} from '../components/TrackMetadataModal';
import { VinylTurntable } from '../components/VinylTurntable';
import { libraryStore, useLibraryState } from '../stores/library-store';
import {
  playerActions,
  useActiveLyricGroupIndex,
  usePlaybackCoreState,
  usePlaybackTimeSeconds,
} from '../stores/player-store';
import { uiStore, useUiState } from '../stores/ui-store';
import {
  buildFallbackAdaptiveTheme,
  getCachedAdaptiveArtworkTheme,
  resolveAdaptiveArtworkTheme,
  type AdaptiveArtworkTheme,
} from '../utils/adaptive-artwork';
import { resolveAdaptiveWaveformColor } from '../utils/audio-telemetry';
import {
  useForegroundResumeState,
  useUiAnimationPolicy,
} from '../utils/animation-policy';
import { FALLBACK_DOREMI_PALETTE } from '../utils/dynamic-color';
import {
  computeFocusRadialLayout,
  computeOrbitalLyricsRegionLayout,
  computeUnifiedVinylPlacement,
} from '../utils/focus-radial-layout';
import {
  normalizeNvePreferences,
  updateModeNvePreferences,
} from '../utils/presentation-lifecycle';
import {
  formatDurationSeconds,
  formatFileSize,
  formatTrackAudioSpecs,
} from '../utils/formatters';
import {
  computeCenteredLyricScrollTop,
  LYRICS_MANUAL_SCROLL_RESUME_MS,
} from '../utils/lyrics-autoscroll';
import { resolveNowPlayingTitleTypography } from '../utils/title-typography';
import { VinylSwapController, type VinylSwapSnapshot } from '../utils/vinyl-swap-controller';
import { getVolumeSliderVisualState } from '../utils/volume-slider';
import { MomentsSheet } from '../components/MomentsSheet';
import { useTrackMoments } from '../utils/use-track-moments';

const MAX_WEB_COVER_BYTES = 15 * 1024 * 1024;
const ALLOWED_WEB_COVER_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function formatArtworkSourceLabel(source: 'custom' | 'embedded' | 'folder' | 'default'): string {
  switch (source) {
    case 'custom':
      return 'Ảnh bìa tùy chỉnh';
    case 'embedded':
      return 'Ảnh nhúng trong file';
    case 'folder':
      return 'Ảnh thư mục';
    default:
      return 'Ảnh mặc định NỐT';
  }
}

function formatLyricsSourceLabel(lyrics: ResolvedTrackLyrics): string {
  if (lyrics.format === 'none') {
    return 'Chưa có lời';
  }
  const kind = lyrics.format === 'lrc' ? 'LRC đồng bộ' : 'Văn bản tĩnh';
  switch (lyrics.source) {
    case 'custom':
      return `${kind} · Tùy chỉnh`;
    case 'sidecar':
      return `${kind} · File cạnh bài`;
    case 'embedded':
      return `${kind} · Nhúng trong file`;
    default:
      return kind;
  }
}

type LiveVinylTurntableProps = Omit<
  ComponentProps<typeof VinylTurntable>,
  'progressPct' | 'currentTimeSec'
> & {
  hasTrack: boolean;
  durationSec: number;
};

const LiveVinylTurntable = memo(function LiveVinylTurntable({
  hasTrack,
  durationSec,
  ...rest
}: LiveVinylTurntableProps) {
  const rawTime = usePlaybackTimeSeconds();
  const currentTimeSec = hasTrack ? rawTime : 0;
  const progressPct = durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0;
  return (
    <VinylTurntable
      {...rest}
      progressPct={progressPct}
      currentTimeSec={currentTimeSec}
      durationSec={durationSec}
    />
  );
});

const LiveNowPlayingProgressBar = memo(function LiveNowPlayingProgressBar({
  variant,
  hasTrack,
  durationSec,
  accentColor,
  isLight,
  isFocusMode,
  shouldSnapResume,
  currentTimeTextColor,
  mutedTextColor,
  marginTopPx,
}: {
  variant: 'focus' | 'standard';
  hasTrack: boolean;
  trackId?: string;
  modifiedAtMs?: number | null;
  fileSizeBytes?: number | null;
  isRemoteTrack?: boolean;
  durationSec: number;
  accentColor: string;
  isLight: boolean;
  isFocusMode: boolean;
  shouldSnapResume: boolean;
  currentTimeTextColor?: string;
  mutedTextColor?: string;
  marginTopPx?: number;
}) {
  const rawTime = usePlaybackTimeSeconds();
  const currentTimeSec = hasTrack ? rawTime : 0;
  const progressPct = durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0;

  if (variant === 'focus') {
    return (
      <div
        className="flex w-full items-center gap-2.5"
        style={marginTopPx !== undefined ? { marginTop: `${marginTopPx}px` } : undefined}
      >
        <span
          data-testid="focus-current-time"
          className="font-mono-tabular w-10 shrink-0 text-[12px]"
          style={{ color: currentTimeTextColor }}
        >
          {formatDurationSeconds(currentTimeSec)}
        </span>
        <div className="relative flex h-4 flex-1 items-center">
          <div
            className="pointer-events-none h-[3px] w-full overflow-hidden rounded-full"
            style={{
              backgroundColor: isLight
                ? 'rgba(18, 20, 27, 0.18)'
                : 'rgba(255, 255, 255, 0.20)',
            }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${progressPct}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, durationSec)}
            step={0.5}
            tabIndex={isFocusMode ? 0 : -1}
            value={Math.min(currentTimeSec, Math.max(1, durationSec))}
            onChange={(e) => uiStore.seek(Number(e.target.value))}
            aria-label="Thanh tua bài hát Focus Vinyl"
            className="lp-slider absolute inset-0 h-4 w-full"
          />
        </div>
        <span
          className="font-mono-tabular w-10 shrink-0 text-right text-[12px]"
          style={{ color: currentTimeTextColor ?? mutedTextColor }}
        >
          {formatDurationSeconds(durationSec)}
        </span>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center gap-2.5">
      <span
        data-testid="now-playing-current-time"
        className="font-mono-tabular w-9 shrink-0 text-right text-[11px] text-[var(--np-text-secondary)]"
      >
        {formatDurationSeconds(currentTimeSec)}
      </span>
      <div className="relative flex h-3.5 flex-1 items-center">
        <div className="pointer-events-none h-[3px] w-full overflow-hidden rounded-full bg-[var(--np-ring-track)]">
          <div
            className={`h-full rounded-full ${
              shouldSnapResume ? '' : 'transition-[width] duration-150'
            }`}
            style={{
              width: `${progressPct}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(1, durationSec)}
          step={0.5}
          value={Math.min(currentTimeSec, Math.max(1, durationSec))}
          onChange={(e) => uiStore.seek(Number(e.target.value))}
          aria-label="Thanh tua bài hát"
          className="lp-slider absolute inset-0 h-3.5 w-full"
        />
      </div>
      <span className="font-mono-tabular w-9 shrink-0 text-[11px] text-[var(--np-text-secondary)]">
        {formatDurationSeconds(durationSec)}
      </span>
    </div>
  );
});

export function NowPlayingPage() {
  const ui = useUiState();
  const playback = usePlaybackCoreState();
  const library = useLibraryState();
  const foregroundResume = useForegroundResumeState();
  const policy = useUiAnimationPolicy(ui.preferences);

  const isStandardMode = ui.nowPlayingMode === 'standard';
  const isFocusMode = ui.nowPlayingMode === 'focus';
  const isOrbitalMode = ui.nowPlayingMode === 'orbital';
  const isImmersiveVinylMode = isFocusMode || isOrbitalMode;
  const isLight = ui.preferences.themeMode === 'light';
  const nvePrefs = useMemo(() => normalizeNvePreferences(ui.preferences.nvePreferences), [ui.preferences.nvePreferences]);
  const stdPrefs = nvePrefs.standard!;
  const focusPrefs = nvePrefs.focus!;
  const orbitalPrefs = nvePrefs.orbital!;
  const spectrumVisible = isFocusMode
    ? focusPrefs.spectrumVisible
    : isOrbitalMode
      ? orbitalPrefs.circularWaveformVisible || orbitalPrefs.horizontalVisualizerVisible
      : stdPrefs.spectrumVisible;
  const controlsVisible = isFocusMode
    ? focusPrefs.controlsVisible
    : isOrbitalMode
      ? orbitalPrefs.controlsVisible
      : stdPrefs.controlsVisible;
  const spectrumIntensity = nvePrefs.spectrumIntensity;
  const activeSpectrumStyle = isFocusMode
    ? focusPrefs.spectrumStyle
    : isOrbitalMode
      ? orbitalPrefs.spectrumStyle
      : stdPrefs.spectrumStyle;
  const activeWaveformVisible = isFocusMode
    ? focusPrefs.waveformVisible
    : isOrbitalMode
      ? orbitalPrefs.waveformVisible
      : stdPrefs.waveformVisible;
  const activeArtworkVisible = isFocusMode ? focusPrefs.artworkVisible : stdPrefs.artworkVisible;
  const activeVinylSpinAllowed =
    policy.vinylSpinAllowed &&
    (isFocusMode ? focusPrefs.vinylRotation : isOrbitalMode ? orbitalPrefs.discRotation : true);
  const audioLabSettings = uiStore.getAudioLabSettings();
  const spectrumEnabled = audioLabSettings.spectrumEnabled !== false;
  const pureAudioRequested = spectrumEnabled && playerActions.getAnalyserBinCount() === 0;
  const isHiddenRef = useRef(foregroundResume.isHidden);
  isHiddenRef.current = foregroundResume.isHidden;
  const shouldSnapResume = foregroundResume.shouldSnapNextPaint;
  const shouldSnapResumeRef = useRef(shouldSnapResume);
  shouldSnapResumeRef.current = shouldSnapResume;

  // Single source of truth: active AudioEngine track (zero demo fallback)
  const localTrack = useMemo(
    () =>
      playback.currentTrackId
        ? libraryStore.getTrackById(playback.currentTrackId) ?? playback.currentTrack ?? null
        : null,
    [library.tracks, playback.currentTrackId, playback.currentTrack],
  );

  const activeTrackId = localTrack?.id ?? '';
  const activeTitle = localTrack ? localTrack.title : 'Chưa phát bài hát';
  const activeArtist = localTrack ? localTrack.artist ?? 'Chưa rõ nghệ sĩ' : '—';
  const activeAlbumTitle = localTrack ? localTrack.album ?? 'Không có album' : '—';
  const activeYear: number | null = localTrack ? localTrack.year ?? null : null;
  const activeDurationSec = localTrack
    ? playback.durationSeconds || (localTrack.duration_ms ? localTrack.duration_ms / 1000 : 0)
    : 0;

  const isActuallyPlaying = Boolean(
    localTrack && (playback.activity ? playback.activity === 'playing' : playback.status === 'playing'),
  );
  const hasPlayIntent = Boolean(
    localTrack &&
      (typeof playback.intendsToPlay === 'boolean'
        ? playback.intendsToPlay
        : playback.status === 'playing' || playback.status === 'loading'),
  );
  const isTonearmEngaged = Boolean(
    localTrack &&
      (isActuallyPlaying ||
        (hasPlayIntent &&
          (playback.activity === 'starting' ||
            playback.activity === 'buffering' ||
            playback.activity === 'seeking' ||
            playback.activity === 'recovering'))),
  );
  const playbackError =
    localTrack && playback.status === 'error' ? playback.errorMessage : null;

  const activeTechSummary = localTrack ? formatTrackAudioSpecs(localTrack) : '';

  const activeCoverUrl = localTrack
    ? uiStore.getCoverForTrack(localTrack.id, 'full')
    : DEFAULT_DOREMI_ARTWORK_URL;
  const activeThumbUrl = localTrack
    ? uiStore.getCoverForTrack(localTrack.id, 'thumb')
    : DEFAULT_DOREMI_ARTWORK_URL;

  const hasCustomArtwork = Boolean(localTrack?.has_custom_artwork);
  const artworkSource: 'custom' | 'embedded' | 'folder' | 'default' =
    localTrack?.artwork_source ?? 'default';

  const rawVolume = playback.volume;
  const rawMuted = playback.muted;
  const volumeVisual = getVolumeSliderVisualState(rawVolume, rawMuted);
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [isVolumeDragging, setIsVolumeDragging] = useState(false);
  const [isVolumeFocused, setIsVolumeFocused] = useState(false);

  useEffect(() => {
    if (!isVolumeDragging) return;
    const end = () => setIsVolumeDragging(false);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [isVolumeDragging]);

  // Escape exits Focus/Orbital Mode cleanly ONLY when no dialog/menu/popover/overlay sidebar is active
  useEffect(() => {
    if (!isImmersiveVinylMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented) {
          return;
        }
        const target = event.target as HTMLElement | null;
        if (
          target?.closest('[role="menu"], [role="dialog"], [data-anchored-popover="true"]') ||
          document.querySelector('[role="dialog"], [role="menu"], [data-anchored-popover="true"]')
        ) {
          return;
        }
        if (ui.nowPlayingSidebarRevealed) {
          uiStore.setNowPlayingSidebarRevealed(false);
          return;
        }
        if (!controlsVisible) {
          event.preventDefault();
          uiStore.updatePreferences({
            nvePreferences: updateModeNvePreferences(nvePrefs, ui.nowPlayingMode, {
              controlsVisible: true,
            }),
          });
          return;
        }
        event.preventDefault();
        uiStore.setNowPlayingMode('standard');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isImmersiveVinylMode, ui.nowPlayingSidebarRevealed, controlsVisible, nvePrefs, ui.nowPlayingMode]);

  const userAccentPalette = uiStore.getCurrentPalette();
  const userAccentDynamicFallback = useMemo(
    () => ({
      dominant: userAccentPalette.dominant,
      secondary: userAccentPalette.secondary,
      glowRgb: userAccentPalette.glowRgb,
      secondaryGlowRgb: userAccentPalette.secondaryGlowRgb,
      badgeBg: userAccentPalette.badgeBg,
      borderGlow: userAccentPalette.borderGlow,
      isFallback: false,
    }),
    [userAccentPalette],
  );

  // =========================================================================
  // Shared Adaptive Artwork Extraction + Bounded Cache + Stale-Safe Crossfade
  // =========================================================================
  const [adaptiveTheme, setAdaptiveTheme] = useState<AdaptiveArtworkTheme>(() => {
    return (
      getCachedAdaptiveArtworkTheme({
        artworkUrl: activeCoverUrl,
        themeMode: ui.preferences.themeMode,
        dynamicAlbumColors: policy.dynamicAlbumColors,
        qualityPreset: policy.qualityPreset,
      }) ??
      buildFallbackAdaptiveTheme({
        artworkKey: activeCoverUrl,
        themeMode: ui.preferences.themeMode,
        palette: policy.dynamicAlbumColors ? FALLBACK_DOREMI_PALETTE : userAccentDynamicFallback,
      })
    );
  });

  const [previousTheme, setPreviousTheme] = useState<AdaptiveArtworkTheme | null>(null);
  const [isCrossfadingBg, setIsCrossfadingBg] = useState(false);
  const artworkRequestTokenRef = useRef(0);
  const crossfadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentThemeRef = useRef(adaptiveTheme);
  currentThemeRef.current = adaptiveTheme;

  // Cancel any in-flight artwork crossfade immediately when window hides or snaps back to foreground
  useEffect(() => {
    if (!foregroundResume.isHidden && !shouldSnapResume) {
      return;
    }
    if (crossfadeTimerRef.current) {
      clearTimeout(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    setPreviousTheme(null);
    setIsCrossfadingBg(false);
  }, [foregroundResume.isHidden, shouldSnapResume]);

  useEffect(() => {
    const token = ++artworkRequestTokenRef.current;

    const applyNextTheme = (nextTheme: AdaptiveArtworkTheme) => {
      if (token !== artworkRequestTokenRef.current) {
        return;
      }
      const prev = currentThemeRef.current;
      if (
        prev.artworkKey === nextTheme.artworkKey &&
        prev.lightToneHex === nextTheme.lightToneHex &&
        prev.focusBaseColor === nextTheme.focusBaseColor
      ) {
        setAdaptiveTheme(nextTheme);
        return;
      }
      if (crossfadeTimerRef.current) {
        clearTimeout(crossfadeTimerRef.current);
        crossfadeTimerRef.current = null;
      }
      const allowBgCrossfade =
        policy.backgroundCrossfadeMs > 0 &&
        prev.artworkKey !== nextTheme.artworkKey &&
        !isHiddenRef.current &&
        !shouldSnapResumeRef.current;

      if (allowBgCrossfade) {
        setPreviousTheme(prev);
        setIsCrossfadingBg(true);
        setAdaptiveTheme(nextTheme);
        // Kick off smooth fade-out on next paint frame, then free previous DOM backdrop layer
        requestAnimationFrame(() => {
          if (token === artworkRequestTokenRef.current && !isHiddenRef.current) {
            setIsCrossfadingBg(false);
          }
        });
        crossfadeTimerRef.current = setTimeout(() => {
          setPreviousTheme(null);
          crossfadeTimerRef.current = null;
        }, policy.backgroundCrossfadeMs + 40);
      } else {
        // Hidden/resuming: never suspend a stale rAF holding previousTheme over new track art!
        setPreviousTheme(null);
        setIsCrossfadingBg(false);
        setAdaptiveTheme(nextTheme);
      }
    };

    const cached = getCachedAdaptiveArtworkTheme({
      artworkUrl: activeCoverUrl,
      themeMode: ui.preferences.themeMode,
      dynamicAlbumColors: policy.dynamicAlbumColors,
      qualityPreset: policy.qualityPreset,
    });
    if (cached) {
      applyNextTheme(cached);
      return;
    }

    void resolveAdaptiveArtworkTheme({
      artworkUrl: activeCoverUrl,
      themeMode: ui.preferences.themeMode,
      dynamicAlbumColors: policy.dynamicAlbumColors,
      qualityPreset: policy.qualityPreset,
      userAccentFallback: policy.dynamicAlbumColors
        ? FALLBACK_DOREMI_PALETTE
        : userAccentDynamicFallback,
    }).then((resolved) => {
      applyNextTheme(resolved);
    });
  }, [
    activeCoverUrl,
    ui.preferences.themeMode,
    policy.dynamicAlbumColors,
    policy.qualityPreset,
    policy.backgroundCrossfadeMs,
    userAccentDynamicFallback,
  ]);

  useEffect(() => {
    return () => {
      artworkRequestTokenRef.current += 1;
      if (crossfadeTimerRef.current) {
        clearTimeout(crossfadeTimerRef.current);
        crossfadeTimerRef.current = null;
      }
    };
  }, []);

  const palette = adaptiveTheme.palette;

  // Vinyl Swap Controller (decoupled from playback & NEVER triggered on Standard <-> Focus toggle)
  const swapControllerRef = useRef<VinylSwapController | null>(null);
  if (!swapControllerRef.current) {
    swapControllerRef.current = new VinylSwapController(activeTrackId);
  }
  const [swapSnapshot, setSwapSnapshot] = useState<VinylSwapSnapshot>(() =>
    swapControllerRef.current!.getSnapshot(),
  );

  useEffect(() => {
    const controller = swapControllerRef.current!;
    return controller.subscribe(setSwapSnapshot);
  }, []);

  useEffect(() => {
    const animateSwap =
      ui.appearance.vinylAnimation &&
      !policy.reducedMotionEffective &&
      !isHiddenRef.current &&
      !shouldSnapResumeRef.current;
    swapControllerRef.current?.transitionTo(activeTrackId, animateSwap);
  }, [activeTrackId, ui.appearance.vinylAnimation, policy.reducedMotionEffective]);

  // Immediately flush any pending background swap timers when window hides or resumes to foreground
  useEffect(() => {
    if (foregroundResume.isHidden || shouldSnapResume) {
      swapControllerRef.current?.settleImmediately(activeTrackId);
    }
  }, [foregroundResume.isHidden, shouldSnapResume, activeTrackId]);

  useEffect(() => {
    return () => {
      swapControllerRef.current?.dispose();
    };
  }, []);

  const displayedCoverUrl = swapSnapshot.displayedTrackId
    ? uiStore.getCoverForTrack(swapSnapshot.displayedTrackId, 'full')
    : DEFAULT_DOREMI_ARTWORK_URL;
  const displayedLocalTrack = useMemo(
    () => library.tracks.find((t) => t.id === swapSnapshot.displayedTrackId) ?? null,
    [library.tracks, swapSnapshot.displayedTrackId],
  );
  const displayedAlbumTitle = displayedLocalTrack?.album ?? activeAlbumTitle;

  // =========================================================================
  // Resolved Lyrics (Synchronized LRC + Plain TXT — stale-safe)
  // =========================================================================
  const [loadedLyrics, setLoadedLyrics] = useState<ResolvedTrackLyrics>(() =>
    uiStore.getWebResolvedLyrics(activeTrackId),
  );
  const activeLyricsTrackRef = useRef(activeTrackId);
  activeLyricsTrackRef.current = activeTrackId;
  const setResolvedLyrics = useCallback((next: ResolvedTrackLyrics) => {
    if (next.trackId === activeLyricsTrackRef.current) setLoadedLyrics(next);
  }, []);
  const emptyLyrics = useMemo<ResolvedTrackLyrics>(() => ({
    trackId: activeTrackId,
    source: 'none',
    format: 'none',
    rawContent: '',
    timedLines: [],
    plainLines: [],
    hasCustomLyrics: false,
    sidecarPath: null,
  }), [activeTrackId]);
  const resolvedLyrics = loadedLyrics.trackId === activeTrackId ? loadedLyrics : emptyLyrics;
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const remoteParsed = localTrack ? parseRemoteTrackId(localTrack.id) : null;
    if (remoteParsed && window.losslessApi?.connectGetRemoteLyrics) {
      setIsLoadingLyrics(true);
      void window.losslessApi
        .connectGetRemoteLyrics(remoteParsed.hostId, remoteParsed.trackId)
        .then((res) => {
          if (!cancelled && res.trackId === remoteParsed.trackId) {
            setResolvedLyrics({ ...res, trackId: activeTrackId });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedLyrics(emptyLyrics);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingLyrics(false);
          }
        });
    } else if (localTrack && parseGdriveTrackId(localTrack.id) && window.losslessApi?.getCloudTrackLyrics) {
      setIsLoadingLyrics(true);
      void window.losslessApi
        .getCloudTrackLyrics(localTrack.id)
        .then((res) => {
          if (!cancelled) {
            setResolvedLyrics(res);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedLyrics(emptyLyrics);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingLyrics(false);
          }
        });
    } else if (localTrack && !isRemoteTrackId(localTrack.id) && window.losslessApi) {
      setIsLoadingLyrics(true);
      void window.losslessApi
        .getTrackLyrics(localTrack.id)
        .then((res) => {
          if (!cancelled) {
            setResolvedLyrics(res);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedLyrics(emptyLyrics);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingLyrics(false);
          }
        });
    } else {
      setResolvedLyrics(uiStore.getWebResolvedLyrics(activeTrackId));
      setIsLoadingLyrics(false);
    }
    return () => {
      cancelled = true;
    };
  }, [activeTrackId, localTrack?.id, ui.customLyricsByTrackId, emptyLyrics, setResolvedLyrics]);

  const isLrcLyrics =
    resolvedLyrics.format === 'lrc' && resolvedLyrics.timedLines.length > 0;
  const isTxtLyrics =
    resolvedLyrics.format === 'txt' && resolvedLyrics.plainLines.length > 0;

  const lyricGroups = useMemo(
    () => (isLrcLyrics ? groupTimedLyricLines(resolvedLyrics.timedLines) : []),
    [isLrcLyrics, resolvedLyrics.timedLines],
  );

  const activeLyricIndex = useActiveLyricGroupIndex(
    lyricGroups,
    isLrcLyrics ? activeTrackId : '',
  );

  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const [isManualScrolling, setIsManualScrolling] = useState(false);
  const manualScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTouchDraggingLyricsRef = useRef(false);
  const programmaticScrollUntilRef = useRef(0);

  const rightTabSafe = ui.nowPlayingRightTab;

  useEffect(() => {
    if (
      !isStandardMode ||
      rightTabSafe !== 'lyrics' ||
      !isLrcLyrics ||
      isManualScrolling ||
      isTouchDraggingLyricsRef.current
    ) {
      return;
    }
    const raf = requestAnimationFrame(() => {
      const container = lyricsContainerRef.current;
      const activeEl = activeLineRef.current;
      if (!container || !activeEl) return;
      const containerRect = container.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      const targetTop = computeCenteredLyricScrollTop({
        containerScrollTop: container.scrollTop,
        containerTop: containerRect.top,
        containerHeight: containerRect.height,
        activeTop: activeRect.top,
        activeHeight: activeRect.height,
        scrollHeight: container.scrollHeight,
      });
      programmaticScrollUntilRef.current = performance.now() + 450;
      container.scrollTo({
        top: targetTop,
        behavior: policy.reducedMotionEffective ? 'auto' : 'smooth',
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [
    activeLyricIndex,
    lyricGroups.length,
    isStandardMode,
    rightTabSafe,
    isLrcLyrics,
    isManualScrolling,
    policy.reducedMotionEffective,
  ]);

  useEffect(() => {
    if (isStandardMode && rightTabSafe === 'lyrics') {
      setIsManualScrolling(false);
    }
  }, [isStandardMode, rightTabSafe]);

  useEffect(() => {
    setIsManualScrolling(false);
    isTouchDraggingLyricsRef.current = false;
    if (manualScrollTimerRef.current) {
      clearTimeout(manualScrollTimerRef.current);
      manualScrollTimerRef.current = null;
    }
    setIsMoreOpen(false);
  }, [activeTrackId]);

  useEffect(() => {
    return () => {
      if (manualScrollTimerRef.current) {
        clearTimeout(manualScrollTimerRef.current);
      }
    };
  }, []);

  // Modals & Menus
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const [isQueuePopoverOpen, setIsQueuePopoverOpen] = useState(false);
  const queueBtnRef = useRef<HTMLButtonElement | null>(null);
  const toggleQueueFromButton = (event: React.MouseEvent<HTMLButtonElement>) => {
    queueBtnRef.current = event.currentTarget;
    setIsQueuePopoverOpen((prev) => !prev);
  };
  const isOrbitalLyricsOpen = orbitalPrefs.lyricsVisible;
  const toggleOrbitalLyrics = () => {
    uiStore.updatePreferences({
      nvePreferences: updateModeNvePreferences(nvePrefs, 'orbital', {
        lyricsVisible: !isOrbitalLyricsOpen,
      }),
    });
  };
  const [focusIdleHidden, setFocusIdleHidden] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement?.requestFullscreen?.().catch(() => {});
    }
  }, []);
  const [isLyricsModalOpen, setIsLyricsModalOpen] = useState(false);
  const [lyricsDraft, setLyricsDraft] = useState('');
  const [lyricsDraftFormat, setLyricsDraftFormat] = useState<'lrc' | 'txt'>('lrc');
  const [lyricsImportEncoding, setLyricsImportEncoding] = useState<LyricsEncodingOption>('auto');
  const [isMetadataModalOpen, setIsMetadataModalOpen] = useState(false);
  const [isMomentsSheetOpen, setIsMomentsSheetOpen] = useState(false);
  const trackMoments = useTrackMoments(
    activeTrackId || null,
    activeTrackId ? `track:${activeTrackId}` : '',
    Math.round((activeDurationSec || 0) * 1000),
  );
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const lyricsFileInputRef = useRef<HTMLInputElement | null>(null);

  // =========================================================================
  // Unified Viewport, Title Wrap Observer & ResizeObserver Geometry
  // =========================================================================
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1366,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const focusTitleRef = useRef<HTMLHeadingElement | null>(null);
  const [measuredTitleHeightPx, setMeasuredTitleHeightPx] = useState<number | undefined>(
    undefined,
  );

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const heroTitleTypography = useMemo(
    () => resolveNowPlayingTitleTypography(activeTitle, 'standard'),
    [activeTitle],
  );
  const focusTitleTypography = useMemo(
    () => resolveNowPlayingTitleTypography(activeTitle, 'focus'),
    [activeTitle],
  );

  useEffect(() => {
    setMeasuredTitleHeightPx(undefined);
  }, [activeTitle, viewport.width, isFocusMode, ui.preferences.editorialTypography.selectedFontId]);

  useEffect(() => {
    if (!isFocusMode || typeof ResizeObserver === 'undefined') {
      return;
    }
    const el = focusTitleRef.current;
    if (!el) return;
    const syncHeight = () => {
      const rectHeight = Math.round(el.getBoundingClientRect().height);
      if (rectHeight > 24) {
        setMeasuredTitleHeightPx((prev) =>
          prev !== undefined && Math.abs(prev - rectHeight) < 2 ? prev : rectHeight,
        );
      }
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFocusMode, activeTitle, focusTitleTypography.fontSize, focusTitleTypography.lineHeight]);

  useEffect(() => {
    if (!isFocusMode || !isActuallyPlaying || isMoreOpen || isQueuePopoverOpen || isLyricsModalOpen || isMetadataModalOpen) {
      setFocusIdleHidden(false);
      return;
    }
    let timer = setTimeout(() => setFocusIdleHidden(true), 3600);
    const resetIdle = () => {
      setFocusIdleHidden(false);
      clearTimeout(timer);
      timer = setTimeout(() => setFocusIdleHidden(true), 3600);
    };
    window.addEventListener('pointermove', resetIdle, { passive: true });
    window.addEventListener('pointerdown', resetIdle, { passive: true });
    window.addEventListener('keydown', resetIdle);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', resetIdle);
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
    };
  }, [isFocusMode, isActuallyPlaying, isMoreOpen, isQueuePopoverOpen, isLyricsModalOpen, isMetadataModalOpen]);

  useEffect(() => {
    if (!policy.dynamicAlbumColors || !activeTrackId) {
      return;
    }
    const syncedHex = isLight ? adaptiveTheme.lightZoneAccentHex : adaptiveTheme.focusAccentHex;
    uiStore.setSynchronizedTrackAccent(activeTrackId, syncedHex);
  }, [
    policy.dynamicAlbumColors,
    activeTrackId,
    isLight,
    adaptiveTheme.lightZoneAccentHex,
    adaptiveTheme.focusAccentHex,
  ]);

  const placement = useMemo(
    () =>
      computeUnifiedVinylPlacement({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        isFocusMode,
        mode: ui.nowPlayingMode,
        isOrbitalLyricsOpen: isOrbitalMode && isOrbitalLyricsOpen,
      }),
    [viewport.width, viewport.height, isFocusMode, ui.nowPlayingMode, isOrbitalMode, isOrbitalLyricsOpen],
  );

  // If viewport grows narrow (< 1120px) and user was on inline 3-zone Queue, ensure Queue tab stays reachable
  useEffect(() => {
    if (placement.hasThreeZoneDesktop && ui.nowPlayingRightTab === 'queue') {
      uiStore.setNowPlayingRightTab('lyrics');
    }
  }, [placement.hasThreeZoneDesktop, ui.nowPlayingRightTab]);

  const hasMultilineLyrics = useMemo(
    () => lyricGroups.some((grp) => grp.lines.length > 1),
    [lyricGroups],
  );

  const orbitalLyricsRegion = useMemo(
    () =>
      computeOrbitalLyricsRegionLayout({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        placement,
        hasMultilineLyrics,
      }),
    [viewport.width, viewport.height, placement, hasMultilineLyrics],
  );

  const focusRadial = useMemo(
    () =>
      computeFocusRadialLayout({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        placement,
        hasLyrics: isLrcLyrics,
        measuredTitleHeightPx,
        hasMultilineLyrics,
        reserveSpectrumClearance: spectrumVisible && spectrumEnabled && !pureAudioRequested,
      }),
    [
      viewport.width,
      viewport.height,
      placement,
      isLrcLyrics,
      measuredTitleHeightPx,
      hasMultilineLyrics,
      spectrumVisible,
      spectrumEnabled,
      pureAudioRequested,
    ],
  );

  const handleFocusBrowseStateChange = useCallback(
    (next: { trackId: string; viewedIndex: number } | null) => {
      uiStore.setFocusLyricsBrowseState(next);
    },
    [],
  );

  // Coordinates of the single persistent VinylTurntable wrapper relative to NowPlayingPage root
  // Sidebar renders as overlay in BOTH Standard & Focus so stage stays 100% invariant (`0px` shift).
  const vinylWrapperX = placement.translateX;
  const vinylWrapperY = placement.translateY;

  // Handlers
  const handleImportCustomCover = async () => {
    setIsMoreOpen(false);
    if (localTrack && window.losslessApi) {
      const result = await libraryStore.importCustomArtwork(localTrack.id);
      if (result.canceled) return;
      if (result.error) {
        uiStore.showToast(result.error);
      } else {
        uiStore.showToast('Đã cập nhật ảnh bìa tùy chỉnh');
      }
      return;
    }
    coverFileInputRef.current?.click();
  };

  const handleWebCoverFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_WEB_COVER_MIMES.has(file.type)) {
      uiStore.showToast('Định dạng ảnh không hợp lệ. Chỉ hỗ trợ JPG, PNG hoặc WEBP.');
      return;
    }
    if (file.size > MAX_WEB_COVER_BYTES) {
      uiStore.showToast('Ảnh bìa vượt quá giới hạn 15MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        uiStore.setWebCustomCover(activeTrackId, reader.result);
      } else {
        uiStore.showToast('Không thể đọc dữ liệu hình ảnh đã chọn.');
      }
    };
    reader.onerror = () => uiStore.showToast('Lỗi khi đọc file ảnh bìa.');
    reader.readAsDataURL(file);
  };

  const handleRemoveCustomCover = async () => {
    setIsMoreOpen(false);
    if (localTrack && window.losslessApi) {
      const result = await libraryStore.removeCustomArtwork(localTrack.id);
      if (result.error) {
        uiStore.showToast(result.error);
      } else {
        uiStore.showToast('Đã xóa ảnh tùy chỉnh và khôi phục ảnh gốc');
      }
      return;
    }
    uiStore.removeWebCustomCover(activeTrackId);
  };

  const handleImportLyricsFile = async (encoding: LyricsEncodingOption = lyricsImportEncoding) => {
    setIsMoreOpen(false);
    if (localTrack && window.losslessApi) {
      const result = await window.losslessApi.importTrackLyricsFile(localTrack.id, encoding);
      if (result.canceled) return;
      if (result.error) {
        uiStore.showToast(result.error);
      } else if (result.lyrics) {
        setResolvedLyrics(result.lyrics);
        uiStore.setNowPlayingRightTab('lyrics');
        uiStore.showToast('Đã nhập file lời bài hát');
      }
      return;
    }
    lyricsFileInputRef.current?.click();
  };

  const handleWebLyricsFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.lrc') && !lower.endsWith('.txt')) {
      uiStore.showToast('Chỉ hỗ trợ file lời bài hát .lrc hoặc .txt.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const decoded = decodeLyricsBuffer(new Uint8Array(buffer), lyricsImportEncoding);
      const text = decoded.text;
      if (!text.trim()) {
        uiStore.showToast('File lời bài hát đang trống.');
        return;
      }
      const fmt: 'lrc' | 'txt' = lower.endsWith('.lrc') ? 'lrc' : 'txt';
      uiStore.setWebCustomLyrics(activeTrackId, fmt, text);
      uiStore.setNowPlayingRightTab('lyrics');
      uiStore.showToast(`Đã nhập lời bài hát (${decoded.detectedEncoding.toUpperCase()})`);
    } catch (error) {
      if (error instanceof LyricsEncodingError) {
        uiStore.showToast(error.message);
      } else {
        uiStore.showToast('Không thể giải mã file lời bài hát. Hãy thử chọn lại bảng mã.');
      }
    }
  };

  const openLyricsEditorModal = () => {
    setIsMoreOpen(false);
    setLyricsDraft(resolvedLyrics.rawContent);
    setLyricsDraftFormat(resolvedLyrics.format === 'txt' ? 'txt' : 'lrc');
    setIsLyricsModalOpen(true);
  };

  const handleSaveLyricsModal = async () => {
    if (localTrack && window.losslessApi) {
      const saved = await window.losslessApi.saveCustomLyrics(
        localTrack.id,
        lyricsDraftFormat,
        lyricsDraft,
      );
      setResolvedLyrics(saved);
      uiStore.setNowPlayingRightTab('lyrics');
      uiStore.showToast('Đã lưu lời bài hát vào thư viện');
    } else {
      uiStore.setWebCustomLyrics(activeTrackId, lyricsDraftFormat, lyricsDraft);
    }
    setIsLyricsModalOpen(false);
  };

  const handleRemoveCustomLyrics = async () => {
    setIsMoreOpen(false);
    if (localTrack && window.losslessApi) {
      const restored = await window.losslessApi.removeCustomLyrics(localTrack.id);
      setResolvedLyrics(restored);
      uiStore.showToast('Đã xóa lời tùy chỉnh và khôi phục nguồn tự động');
    } else {
      uiStore.removeWebCustomLyrics(activeTrackId);
    }
  };

  const metadataEditTarget: TrackMetadataEditTarget | null = useMemo(() => {
    if (!isMetadataModalOpen || !localTrack) return null;
    return buildMetadataEditTargetFromTrack(localTrack);
  }, [isMetadataModalOpen, localTrack]);

  const handleSaveMetadata = async (trackId: string, input: TrackMetadataOverrideInput) => {
    setIsSavingMeta(true);
    try {
      if (window.losslessApi) {
        await libraryStore.updateTrackMetadataOverride(trackId, input);
        uiStore.showToast('Đã lưu thông tin bài hát (file gốc không thay đổi)');
      }
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleRestoreMetadata = async (trackId: string) => {
    setIsSavingMeta(true);
    try {
      if (window.losslessApi) {
        await libraryStore.restoreTrackMetadataOriginal(trackId);
        uiStore.showToast('Đã khôi phục thông tin gốc của bài hát');
      }
    } finally {
      setIsSavingMeta(false);
    }
  };

  const scheduleLyricsAutoResume = useCallback(() => {
    if (manualScrollTimerRef.current) {
      clearTimeout(manualScrollTimerRef.current);
    }
    manualScrollTimerRef.current = setTimeout(() => {
      manualScrollTimerRef.current = null;
      if (!isTouchDraggingLyricsRef.current) {
        setIsManualScrolling(false);
      }
    }, LYRICS_MANUAL_SCROLL_RESUME_MS);
  }, []);

  const snapBackToLyrics = useCallback(() => {
    if (manualScrollTimerRef.current) {
      clearTimeout(manualScrollTimerRef.current);
      manualScrollTimerRef.current = null;
    }
    isTouchDraggingLyricsRef.current = false;
    setIsManualScrolling(false);
  }, []);

  const handleVinylSeek = useCallback((nextSec: number) => {
    uiStore.seek(nextSec);
    snapBackToLyrics();
  }, [snapBackToLyrics]);

  const handleManualLyricsScroll = useCallback(() => {
    if (performance.now() < programmaticScrollUntilRef.current) return;
    setIsManualScrolling(true);
    scheduleLyricsAutoResume();
  }, [scheduleLyricsAutoResume]);

  const handleManualLyricsScrollStart = useCallback(() => {
    isTouchDraggingLyricsRef.current = true;
    if (manualScrollTimerRef.current) {
      clearTimeout(manualScrollTimerRef.current);
      manualScrollTimerRef.current = null;
    }
    setIsManualScrolling(true);
  }, []);

  const handleManualLyricsScrollEnd = useCallback(() => {
    isTouchDraggingLyricsRef.current = false;
    scheduleLyricsAutoResume();
  }, [scheduleLyricsAutoResume]);
  const handleSeekToLyricLine = useCallback((timeSec: number) => {
    uiStore.seek(timeSec);
    setIsManualScrolling(false);
  }, []);
  const handleImportLyricsClick = useCallback(() => {
    void handleImportLyricsFile();
  }, [handleImportLyricsFile]);

  const lyricsSourceLabel = useMemo(
    () => formatLyricsSourceLabel(resolvedLyrics),
    [resolvedLyrics],
  );

  const isFavorite = Boolean(activeTrackId && uiStore.isFavoriteTrack(activeTrackId));
  const showVolumeTooltip = isVolumeHovered || isVolumeDragging || isVolumeFocused;

  // Real technical metadata specs (never fabricated)
  const techSpecItems = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];
    if (!localTrack) return items;
    const classified = classifyTrackAudioCodec(localTrack);
    const formatLabel = classified.isM4aContainer
      ? classified.qualityTier === 'lossless'
        ? `${classified.displayCodec} (Lossless · M4A)`
        : classified.qualityTier === 'lossy'
          ? `${classified.displayCodec} (Lossy · M4A)`
          : `${classified.displayCodec} (M4A)`
      : classified.displayCodec;
    if (formatLabel) items.push({ label: 'Định dạng', value: formatLabel });
    const bitDepth = classified.qualityTier === 'lossy' ? null : localTrack.bit_depth;
    if (bitDepth) items.push({ label: 'Bit depth', value: `${bitDepth}-bit` });
    if (localTrack.sample_rate_hz) {
      items.push({
        label: 'Sample rate',
        value: `${Number((localTrack.sample_rate_hz / 1000).toFixed(1))} kHz`,
      });
    }
    const bitrateKbps = localTrack.bitrate_bps
      ? Math.round(localTrack.bitrate_bps / 1000)
      : null;
    if (bitrateKbps) items.push({ label: 'Bitrate', value: `${bitrateKbps} kbps` });
    if (localTrack.file_size_bytes && localTrack.file_size_bytes > 0) {
      items.push({ label: 'Dung lượng', value: formatFileSize(localTrack.file_size_bytes) });
    }
    return items;
  }, [localTrack]);

  const renderBackgroundSet = (themeObj: AdaptiveArtworkTheme, isOutgoingLayer: boolean) => {
    const modeFadeStyle =
      !shouldSnapResume && policy.modeTransitionMs > 0
        ? `opacity ${policy.modeTransitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
        : 'none';

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: isOutgoingLayer ? (isCrossfadingBg ? 1 : 0) : 1,
          transition:
            isOutgoingLayer && !shouldSnapResume && policy.backgroundCrossfadeMs > 0
              ? `opacity ${policy.backgroundCrossfadeMs}ms ease`
              : 'none',
          zIndex: isOutgoingLayer ? 1 : 0,
        }}
      >
        {/* LAYER A: Breathable Editorial Atmosphere with Subtle Recognizable Album Wash */}
        <div
          data-testid={isOutgoingLayer ? undefined : 'now-playing-editorial-backdrop'}
          className="absolute inset-0 overflow-hidden"
          style={{
            opacity: isStandardMode ? 1 : 0,
            transition: modeFadeStyle,
            backgroundColor: 'var(--bg-base)',
          }}
        >
          {policy.artworkBlurEnabled && activeCoverUrl && !themeObj.isFallback && (
            <img
              src={activeCoverUrl}
              alt=""
              data-testid={isOutgoingLayer ? undefined : 'now-playing-editorial-artwork-wash'}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover blur-[10px] saturate-[1.15] ${
                isLight ? 'opacity-[0.34]' : 'opacity-[0.22]'
              }`}
              style={{ transform: 'scale(1.06)' }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isLight
                ? `radial-gradient(circle at 72% 45%, rgba(${palette.glowRgb}, 0.16) 0%, rgba(${palette.secondaryGlowRgb}, 0.08) 48%, transparent 82%)`
                : `radial-gradient(circle at 72% 45%, rgba(${palette.glowRgb}, 0.28) 0%, rgba(${palette.secondaryGlowRgb}, 0.14) 46%, transparent 82%)`,
            }}
          />
        </div>

        {/* LAYER B: Clearer Frosted-Glass Album Artwork Focus & Orbital Backdrop */}
        <div
          data-testid={isOutgoingLayer ? undefined : 'focus-ambient-backdrop'}
          className="absolute inset-0 overflow-hidden"
          style={{
            opacity: isImmersiveVinylMode ? 1 : 0,
            transition: modeFadeStyle,
            backgroundColor: 'var(--bg-base)',
          }}
        >
          {/* Single controlled CSS blur on unblurred artwork so shapes & atmosphere stay recognizable */}
          {policy.diffuseBackdropEnabled && activeCoverUrl && !themeObj.isFallback ? (
            <img
              src={activeCoverUrl}
              alt=""
              data-testid={isOutgoingLayer ? undefined : 'focus-artwork-ambient-wash'}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover blur-[10px] saturate-[1.16] ${
                isLight ? 'opacity-[0.88]' : 'opacity-[0.84]'
              }`}
              style={{
                objectPosition: '58% 50%',
                transform: 'scale(1.05)',
              }}
            />
          ) : (
            policy.diffuseBackdropEnabled && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ background: themeObj.focusDiffusionGradient }}
              />
            )
          )}

          {/* Theme-Coherent Contrast Protection Scrim (guarantees crisp Dark/Light foreground contrast) */}
          <div
            data-testid={isOutgoingLayer ? undefined : 'focus-contrast-scrim'}
            className="pointer-events-none absolute inset-0"
            style={{
              background: isLight
                ? 'linear-gradient(90deg, rgba(246,247,251,0.16) 0%, rgba(246,247,251,0.32) 52%, rgba(246,247,251,0.44) 100%)'
                : 'linear-gradient(90deg, rgba(14,16,22,0.14) 0%, rgba(14,16,22,0.38) 48%, rgba(14,16,22,0.54) 100%)',
            }}
          />
        </div>
      </div>
    );
  };

  if (!localTrack) {
    return (
      <div
        data-testid="now-playing-empty-screen"
        className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
        style={{ backgroundColor: 'var(--np-bg)', color: 'var(--np-text-primary)' }}
      >
        <div className="lp-glass-panel max-w-md rounded-3xl p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface-glass-light)] text-[var(--text-muted)]">
            <Disc3 className="h-8 w-8" />
          </div>
          <h1 className="font-display mt-5 text-2xl font-semibold">Chưa phát bài hát nào</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Hãy mở Thư viện hoặc Playlist để chọn một bản thu lossless cục bộ trên máy tính.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => uiStore.openLibraryTab('songs')}
              style={{
                backgroundColor: userAccentPalette.dominant,
                color: '#FFFFFF',
              }}
              className="rounded-full px-5 py-2.5 text-[13px] font-semibold shadow-lg transition hover:brightness-110"
            >
              Mở Thư viện nhạc
            </button>
            <button
              type="button"
              onClick={() => uiStore.closeNowPlaying()}
              className="lp-btn-ghost rounded-full px-5 py-2.5 text-[13px] font-medium"
            >
              Quay lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  const transitionTimingCss =
    policy.modeTransitionMs > 0
      ? `${policy.modeTransitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
      : '0ms linear';

  const rightZoneScopedVars = {
    '--np-bg': 'var(--bg-base)',
    '--np-text-primary': 'var(--text-primary)',
    '--np-text-secondary': 'var(--text-secondary)',
    '--np-text-muted': 'var(--text-muted)',
    '--np-btn-primary-bg': 'var(--user-accent)',
    '--np-btn-primary-fg': 'var(--user-accent-on)',
    '--np-divider': 'var(--border-subtle)',
    color: 'var(--text-primary)',
  } as CSSProperties;

  const standardBarScopedVars = {
    '--np-surface-bar': adaptiveTheme.standardBarSurfaceCss,
    '--np-divider': adaptiveTheme.standardBarBorderCss,
    '--np-text-primary': adaptiveTheme.standardBarTextPrimary,
    '--np-text-secondary': adaptiveTheme.standardBarTextSecondary,
    '--np-text-muted': adaptiveTheme.standardBarTextMuted,
    '--text-primary': adaptiveTheme.standardBarTextPrimary,
    '--text-secondary': adaptiveTheme.standardBarTextSecondary,
    '--text-muted': adaptiveTheme.standardBarTextMuted,
    '--np-bg': isLight ? adaptiveTheme.lightToneHex : adaptiveTheme.darkToneHex,
    '--np-ring-track': isLight ? 'rgba(20, 22, 29, 0.16)' : 'rgba(255, 255, 255, 0.18)',
    '--volume-track-empty': isLight ? 'rgba(20, 22, 29, 0.18)' : 'rgba(255, 255, 255, 0.18)',
    '--surface-hover': isLight ? 'rgba(20, 22, 29, 0.08)' : 'rgba(255, 255, 255, 0.11)',
    '--surface-glass-strong': isLight ? 'rgba(255, 255, 255, 0.95)' : 'rgba(20, 22, 30, 0.95)',
    '--bg-elevated': isLight ? '#FFFFFF' : '#161822',
    '--border-glass': isLight ? 'rgba(18, 20, 27, 0.16)' : 'rgba(255, 255, 255, 0.16)',
    '--border-subtle': adaptiveTheme.standardBarBorderCss,
    color: adaptiveTheme.standardBarTextPrimary,
  } as CSSProperties;

  const focusReturnButtonBg = isLight
    ? 'rgba(16, 18, 25, 0.085)'
    : 'rgba(255, 255, 255, 0.12)';
  const focusReturnButtonBorder = isLight
    ? 'rgba(16, 18, 25, 0.20)'
    : 'rgba(255, 255, 255, 0.24)';

  const activeSurfaceAccentHex = isFocusMode
    ? adaptiveTheme.focusAccentHex
    : adaptiveTheme.lightZoneAccentHex;
  const activeBarAccentHex = isLight
    ? adaptiveTheme.lightZoneAccentHex
    : adaptiveTheme.darkZoneAccentHex;

  const adaptiveWaveform = useMemo(
    () =>
      resolveAdaptiveWaveformColor({
        accentHex: isImmersiveVinylMode ? adaptiveTheme.focusAccentHex : activeBarAccentHex,
        themeMode: ui.preferences.themeMode,
        bgHex: isImmersiveVinylMode
          ? isLight
            ? '#F6F7FB'
            : '#0E1016'
          : isLight
            ? '#F6F7FB'
            : '#0E1016',
      }),
    [
      isImmersiveVinylMode,
      adaptiveTheme.focusAccentHex,
      activeBarAccentHex,
      ui.preferences.themeMode,
      isLight,
    ],
  );

  return (
    <div
      data-testid="now-playing-screen"
      data-mode={ui.nowPlayingMode}
      data-dynamic-glow={palette.glowRgb}
      data-adaptive-fallback={adaptiveTheme.isFallback ? 'true' : 'false'}
      data-has-blurred-artwork={adaptiveTheme.blurredArtworkUrl ? 'true' : 'false'}
      data-actual-disc-diameter={String(placement.actualDiscDiameterPx)}
      data-disc-vh-ratio={placement.discToViewportHeightRatio.toFixed(3)}
      data-label-visible-fraction={placement.visibleLabelAreaFraction.toFixed(3)}
      data-contrast-left={adaptiveTheme.darkZoneContrastRatio.toFixed(2)}
      data-contrast-right={adaptiveTheme.lightZoneContrastRatio.toFixed(2)}
      className="lp-resume-snap-target relative flex h-full w-full flex-col overflow-hidden"
      style={
        {
          backgroundColor: adaptiveTheme.darkToneHex,
          '--accent-primary': activeSurfaceAccentHex,
          '--accent-glow-rgb': palette.glowRgb,
          '--accent-secondary-rgb': palette.secondaryGlowRgb,
        } as CSSProperties
      }
    >
      {/* Hidden offline file inputs for Web Preview mode */}
      <input
        ref={coverFileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleWebCoverFileSelected}
        data-testid="custom-cover-file-input"
        className="hidden"
      />
      <input
        ref={lyricsFileInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={handleWebLyricsFileSelected}
        data-testid="custom-lyrics-file-input"
        className="hidden"
      />

      {/* Shared Dual-Tone + Focus Ambient Artwork Backdrops */}
      {renderBackgroundSet(adaptiveTheme, false)}
      {previousTheme && renderBackgroundSet(previousTheme, true)}

      {/* =================================================================== */}
      {/* SINGLE PERSISTENT VINYL TURNTABLE STAGE (Shared Bidirectional Hero) */}
      {/* Scaled & translated via GPU transform so rotor spin NEVER resets!   */}
      {/* =================================================================== */}
      <div
        data-testid="vinyl-shared-transform-stage"
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          zIndex: 20,
          opacity: isStandardMode ? 0 : 1,
          transition:
            !shouldSnapResume && policy.modeTransitionMs > 0
              ? `opacity ${Math.round(policy.modeTransitionMs * 0.72)}ms cubic-bezier(0.22, 1, 0.36, 1)`
              : 'none',
        }}
      >
        <div
          data-testid="vinyl-shared-wrapper"
          className="pointer-events-auto absolute top-0 left-0"
          style={{
            transformOrigin: '0 0',
            transform: `translate3d(${vinylWrapperX}px, ${vinylWrapperY}px, 0) scale(${placement.scale})`,
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `transform ${transitionTimingCss}`
                : 'none',
            willChange: policy.modeTransitionMs > 0 ? 'transform' : 'auto',
          }}
        >
          <LiveVinylTurntable
            hasTrack={Boolean(localTrack)}
            coverUrl={displayedCoverUrl}
            albumTitle={displayedAlbumTitle}
            accentColor={activeSurfaceAccentHex}
            glowRgb={palette.glowRgb}
            isPlaying={isActuallyPlaying}
            playbackActivity={playback.activity}
            keepTonearmOnGroove={isTonearmEngaged}
            sizePx={placement.baseSizePx}
            stageScale={placement.scale}
            focusArcRadiusPx={placement.focusArcRadiusPx}
            focusArcViewportCenter={{ x: placement.centerX, y: placement.centerY }}
            viewportHeight={viewport.height}
            progressTransitionMs={policy.modeTransitionMs}
            suppressResumeTransitions={shouldSnapResume}
            progressPresentation={isFocusMode ? 'arc' : 'circle'}
            seekResetKey={`${activeTrackId}:${ui.nowPlayingMode}`}
            themeMode={ui.preferences.themeMode}
            qualityPreset={ui.preferences.uiQualityPreset}
            swapPhase={swapSnapshot.phase}
            vinylAnimationEnabled={activeVinylSpinAllowed}
            artworkVariant={isImmersiveVinylMode ? 'vinyl-groove' : 'label'}
            reducedMotion={policy.reducedMotionEffective}
            vinylAnimationPref={ui.preferences.vinylAnimation}
            reducedMotionPref={ui.preferences.reducedMotion}
            backgroundEffectsPref={ui.preferences.backgroundEffects}
            dynamicAlbumColorsPref={ui.preferences.dynamicAlbumColors}
            isWindowHidden={foregroundResume.isHidden}
            showProgressRing
            durationSec={activeDurationSec}
            onSeek={handleVinylSeek}
          />
        </div>
      </div>

      {/* =================================================================== */}
      {/* TOP NAVIGATION HEADER (Adaptive Contrast + Overlay Sidebar Offset)  */}
      {/* =================================================================== */}
      <header className="pointer-events-none relative z-30 flex h-[44px] shrink-0 items-center justify-between px-5 pt-1">
        <button
          type="button"
          data-testid="btn-now-playing-back"
          onClick={() => uiStore.closeNowPlaying()}
          title="Trở về màn hình trước"
          aria-label="Quay lại"
          style={{
            transform: ui.nowPlayingSidebarRevealed
              ? 'translate3d(76px, 0, 0)'
              : 'translate3d(0, 0, 0)',
            transition:
              !shouldSnapResume && policy.sidebarTransitionMs > 0
                ? `transform ${policy.sidebarTransitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          }}
          className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ChevronDown className="h-4 w-4" />
          <span>Quay lại</span>
        </button>

        <div
          className="pointer-events-auto relative flex items-center gap-1.5"
        >
          {/* Lightweight Borderless 3-Mode Switcher */}
          <div
            data-testid="nve-mode-switcher"
            role="group"
            aria-label="Chế độ nghe nhạc"
            className="flex items-center gap-0.5 rounded-full bg-[var(--surface-glass-subtle)] p-0.5 backdrop-blur-md"
          >
            <button
              type="button"
              data-testid="btn-mode-standard"
              onClick={() => uiStore.setNowPlayingMode('standard')}
              aria-pressed={isStandardMode}
              title="Now Playing — Editorial"
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition ${
                isStandardMode
                  ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>Now Playing</span>
            </button>
            <button
              type="button"
              data-testid="btn-mode-focus"
              onClick={() => uiStore.setNowPlayingMode('focus')}
              aria-pressed={isFocusMode}
              title="Focus Vinyl — Immersive Radial"
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition ${
                isFocusMode
                  ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Disc3 className="h-3 w-3" />
              <span className="hidden sm:inline">Focus</span>
            </button>
            <button
              type="button"
              data-testid="btn-mode-orbital"
              onClick={() => uiStore.setNowPlayingMode('orbital')}
              aria-pressed={isOrbitalMode}
              title="Orbital Vinyl — Geometric Minimalism"
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition ${
                isOrbitalMode
                  ? 'bg-[var(--user-accent)] text-[var(--user-accent-on)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Orbit className="h-3 w-3" />
              <span className="hidden sm:inline">Orbital</span>
            </button>
          </div>

          <button
            key="hdr-more-btn"
            ref={moreBtnRef}
            type="button"
            data-testid="btn-now-playing-more"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            title="Tùy chọn bài hát, phổ âm thanh và lời"
            aria-label="Tùy chọn khác"
            aria-expanded={isMoreOpen}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          <AnchoredPopover
            open={isQueuePopoverOpen}
            anchorRef={queueBtnRef}
            onClose={() => setIsQueuePopoverOpen(false)}
            placement={isFocusMode ? 'bottom' : 'top'}
            align="end"
            role="dialog"
            ariaLabel="Hàng đợi phát nhạc"
            testId="now-playing-queue-popover"
            className="lp-menu-surface flex h-[min(68vh,520px)] w-[min(92vw,360px)] flex-col rounded-2xl p-4"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <div className="flex items-center gap-2">
                <ListMusic className="h-4 w-4" style={{ color: activeSurfaceAccentHex }} />
                <span className="text-[12.5px] font-semibold tracking-wider text-[var(--text-primary)] uppercase">
                  Hàng đợi phát
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsQueuePopoverOpen(false)}
                aria-label="Đóng hàng đợi"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <PlaybackQueuePanel
                accentColor={activeSurfaceAccentHex}
                isVisible={isQueuePopoverOpen}
                variant="tab"
              />
            </div>
          </AnchoredPopover>

          <AnchoredPopover
            open={isMoreOpen}
            anchorRef={moreBtnRef}
            onClose={() => setIsMoreOpen(false)}
            placement="bottom"
            align="end"
            role="menu"
            ariaLabel={`Tùy chọn ${isFocusMode ? 'Focus Vinyl' : isOrbitalMode ? 'Orbital' : 'Now Playing'}`}
            className="lp-menu-surface w-68 rounded-2xl p-1.5 text-[13px] text-[var(--text-primary)]"
          >
            <div className="px-3 py-1 text-[10.5px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              {isFocusMode ? 'Tùy chọn Focus Vinyl' : isOrbitalMode ? 'Tùy chọn Orbital' : 'Tùy chọn Now Playing'}
            </div>
            {isStandardMode && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-spectrum"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'standard', { spectrumVisible: !stdPrefs.spectrumVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Activity className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Visualizer ngang</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {stdPrefs.spectrumVisible ? 'Bật' : 'Tắt'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-artwork"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'standard', { artworkVisible: !stdPrefs.artworkVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <ImagePlus className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Hiển thị Artwork</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {stdPrefs.artworkVisible ? 'Hiện' : 'Ẩn'}
                  </span>
                </button>
              </>
            )}
            {isFocusMode && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-spectrum"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'focus', { spectrumVisible: !focusPrefs.spectrumVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Activity className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Phổ âm vành đĩa</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {focusPrefs.spectrumVisible ? 'Bật' : 'Tắt'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-vinyl-rotation"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'focus', { vinylRotation: !focusPrefs.vinylRotation }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Disc3 className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Xoay đĩa Vinyl</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {focusPrefs.vinylRotation ? 'Bật' : 'Tắt'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-radial-lyrics"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'focus', { radialLyricsVisible: !focusPrefs.radialLyricsVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Pencil className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Lời vòng cung</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {focusPrefs.radialLyricsVisible ? 'Hiện' : 'Ẩn'}
                  </span>
                </button>
              </>
            )}
            {isOrbitalMode && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-spectrum"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'orbital', { circularWaveformVisible: !orbitalPrefs.circularWaveformVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Orbit className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Sóng âm tròn 360°</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {orbitalPrefs.circularWaveformVisible ? 'Bật' : 'Tắt'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-orbital-horizontal"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'orbital', { horizontalVisualizerVisible: !orbitalPrefs.horizontalVisualizerVisible }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Activity className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Phổ âm ngang</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {orbitalPrefs.horizontalVisualizerVisible ? 'Bật' : 'Tắt'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-toggle-disc-rotation"
                  onClick={() => {
                    uiStore.updatePreferences(
                      { nvePreferences: updateModeNvePreferences(nvePrefs, 'orbital', { discRotation: !orbitalPrefs.discRotation }) },
                      { debounceIpc: true },
                    );
                    setIsMoreOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Disc3 className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>Xoay đĩa Orbital</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                    {orbitalPrefs.discRotation ? 'Bật' : 'Tắt'}
                  </span>
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              data-testid="menu-cycle-spectrum-style"
              onClick={() => {
                const order = ['bars', 'fluid', 'hybrid'] as const;
                const nextStyle = order[(order.indexOf(activeSpectrumStyle) + 1) % order.length];
                uiStore.updatePreferences(
                  { nvePreferences: updateModeNvePreferences(nvePrefs, ui.nowPlayingMode, { spectrumStyle: nextStyle }) },
                  { debounceIpc: true },
                );
                setIsMoreOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <span className="flex items-center gap-2.5">
                <Activity className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>Kiểu phổ âm thanh</span>
              </span>
              <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                {activeSpectrumStyle === 'fluid'
                  ? 'Sóng'
                  : activeSpectrumStyle === 'hybrid'
                    ? 'Kết hợp'
                    : 'Thanh'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="menu-toggle-controls"
              onClick={() => {
                uiStore.updatePreferences(
                  { nvePreferences: updateModeNvePreferences(nvePrefs, ui.nowPlayingMode, { controlsVisible: !controlsVisible }) },
                  { debounceIpc: true },
                );
                setIsMoreOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <span className="flex items-center gap-2.5">
                <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>Điều khiển phát nhạc</span>
              </span>
              <span className="text-[11px] font-semibold text-[var(--user-accent)]">
                {controlsVisible ? 'Hiện' : 'Ẩn'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleImportCustomCover()}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <ImagePlus className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>{hasCustomArtwork ? 'Thay ảnh bìa tùy chỉnh' : 'Đổi ảnh bìa bài hát'}</span>
            </button>
            {hasCustomArtwork && (
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleRemoveCustomCover()}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-amber-600 transition hover:bg-[var(--surface-hover)] dark:text-amber-300"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Khôi phục ảnh bìa gốc</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsMoreOpen(false);
                setIsMetadataModalOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <Pencil className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Chỉnh sửa thông tin bài hát</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleImportLyricsFile()}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <Upload className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Nhập file lời (.lrc / .txt)</span>
            </button>
            {trackMoments.enabled && (
              <button
                type="button"
                role="menuitem"
                data-testid="np-menu-moments-btn"
                onClick={() => {
                  setIsMoreOpen(false);
                  setIsMomentsSheetOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
              >
                <Bookmark className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>Moments ({trackMoments.moments.length})</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={openLyricsEditorModal}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <Plus className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>
                {resolvedLyrics.format !== 'none' ? 'Chỉnh sửa lời bài hát' : 'Thêm lời bài hát'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsMoreOpen(false);
                const matched = uiStore.getUnifiedTracks().find((t) => t.id === localTrack.id);
                if (matched) {
                  uiStore.openAlbumDetail(matched.albumId);
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <Disc3 className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Xem Album</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsMoreOpen(false);
                uiStore.openArtistDetail(activeArtist);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <User className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>Xem Nghệ sĩ</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsMoreOpen(false);
                uiStore.closeNowPlaying();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Trở về màn hình trước</span>
            </button>
          </AnchoredPopover>
        </div>
      </header>

      {/* =================================================================== */}
      {/* MODE A: CINEMATIC EDITORIAL NOW PLAYING (V5: Left Text/Lyrics, Right Artwork) */}
      {/* =================================================================== */}
      <div
        data-testid="now-playing-standard-layout"
        aria-hidden={!isStandardMode}
        className="pointer-events-none relative mx-auto flex min-h-0 w-full max-w-[min(90vw,1560px)] flex-1 flex-col-reverse items-center justify-center gap-4 overflow-hidden px-5 py-2 md:flex-row md:justify-between md:gap-10 md:px-10 lg:gap-16 lg:px-14"
        style={{
          zIndex: isStandardMode ? 25 : 0,
          visibility: isStandardMode ? 'visible' : 'hidden',
          opacity: isStandardMode ? 1 : 0,
          paddingLeft: ui.nowPlayingSidebarRevealed ? 76 : undefined,
          transition:
            !shouldSnapResume && policy.modeTransitionMs > 0
              ? `opacity ${Math.round(policy.modeTransitionMs * 0.72)}ms ease, padding-left 220ms cubic-bezier(0.22, 1, 0.36, 1)`
              : 'padding-left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* LEFT EDITORIAL COLUMN: Oversized Title + Artist + Meta + Default Lyrics */}
        <aside
          data-testid="now-playing-right-zone"
          aria-label="Thông tin bài hát và lời bài hát"
          style={{
            ...rightZoneScopedVars,
            pointerEvents: isStandardMode ? 'auto' : 'none',
            transform: isStandardMode ? 'translate3d(0, 0, 0)' : 'translate3d(-24px, 0, 0)',
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `transform ${transitionTimingCss}`
                : 'none',
          }}
          className="flex h-full max-h-[82vh] min-h-0 w-full max-w-[min(48vw,780px)] flex-1 flex-col overflow-hidden px-1 pt-1 pb-2"
        >
          {/* Editorial Track Header (Clean Vietnamese Display Typography, Original Casing) */}
          <div className="shrink-0">
            <h1
              data-testid="now-playing-hero-title"
              title={activeTitle}
              className="font-display line-clamp-3 break-words pt-[0.06em] pb-[0.14em] font-semibold tracking-[-0.02em] text-[var(--np-text-primary)] [overflow-wrap:anywhere]"
              style={{
                fontSize: heroTitleTypography.fontSize,
                lineHeight: heroTitleTypography.lineHeight,
              }}
            >
              {activeTitle}
            </h1>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="now-playing-hero-artist"
                title={activeArtist}
                onClick={() => uiStore.openArtistDetail(activeArtist)}
                className="max-w-full truncate text-left text-[15.5px] font-medium text-[var(--np-text-secondary)] underline-offset-4 transition hover:text-[var(--np-text-primary)] hover:underline"
              >
                {activeArtist}
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => uiStore.toggleFavorite(activeTrackId)}
                  title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích bài hát'}
                  aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
                >
                  <Heart
                    className="h-3.5 w-3.5"
                    style={
                      isFavorite
                        ? {
                            color: adaptiveTheme.lightZoneAccentHex,
                            fill: adaptiveTheme.lightZoneAccentHex,
                          }
                        : undefined
                    }
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMetadataModalOpen(true)}
                  title="Chỉnh sửa thông tin và ảnh bìa"
                  aria-label="Chỉnh sửa thông tin bài hát"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div
              data-testid="now-playing-hero-meta"
              title={`${activeAlbumTitle}${activeYear !== null ? ` · ${activeYear}` : ''}${activeTechSummary ? ` · ${activeTechSummary}` : ''}`}
              className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] text-[var(--np-text-muted)]"
            >
              <span className="truncate font-medium text-[var(--np-text-secondary)]">
                {activeAlbumTitle}
                {activeYear !== null ? ` · ${activeYear}` : ''}
              </span>
              {activeTechSummary && (
                <span
                  className="font-mono-tabular inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10.5px] font-medium tracking-tight"
                  style={{
                    borderColor: 'var(--np-divider)',
                    backgroundColor: 'var(--surface-glass-light)',
                    color: 'var(--np-text-secondary)',
                  }}
                >
                  {activeTechSummary}
                </span>
              )}
            </div>
          </div>

          {/* Minimal Tab Bar (Lyrics | Info, plus Queue fallback ONLY when screen < 1120px) */}
          <div className="mt-4 flex shrink-0 items-center justify-between gap-3 border-b border-[var(--np-divider)]">
            <div
              role="tablist"
              aria-label="Chuyển đổi Lời bài hát và Thông tin bản thu"
              className="flex items-center gap-5"
            >
              {(
                [
                  { id: 'lyrics', label: 'Lời bài hát' },
                  { id: 'info', label: 'Chi tiết bản thu' },
                  ...(!placement.hasThreeZoneDesktop
                    ? ([{ id: 'queue', label: 'Hàng đợi' }] as const)
                    : []),
                ] as const
              ).map((tab) => {
                const active = rightTabSafe === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`now-playing-tab-${tab.id}`}
                    aria-selected={active}
                    onClick={() => uiStore.setNowPlayingRightTab(tab.id)}
                    className={`relative pb-2 text-[13px] transition focus-visible:outline-none ${
                      active
                        ? 'font-semibold text-[var(--np-text-primary)]'
                        : 'font-medium text-[var(--np-text-muted)] hover:text-[var(--np-text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full"
                        style={{ backgroundColor: adaptiveTheme.lightZoneAccentHex }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {rightTabSafe === 'lyrics' && (
              <div className="flex items-center gap-1 pb-1.5">
                <button
                  type="button"
                  data-testid="btn-import-lyrics"
                  onClick={() => void handleImportLyricsFile()}
                  title="Nhập file lời (.lrc hoặc .txt)"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
                >
                  <Upload className="h-3 w-3" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-edit-lyrics"
                  onClick={openLyricsEditorModal}
                  title="Chỉnh sửa lời bài hát"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Sửa</span>
                </button>
                {resolvedLyrics.hasCustomLyrics && (
                  <button
                    type="button"
                    data-testid="btn-restore-lyrics"
                    onClick={() => void handleRemoveCustomLyrics()}
                    title="Khôi phục lời tự động"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-amber-700 transition hover:bg-amber-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {rightTabSafe === 'queue' && !placement.hasThreeZoneDesktop ? (
            <div data-testid="now-playing-queue-panel" className="flex min-h-0 flex-1 flex-col">
              <PlaybackQueuePanel
                accentColor={adaptiveTheme.lightZoneAccentHex}
                isVisible={!isFocusMode && rightTabSafe === 'queue'}
                variant="tab"
              />
            </div>
          ) : rightTabSafe === 'info' ? (
            <div
              data-testid="now-playing-info-panel"
              className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4 pr-2"
            >
              <div className="flex items-start gap-4">
                <div className="relative h-[96px] w-[96px] shrink-0 overflow-hidden rounded-xl border border-[var(--np-divider)] bg-black/10">
                  <CrossfadeArtwork
                    src={activeCoverUrl}
                    fallbackSrc={DEFAULT_DOREMI_ARTWORK_URL}
                    alt={activeTitle}
                    testId="info-panel-artwork"
                    reducedMotion={policy.reducedMotionEffective}
                    crossfadeMs={policy.effectiveMotionMode === 'lite' ? 180 : 480}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p
                    data-testid="info-artwork-source"
                    className="text-[11.5px] font-medium text-[var(--np-text-muted)]"
                  >
                    {formatArtworkSourceLabel(artworkSource)}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      data-testid="btn-import-custom-cover"
                      onClick={() => void handleImportCustomCover()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--np-divider)] bg-[var(--surface-glass-light)] px-3 text-[12px] font-medium text-[var(--np-text-primary)] transition hover:bg-[var(--surface-hover)]"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{hasCustomArtwork ? 'Thay ảnh bìa' : 'Đổi ảnh bìa'}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="btn-edit-metadata"
                      onClick={() => setIsMetadataModalOpen(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--np-divider)] bg-[var(--surface-glass-light)] px-3 text-[12px] font-medium text-[var(--np-text-primary)] transition hover:bg-[var(--surface-hover)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Sửa thông tin</span>
                    </button>

                    {hasCustomArtwork && (
                      <button
                        type="button"
                        data-testid="btn-remove-custom-cover"
                        onClick={() => void handleRemoveCustomCover()}
                        style={{
                          backgroundColor: 'rgba(180, 83, 9, 0.14)',
                          borderColor: 'rgba(180, 83, 9, 0.36)',
                          color: '#78350F',
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition hover:brightness-95"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Khôi phục ảnh gốc</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <dl className="mt-4 divide-y divide-[var(--np-divider)] border-t border-[var(--np-divider)] text-[12.5px]">
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-[var(--np-text-muted)]">Bài hát</dt>
                  <dd
                    key={`info-title-${activeTrackId}`}
                    data-testid="info-track-title"
                    title={activeTitle}
                    className="not-track-info-enter truncate text-right font-medium text-[var(--np-text-primary)]"
                  >
                    {activeTitle}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-[var(--np-text-muted)]">Nghệ sĩ</dt>
                  <dd
                    key={`info-artist-${activeTrackId}`}
                    data-testid="info-track-artist"
                    title={activeArtist}
                    className="not-track-info-enter truncate text-right font-medium text-[var(--np-text-primary)]"
                  >
                    {activeArtist}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-[var(--np-text-muted)]">Album</dt>
                  <dd
                    data-testid="info-track-album"
                    title={activeAlbumTitle}
                    className="truncate text-right font-medium text-[var(--np-text-primary)]"
                  >
                    {activeAlbumTitle}
                  </dd>
                </div>
                {activeYear !== null && (
                  <div className="flex items-baseline justify-between gap-4 py-2">
                    <dt className="shrink-0 text-[var(--np-text-muted)]">Năm phát hành</dt>
                    <dd
                      data-testid="info-track-year"
                      className="font-mono-tabular text-right font-medium text-[var(--np-text-primary)]"
                    >
                      {activeYear}
                    </dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="shrink-0 text-[var(--np-text-muted)]">Thời lượng</dt>
                  <dd className="font-mono-tabular text-right font-medium text-[var(--np-text-primary)]">
                    {formatDurationSeconds(activeDurationSec)}
                  </dd>
                </div>
                {techSpecItems.map((spec) => (
                  <div key={spec.label} className="flex items-baseline justify-between gap-4 py-2">
                    <dt className="shrink-0 text-[var(--np-text-muted)]">{spec.label}</dt>
                    <dd className="font-mono-tabular truncate text-right font-medium text-[var(--np-text-primary)]">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <NowPlayingLyricsPanel
              sourceLabel={lyricsSourceLabel}
              isLoadingLyrics={isLoadingLyrics}
              isLrcLyrics={isLrcLyrics}
              isTxtLyrics={isTxtLyrics}
              lyricGroups={lyricGroups}
              effectiveActiveLyricIdx={activeLyricIndex}
              resolvedLyrics={resolvedLyrics}
              isManualScrolling={isManualScrolling}
              accentHex={activeSurfaceAccentHex}
              lyricsContainerRef={lyricsContainerRef}
              activeLineRef={activeLineRef}
              onManualScroll={handleManualLyricsScroll}
              onManualScrollStart={handleManualLyricsScrollStart}
              onManualScrollEnd={handleManualLyricsScrollEnd}
              onSeekToLine={handleSeekToLyricLine}
              onResyncLyrics={snapBackToLyrics}
              onOpenLyricsEditor={openLyricsEditorModal}
              onImportLyricsFile={handleImportLyricsClick}
            />
          )}
        </aside>

        {/* RIGHT HERO ARTWORK COLUMN (V5 Approved Orientation: Large Square Album Poster) */}
        {activeArtworkVisible && (
        <div
          data-testid="now-playing-hero-column"
          style={{
            pointerEvents: isStandardMode ? 'auto' : 'none',
            transform: isStandardMode ? 'translate3d(0, 0, 0)' : 'translate3d(24px, 0, 0)',
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `transform ${transitionTimingCss}`
                : 'none',
          }}
          className="flex shrink-0 flex-col items-center justify-center"
        >
          <div className="relative">
            {policy.diffuseBackdropEnabled && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 rounded-[32px] opacity-50 blur-2xl"
                style={{
                  background: `radial-gradient(circle, rgba(${palette.glowRgb}, 0.45) 0%, transparent 72%)`,
                }}
              />
            )}
            <div
              className="relative aspect-square overflow-hidden rounded-2xl border border-[var(--border-glass)] bg-black/20"
              style={{
                width: 'clamp(210px, 34vw, 600px)',
                maxHeight: 'min(64vh, 600px)',
                boxShadow: 'var(--nve-shadow-artwork)',
              }}
            >
              <img
                src={activeCoverUrl}
                alt={activeTitle}
                data-testid="now-playing-hero-artwork"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied !== '1') {
                    img.dataset.fallbackApplied = '1';
                    img.src = DEFAULT_DOREMI_ARTWORK_URL;
                  }
                }}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* FOCUS VINYL 3-GROUP RADIAL MINIMALIST SHOWCASE                      */}
      {/* Group A (Track Identity), Group B (Playback Controls), Group C (5-9L)*/}
      {/* =================================================================== */}
      <section
        data-testid="now-playing-focus-showcase"
        aria-label="Chế độ Tập trung Vinyl"
        aria-hidden={!isFocusMode}
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={
          {
            zIndex: 25,
            '--np-focus-primary': 'var(--text-primary)',
            '--np-focus-muted': 'var(--text-muted)',
            opacity: isFocusMode ? 1 : 0,
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `opacity ${Math.round(policy.modeTransitionMs * 0.88)}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          } as CSSProperties
        }
      >
        {/* GROUP A: Track Identity (Title + Artist closely bonded along continuous radial arc) */}
        <div
          data-testid="focus-group-track-identity"
          style={{
            position: 'fixed',
            left: `${focusRadial.groupATrackIdentity.leftPx}px`,
            top: `${focusRadial.groupATrackIdentity.topPx}px`,
            width: `${focusRadial.groupATrackIdentity.maxWidthPx}px`,
            pointerEvents: isFocusMode ? 'auto' : 'none',
            transform: isFocusMode ? 'translate3d(0, 0, 0)' : 'translate3d(44px, 0, 0)',
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `transform ${transitionTimingCss}`
                : 'none',
          }}
        >
          <h1
            ref={focusTitleRef}
            data-testid="focus-track-title"
            title={activeTitle}
            className="font-display line-clamp-3 break-words pt-[0.06em] pb-[0.14em] font-semibold tracking-[-0.024em] [overflow-wrap:anywhere]"
            style={{
              fontSize: focusTitleTypography.fontSize,
              lineHeight: focusTitleTypography.lineHeight,
              color: 'var(--text-primary)',
            }}
          >
            {activeTitle}
          </h1>

          <div
            style={{
              marginTop: `${focusRadial.groupATrackIdentity.titleArtistGapPx}px`,
              marginLeft: `${focusRadial.groupATrackIdentity.artistRadialOffsetPx}px`,
            }}
          >
            <button
              type="button"
              data-testid="focus-track-artist"
              data-artist-offset-px={focusRadial.groupATrackIdentity.artistRadialOffsetPx}
              title={activeArtist}
              tabIndex={isFocusMode ? 0 : -1}
              onClick={() => uiStore.openArtistDetail(activeArtist)}
              className="max-w-full truncate text-left font-medium underline-offset-4 transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                fontSize: 'clamp(21px, 1.55vw, 28px)',
                lineHeight: 1.24,
                color: 'var(--text-secondary)',
              }}
            >
              {activeArtist}
            </button>
          </div>
        </div>

        {/* GROUP B: Playback Interaction (5 compact Sample 2 icons + 360–540px progress slider) */}
        <div
          data-testid="focus-group-playback-interaction"
          aria-hidden={!isFocusMode || !controlsVisible}
          className="flex flex-col"
          style={{
            position: 'fixed',
            left: `${focusRadial.groupBPlaybackInteraction.leftPx}px`,
            top: `${focusRadial.groupBPlaybackInteraction.topPx}px`,
            width: `${focusRadial.groupBPlaybackInteraction.progressWidthPx}px`,
            opacity: controlsVisible ? 1 : 0,
            pointerEvents: isFocusMode && controlsVisible ? 'auto' : 'none',
            transform: isFocusMode ? 'translate3d(0, 0, 0)' : 'translate3d(52px, 0, 0)',
            transition:
              !shouldSnapResume && policy.modeTransitionMs > 0
                ? `transform ${transitionTimingCss}, opacity 200ms ease`
                : 'none',
          }}
        >
          <div
            data-testid="focus-transport-bar"
            className="flex items-center gap-1.5"
          >
            <ShuffleButton
              enabled={ui.shuffle}
              accentColor={adaptiveTheme.focusAccentHex}
              onToggle={() => uiStore.toggleShuffle()}
              size="sm"
              testId="focus-shuffle-btn"
              neutralClassName="text-[var(--np-focus-muted)] hover:bg-black/10 dark:hover:bg-white/10 hover:text-[var(--np-focus-primary)]"
            />

            <button
              type="button"
              onClick={() => uiStore.previousTrack()}
              title="Bài trước"
              aria-label="Bài trước"
              tabIndex={isFocusMode ? 0 : -1}
              data-testid="focus-prev-btn"
              style={{ color: 'var(--text-secondary)' }}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10"
            >
              <SkipBack className="h-[15px] w-[15px]" />
            </button>

            <button
              type="button"
              data-testid="focus-play-pause-btn"
              tabIndex={isFocusMode ? 0 : -1}
              onClick={() => uiStore.togglePlayPause()}
              title={hasPlayIntent ? 'Tạm dừng' : 'Phát nhạc'}
              aria-label={hasPlayIntent ? 'Tạm dừng' : 'Phát nhạc'}
              style={{
                backgroundColor: 'var(--text-primary)',
                color: 'var(--bg-base)',
              }}
              className="mx-0.5 flex h-9 w-9 items-center justify-center rounded-full shadow-sm transition hover:scale-105 active:scale-95"
            >
              {hasPlayIntent ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => uiStore.nextTrack()}
              title="Bài tiếp theo"
              aria-label="Bài tiếp theo"
              tabIndex={isFocusMode ? 0 : -1}
              data-testid="focus-next-btn"
              style={{ color: 'var(--text-secondary)' }}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10"
            >
              <SkipForward className="h-[15px] w-[15px]" />
            </button>

            <PlaybackOptionsPopover
              repeatMode={ui.repeat}
              autoNextEnabled={ui.autoNext}
              remainingReplays={playback.remainingReplays ?? 0}
              hasActiveTrack={Boolean(localTrack)}
              accentColor={adaptiveTheme.focusAccentHex}
              onSelectRepeat={(mode) => uiStore.setRepeatMode(mode)}
              onToggleAutoNext={() => uiStore.toggleAutoNext()}
              size="sm"
              placement="bottom"
              testId="focus-options-btn"
              neutralClassName="text-[var(--np-focus-muted)] hover:bg-black/10 dark:hover:bg-white/10 hover:text-[var(--np-focus-primary)]"
            />

            <div
              data-testid="focus-secondary-controls"
              className={`flex items-center gap-1 pl-1 transition-opacity duration-300 ${
                focusIdleHidden ? 'opacity-65 hover:opacity-100' : 'opacity-100'
              }`}
            >
              {isFocusMode && (
                <>
                  <QuickEqPopover accentHex={adaptiveTheme.focusAccentHex} accentGlowRgb={palette.glowRgb} />
                  <PlaybackTransitionControl
                    accentHex={adaptiveTheme.focusAccentHex}
                    accentGlowRgb={palette.glowRgb}
                  />
                </>
              )}
              <button
                type="button"
                data-testid="focus-queue-btn"
                onClick={toggleQueueFromButton}
                title="Hàng đợi phát nhạc"
                aria-label="Mở hàng đợi phát nhạc"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ListMusic className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="focus-spectrum-btn"
                aria-pressed={focusPrefs.spectrumVisible}
                onClick={() => {
                  uiStore.updatePreferences(
                    { nvePreferences: updateModeNvePreferences(nvePrefs, 'focus', { spectrumVisible: !focusPrefs.spectrumVisible }) },
                    { debounceIpc: true },
                  );
                }}
                title={focusPrefs.spectrumVisible ? 'Ẩn phổ âm thanh' : 'Hiện phổ âm thanh'}
                aria-label={focusPrefs.spectrumVisible ? 'Ẩn phổ âm thanh' : 'Hiện phổ âm thanh'}
                style={focusPrefs.spectrumVisible ? { color: adaptiveTheme.focusAccentHex } : undefined}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Activity className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mirrored Static Waveform Seekbar (Focus Vinyl) */}
          {isFocusMode && focusPrefs.waveformVisible && (
            <LiveNowPlayingProgressBar
              variant="focus"
              hasTrack={Boolean(localTrack)}
              trackId={activeTrackId}
              modifiedAtMs={localTrack?.modified_at_ms}
              fileSizeBytes={localTrack?.file_size_bytes}
              isRemoteTrack={Boolean(activeTrackId && isRemoteTrackId(activeTrackId))}
              durationSec={activeDurationSec}
              accentColor={adaptiveTheme.focusAccentHex}
              isLight={isLight}
              isFocusMode={isFocusMode}
              shouldSnapResume={shouldSnapResume}
              currentTimeTextColor={'var(--text-secondary)'}
              mutedTextColor={'var(--text-muted)'}
              marginTopPx={focusRadial.groupBPlaybackInteraction.controlsToProgressGapPx}
            />
          )}
        </div>

        {/* GROUP C: Interactive 7/9-Line Curved Lyrics (Hidden completely when absent/plain or toggled off) */}
        {isLrcLyrics && focusPrefs.radialLyricsVisible && (
          <div
            data-testid="focus-group-lyrics"
            style={{
              position: 'fixed',
              left: `${focusRadial.groupCLyrics.baseLeftPx}px`,
              top: `${focusRadial.groupCLyrics.topPx}px`,
              width: `${focusRadial.groupCLyrics.maxWidthPx}px`,
              pointerEvents: isFocusMode ? 'auto' : 'none',
              transform: isFocusMode ? 'translate3d(0, 0, 0)' : 'translate3d(38px, 0, 0)',
              transition:
                !shouldSnapResume && policy.modeTransitionMs > 0
                  ? `transform ${transitionTimingCss}`
                  : 'none',
            }}
          >
            <FocusMinimalLyrics
              key={activeTrackId}
              lyricGroups={lyricGroups}
              activeGroupIndex={activeLyricIndex}
              trackKey={activeTrackId}
              isFocusActive={isFocusMode}
              isWindowHidden={foregroundResume.isHidden}
              suppressResumeTransitions={shouldSnapResume}
              persistedBrowseState={ui.focusLyricsBrowse}
              onBrowseStateChange={handleFocusBrowseStateChange}
              focusRadial={focusRadial}
              accentColor={adaptiveTheme.focusAccentHex}
              textPrimary={'var(--text-primary)'}
              textSecondary={'var(--text-secondary)'}
              textMuted={'var(--text-muted)'}
              buttonBg={focusReturnButtonBg}
              buttonFg={'var(--text-primary)'}
              buttonBorder={focusReturnButtonBorder}
              transitionMs={policy.lyricsTransitionMs}
              onSeekToLine={handleSeekToLyricLine}
            />
          </div>
        )}
        {/* Visible-Arc Audio-Reactive Spectrum (Focus Vinyl Only) */}
        {isFocusMode && (
          <NveSpectrumCanvas
            variant="arc"
            styleMode={activeSpectrumStyle}
            visible={spectrumVisible}
            isPlaying={isActuallyPlaying}
            spectrumEnabled={spectrumEnabled}
            pureAudioRequested={pureAudioRequested}
            isHidden={foregroundResume.isHidden}
            reducedMotion={policy.reducedMotionEffective}
            qualityPreset={ui.preferences.uiQualityPreset}
            intensity={spectrumIntensity}
            accentColor={adaptiveWaveform.strokeHex}
            glowRgb={adaptiveWaveform.glowRgb}
            centerX={placement.centerX}
            centerY={placement.centerY}
            radiusPx={placement.discRadiusPx}
            className="fixed inset-0 h-full w-full"
            testId="focus-arc-spectrum"
          />
        )}
      </section>

      {isOrbitalMode && (
        <div
          className="pointer-events-none fixed inset-0 z-[18]"
          style={
            isOrbitalLyricsOpen && viewport.width >= 960
              ? {
                  maskImage:
                    'linear-gradient(to right, black 0%, black 48%, rgba(0,0,0,0.20) 60%, rgba(0,0,0,0.16) 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to right, black 0%, black 48%, rgba(0,0,0,0.20) 60%, rgba(0,0,0,0.16) 100%)',
                }
              : undefined
          }
        >
          <NveSpectrumCanvas
            variant="orbital-horizontal"
            styleMode="hybrid"
            visible={orbitalPrefs.horizontalVisualizerVisible}
            isPlaying={isActuallyPlaying}
            spectrumEnabled={spectrumEnabled}
            pureAudioRequested={pureAudioRequested}
            isHidden={foregroundResume.isHidden}
            reducedMotion={policy.reducedMotionEffective}
            qualityPreset={ui.preferences.uiQualityPreset}
            intensity={spectrumIntensity}
            accentColor={adaptiveWaveform.strokeHex}
            glowRgb={adaptiveWaveform.glowRgb}
            centerY={placement.centerY}
            className="h-full w-full"
            testId="orbital-horizontal-soundwave"
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE C: ORBITAL VINYL — GEOMETRIC MINIMALISM                        */}
      {/* Centered vinyl, 360-degree spectrum, geometric rings, minimal UI     */}
      {/* =================================================================== */}
      {isOrbitalMode && (
        <section
          data-testid="now-playing-orbital-showcase"
          aria-label="Chế độ Orbital Vinyl"
          className="pointer-events-none fixed inset-0 overflow-hidden"
          style={{ zIndex: 25 }}
        >
          {/* 360-Degree Fluid Wave Spectrum synchronized with Orbital Vinyl assembly */}
          <div
            className="pointer-events-none fixed inset-0"
            style={{
              transform: `translate3d(${placement.centerX - Math.round(viewport.width * 0.5)}px, 0, 0)`,
              transition:
                !shouldSnapResume && policy.modeTransitionMs > 0
                  ? `transform ${transitionTimingCss}`
                  : 'none',
              willChange: policy.modeTransitionMs > 0 ? 'transform' : 'auto',
            }}
          >
            <NveSpectrumCanvas
              variant="orbital"
              styleMode="fluid"
              visible={orbitalPrefs.circularWaveformVisible}
              isPlaying={isActuallyPlaying}
              spectrumEnabled={spectrumEnabled}
              pureAudioRequested={pureAudioRequested}
              isHidden={foregroundResume.isHidden}
              reducedMotion={policy.reducedMotionEffective}
              qualityPreset={ui.preferences.uiQualityPreset}
              intensity={spectrumIntensity}
              accentColor={adaptiveWaveform.strokeHex}
              glowRgb={adaptiveWaveform.glowRgb}
              centerX={Math.round(viewport.width * 0.5)}
              centerY={placement.centerY}
              radiusPx={placement.discRadiusPx}
              className="h-full w-full"
              testId="orbital-360-spectrum"
            />
          </div>

          {/* Borderless Right-Side Editorial Lyrics (State B: Orbital assembly shifted left, Focus lyric rules) */}
          {isOrbitalLyricsOpen && (
            <div
              data-testid="orbital-lyrics-panel"
              className="pointer-events-auto fixed overflow-hidden"
              style={{
                left: `${orbitalLyricsRegion.leftPx}px`,
                top: `${orbitalLyricsRegion.topPx}px`,
                width: `${orbitalLyricsRegion.maxWidthPx}px`,
                height: `${orbitalLyricsRegion.maxHeightPx}px`,
                transition:
                  !shouldSnapResume && policy.modeTransitionMs > 0
                    ? `opacity ${Math.round(policy.modeTransitionMs * 0.72)}ms cubic-bezier(0.22, 1, 0.36, 1)`
                    : 'none',
              }}
            >
              <OrbitalMinimalLyrics
                lyricGroups={lyricGroups}
                activeGroupIndex={activeLyricIndex}
                trackKey={activeTrackId}
                isLrcLyrics={isLrcLyrics}
                isTxtLyrics={isTxtLyrics}
                isLoadingLyrics={isLoadingLyrics}
                resolvedLyrics={resolvedLyrics}
                region={orbitalLyricsRegion}
                accentColor={adaptiveTheme.focusAccentHex}
                buttonBg={focusReturnButtonBg}
                buttonFg={'var(--text-primary)'}
                buttonBorder={focusReturnButtonBorder}
                transitionMs={policy.lyricsTransitionMs}
                suppressResumeTransitions={shouldSnapResume}
                onSeekToLine={handleSeekToLyricLine}
                onOpenLyricsEditor={openLyricsEditorModal}
                onImportLyricsFile={handleImportLyricsClick}
              />
            </div>
          )}

          {/* Safe-Zone Title, Artist, Minimal Tech Spec & Minimal Shared Controls */}
          <div
            data-testid="orbital-safe-zone-footer"
            className="pointer-events-auto fixed inset-x-0 bottom-5 flex flex-col items-center gap-2 px-6 text-center"
          >
            <div className="max-w-[min(640px,90vw)]">
              <h1
                data-testid="orbital-track-title"
                title={activeTitle}
                className="font-display truncate text-[22px] font-semibold tracking-[-0.02em]"
                style={{ color: 'var(--text-primary)' }}
              >
                {activeTitle}
              </h1>
              <p
                data-testid="orbital-track-artist"
                className="mt-0.5 truncate text-[13.5px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {activeArtist}
                {activeTechSummary ? ` · ${activeTechSummary}` : ''}
              </p>
            </div>

            {controlsVisible && (
              <>
                <div className="flex items-center gap-1.5" data-testid="orbital-controls-row">
                  <NveSharedControls
                    density="minimal"
                    hasTrack={Boolean(localTrack)}
                    isPlaying={hasPlayIntent}
                    shuffleEnabled={ui.shuffle}
                    repeatMode={ui.repeat}
                    autoNextEnabled={ui.autoNext}
                    remainingReplays={playback.remainingReplays ?? 0}
                    accentHex={adaptiveTheme.focusAccentHex}
                    accentGlowRgb={palette.glowRgb}
                    primaryButtonBg={'var(--text-primary)'}
                    primaryButtonFg={'var(--bg-base)'}
                    onOpenQueue={toggleQueueFromButton}
                    testIdPrefix="orbital-controls"
                  />
                  <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
                  <QuickEqPopover accentHex={adaptiveTheme.focusAccentHex} accentGlowRgb={palette.glowRgb} />
                  <button
                    type="button"
                    data-testid="orbital-spectrum-toggle"
                    aria-pressed={orbitalPrefs.circularWaveformVisible}
                    onClick={() => {
                      uiStore.updatePreferences(
                        { nvePreferences: updateModeNvePreferences(nvePrefs, 'orbital', { circularWaveformVisible: !orbitalPrefs.circularWaveformVisible }) },
                        { debounceIpc: true },
                      );
                    }}
                    title={orbitalPrefs.circularWaveformVisible ? 'Ẩn sóng âm 360°' : 'Hiện sóng âm 360°'}
                    aria-label={orbitalPrefs.circularWaveformVisible ? 'Ẩn sóng âm 360°' : 'Hiện sóng âm 360°'}
                    style={orbitalPrefs.circularWaveformVisible ? { color: adaptiveTheme.focusAccentHex } : undefined}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Activity className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="btn-orbital-lyrics-toggle"
                    aria-pressed={isOrbitalLyricsOpen}
                    onClick={toggleOrbitalLyrics}
                    className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    {isOrbitalLyricsOpen ? 'Ẩn lời' : 'Lời bài hát'}
                  </button>
                  <button
                    type="button"
                    data-testid="orbital-fullscreen-toggle"
                    onClick={handleToggleFullscreen}
                    title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                    aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                </div>

                {isOrbitalMode && orbitalPrefs.waveformVisible && (
                  <div className="w-[min(480px,86vw)]">
                    <LiveNowPlayingProgressBar
                      variant="focus"
                      hasTrack={Boolean(localTrack)}
                      trackId={activeTrackId}
                      modifiedAtMs={localTrack?.modified_at_ms}
                      fileSizeBytes={localTrack?.file_size_bytes}
                      isRemoteTrack={Boolean(activeTrackId && isRemoteTrackId(activeTrackId))}
                      durationSec={activeDurationSec}
                      accentColor={adaptiveTheme.focusAccentHex}
                      isLight={isLight}
                      isFocusMode={false}
                      shouldSnapResume={shouldSnapResume}
                      currentTimeTextColor={'var(--text-secondary)'}
                      mutedTextColor={'var(--text-muted)'}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Floating Playback Error Banner (Never shifts layout or collides with Orbital footer) */}
      {playbackError && (
        <div
          className={`pointer-events-auto fixed left-1/2 z-40 w-[min(92vw,480px)] -translate-x-1/2 ${
            isImmersiveVinylMode ? 'top-14' : 'bottom-[88px]'
          }`}
        >
          <PlaybackErrorBanner
            errorMessage={playbackError}
            playbackError={playback.playbackError}
            onRetry={() => void playerActions.resume()}
            compact
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE A HORIZONTAL SPECTRUM + SHARED BOTTOM TRANSPORT BAR            */}
      {/* =================================================================== */}
      {isStandardMode && (
        <div
          data-testid="now-playing-horizontal-spectrum-strip"
          style={{
            paddingLeft: ui.nowPlayingSidebarRevealed ? 76 : 0,
            transition:
              !shouldSnapResume && policy.sidebarTransitionMs > 0
                ? `padding-left ${policy.sidebarTransitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          }}
          className="relative z-30 h-12 w-full shrink-0 overflow-hidden px-0 sm:h-16"
        >
          <NveSpectrumCanvas
            variant="horizontal"
            styleMode={stdPrefs.spectrumStyle}
            visible={stdPrefs.spectrumVisible}
            isPlaying={isActuallyPlaying}
            spectrumEnabled={spectrumEnabled}
            pureAudioRequested={pureAudioRequested}
            isHidden={foregroundResume.isHidden}
            reducedMotion={policy.reducedMotionEffective}
            qualityPreset={ui.preferences.uiQualityPreset}
            intensity={spectrumIntensity}
            accentColor={adaptiveWaveform.strokeHex}
            glowRgb={adaptiveWaveform.glowRgb}
            className="h-full w-full"
            testId="now-playing-horizontal-spectrum"
          />
        </div>
      )}

      {isStandardMode && controlsVisible && (
        <footer
          data-testid="now-playing-bottom-bar"
          aria-label="Thanh điều khiển phát nhạc"
          className="relative z-30 grid h-[84px] shrink-0 grid-cols-[minmax(190px,1fr)_minmax(340px,1.45fr)_minmax(210px,1fr)] items-center gap-4 border-t border-[var(--np-divider)] px-5 backdrop-blur-md lg:px-7"
          style={{
            ...standardBarScopedVars,
            background: 'var(--np-surface-bar)',
            paddingLeft: ui.nowPlayingSidebarRevealed ? 76 : undefined,
            transition: 'padding-left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* LEFT ZONE: Artwork + Title + Artist + Favorite */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--np-divider)] bg-black/15 shadow-sm">
              <img
                src={activeThumbUrl}
                alt={activeTitle}
                data-testid="now-playing-bottom-artwork"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied !== '1') {
                    img.dataset.fallbackApplied = '1';
                    img.src = DEFAULT_DOREMI_ARTWORK_URL;
                  }
                }}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p
                data-testid="now-playing-bottom-title"
                title={activeTitle}
                className="truncate text-[13.5px] font-semibold leading-tight text-[var(--np-text-primary)]"
              >
                {activeTitle}
              </p>
              <p
                data-testid="now-playing-bottom-artist"
                title={activeArtist}
                className="mt-0.5 truncate text-[12px] leading-tight text-[var(--np-text-muted)]"
              >
                {activeArtist}
              </p>
            </div>
            <button
              type="button"
              data-testid="now-playing-bottom-favorite"
              onClick={() => uiStore.toggleFavorite(activeTrackId)}
              title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
              aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
            >
              <Heart
                className="h-4 w-4"
                style={
                  isFavorite ? { color: activeBarAccentHex, fill: activeBarAccentHex } : undefined
                }
              />
            </button>
          </div>

          {/* CENTER ZONE: Optically Centered Transport + Conventional Timeline */}
          <div className="mx-auto flex w-full max-w-[540px] flex-col items-center gap-1.5">
            <NveSharedControls
              density="full"
              includeUtilities={false}
              hasTrack={Boolean(localTrack)}
              isPlaying={hasPlayIntent}
              shuffleEnabled={ui.shuffle}
              repeatMode={ui.repeat}
              autoNextEnabled={ui.autoNext}
              remainingReplays={playback.remainingReplays ?? 0}
              accentHex={activeBarAccentHex}
              accentGlowRgb={palette.glowRgb}
              primaryButtonBg="var(--np-text-primary)"
              primaryButtonFg="var(--np-bg)"
              testIdPrefix="now-playing-shared"
            />

            {activeWaveformVisible && (
              <LiveNowPlayingProgressBar
                variant="standard"
                hasTrack={Boolean(localTrack)}
                trackId={activeTrackId}
                modifiedAtMs={localTrack?.modified_at_ms}
                fileSizeBytes={localTrack?.file_size_bytes}
                isRemoteTrack={Boolean(activeTrackId && isRemoteTrackId(activeTrackId))}
                durationSec={activeDurationSec}
                accentColor={activeBarAccentHex}
                isLight={isLight}
                isFocusMode={isFocusMode}
                shouldSnapResume={shouldSnapResume}
              />
            )}
          </div>

          {/* RIGHT ZONE: Playback Utilities */}
          <div className="flex min-w-0 items-center justify-end gap-1.5">
            <QuickEqPopover accentHex={activeBarAccentHex} accentGlowRgb={palette.glowRgb} />
            <PlaybackTransitionControl
              accentHex={activeBarAccentHex}
              accentGlowRgb={palette.glowRgb}
            />
            <button
              type="button"
              data-testid="bar-spectrum-toggle"
              aria-pressed={stdPrefs.spectrumVisible}
              onClick={() => {
                uiStore.updatePreferences(
                  { nvePreferences: updateModeNvePreferences(nvePrefs, 'standard', { spectrumVisible: !stdPrefs.spectrumVisible }) },
                  { debounceIpc: true },
                );
              }}
              title={stdPrefs.spectrumVisible ? 'Ẩn phổ âm thanh' : 'Hiện phổ âm thanh'}
              aria-label={stdPrefs.spectrumVisible ? 'Ẩn phổ âm thanh' : 'Hiện phổ âm thanh'}
              style={stdPrefs.spectrumVisible ? { color: activeBarAccentHex } : undefined}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
            >
              <Activity className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="bar-queue-toggle"
              aria-expanded={isQueuePopoverOpen}
              onClick={toggleQueueFromButton}
              title="Hàng đợi phát nhạc"
              aria-label="Mở hàng đợi phát nhạc"
              style={isQueuePopoverOpen ? { color: activeBarAccentHex } : undefined}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
            >
              <ListMusic className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => uiStore.toggleMute()}
                title={volumeVisual.isMuted ? 'Bật âm lượng' : 'Tắt tiếng'}
                aria-label={volumeVisual.isMuted ? 'Bật âm lượng' : 'Tắt tiếng'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
              >
                {volumeVisual.isMuted ? (
                  <VolumeX className="h-4 w-4 text-[var(--np-text-muted)]" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              <div
                className="relative flex h-6 w-[82px] items-center"
                onMouseEnter={() => setIsVolumeHovered(true)}
                onMouseLeave={() => setIsVolumeHovered(false)}
              >
                {showVolumeTooltip && (
                  <div
                    role="tooltip"
                    className="font-mono-tabular pointer-events-none absolute bottom-full mb-2 -translate-x-1/2 rounded-md border border-[var(--border-glass)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-[var(--text-primary)] shadow-lg"
                    style={{ left: volumeVisual.thumbCenterLeftCss }}
                  >
                    {volumeVisual.tooltipLabel}
                  </div>
                )}

                <div className="pointer-events-none h-[4px] w-full overflow-hidden rounded-full bg-[var(--volume-track-empty)]">
                  <div
                    data-testid="now-playing-volume-fill"
                    className="h-full rounded-full"
                    style={{
                      width: volumeVisual.fillWidthCss,
                      backgroundColor: activeBarAccentHex,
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
                  aria-label="Điều chỉnh âm lượng"
                  style={{ '--volume-accent-rgb': palette.glowRgb } as CSSProperties}
                  className="lp-volume-range absolute inset-0 h-full w-full"
                />
              </div>
            </div>

            <button
              type="button"
              data-testid="bar-fullscreen-toggle"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
              aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--np-text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </footer>
      )}

      {/* Offline Add/Edit Lyrics Modal (rendered on top-most global modal portal) */}
      {isLyricsModalOpen && (
        <OverlayPortal layer="modal">
          <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Chỉnh sửa lời bài hát"
              data-testid="lyrics-editor-modal"
              className="lp-glass-pill w-full max-w-[560px] rounded-[24px] p-6"
            >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
                  Lời bài hát cục bộ
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {activeTitle} — {activeArtist}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLyricsModalOpen(false)}
                aria-label="Đóng"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 flex items-center gap-2">
              <button
                type="button"
                data-testid="lyrics-format-lrc"
                onClick={() => setLyricsDraftFormat('lrc')}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                  lyricsDraftFormat === 'lrc'
                    ? 'bg-[var(--text-primary)] text-[var(--bg-deep)]'
                    : 'lp-btn-ghost'
                }`}
              >
                LRC đồng bộ thời gian
              </button>
              <button
                type="button"
                data-testid="lyrics-format-txt"
                onClick={() => setLyricsDraftFormat('txt')}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                  lyricsDraftFormat === 'txt'
                    ? 'bg-[var(--text-primary)] text-[var(--bg-deep)]'
                    : 'lp-btn-ghost'
                }`}
              >
                Văn bản tĩnh (TXT)
              </button>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
              {lyricsDraftFormat === 'lrc'
                ? 'Hỗ trợ [mm:ss.xx], nhiều dòng cùng timestamp (song ngữ Trung/Nhật/Hàn/Việt/Anh) và [offset:±ms].'
                : 'Văn bản tĩnh hiển thị nguyên văn xuống dòng, hỗ trợ đầy đủ Unicode CJK & tiếng Việt.'}
            </p>

            <textarea
              data-testid="lyrics-editor-textarea"
              value={lyricsDraft}
              onChange={(e) => setLyricsDraft(e.target.value)}
              rows={9}
              placeholder={
                lyricsDraftFormat === 'lrc'
                  ? '[00:05.00] 静かな夜に...\n[00:05.00] Trong đêm tĩnh lặng...'
                  : 'Nhập hoặc dán lời bài hát tại đây...'
              }
              className="lp-surface-input lp-lyrics-text mt-3 w-full resize-none rounded-2xl p-3.5 text-[13.5px] focus:outline-none"
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <CustomSelect
                  data-testid="lyrics-encoding-select"
                  ariaLabel="Bảng mã file lời bài hát"
                  value={lyricsImportEncoding}
                  align="start"
                  onChange={(next) => setLyricsImportEncoding(next as LyricsEncodingOption)}
                  className="h-9 rounded-full text-[11.5px]"
                  options={[
                    { value: 'auto', label: 'Tự động nhận diện' },
                    ...getSupportedLyricsEncodings().map((enc) => ({
                      value: enc,
                      label: enc.toUpperCase(),
                    })),
                  ]}
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsLyricsModalOpen(false);
                    void handleImportLyricsFile(lyricsImportEncoding);
                  }}
                  className="lp-btn-ghost flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-[var(--text-primary)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Nhập file...
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsLyricsModalOpen(false)}
                  className="lp-btn-ghost rounded-full px-4 py-2 text-[12.5px] font-medium"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  data-testid="lyrics-editor-save"
                  onClick={() => void handleSaveLyricsModal()}
                  className="rounded-full bg-[var(--text-primary)] px-5 py-2 text-[12.5px] font-semibold text-[var(--bg-deep)] hover:opacity-90"
                >
                  Lưu lời bài hát
                </button>
              </div>
            </div>
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* In-App Metadata Override Modal */}
      <TrackMetadataModal
        target={metadataEditTarget}
        isSaving={isSavingMeta}
        onClose={() => setIsMetadataModalOpen(false)}
        onSave={handleSaveMetadata}
        onRestoreOriginal={handleRestoreMetadata}
        onImportCustomArtwork={async (id) => {
          const res = await libraryStore.importCustomArtwork(id);
          if (!res.canceled && res.error) {
            uiStore.showToast(resultErrorFallback(res.error));
          } else if (!res.canceled) {
            uiStore.showToast('Đã cập nhật ảnh bìa bài hát');
          }
        }}
        onRemoveCustomArtwork={async (id) => {
          const res = await libraryStore.removeCustomArtwork(id);
          if (res.error) {
            uiStore.showToast(res.error);
          } else {
            uiStore.showToast('Đã khôi phục ảnh bìa gốc');
          }
        }}
      />

      {trackMoments.enabled && isMomentsSheetOpen && (
        <LiveMomentsSheet
          open={isMomentsSheetOpen}
          trackTitle={activeTitle}
          trackArtist={activeArtist}
          artworkUrl={activeCoverUrl}
          accentHex={adaptiveTheme.focusAccentHex}
          moments={trackMoments.moments}
          onClose={() => setIsMomentsSheetOpen(false)}
          onSaveCurrentMoment={(ms, label) => {
            void trackMoments.saveMoment(ms, label).then(() => {
              uiStore.showToast('Đã lưu Moment');
            });
          }}
          onJumpToMoment={(m) => {
            uiStore.seek(m.timestampMs / 1000);
            setIsMomentsSheetOpen(false);
          }}
          onRenameMoment={(id, nextLabel) => void trackMoments.renameMoment(id, nextLabel)}
          onDeleteMoment={(id) => void trackMoments.deleteMoment(id)}
        />
      )}
    </div>
  );
}

function resultErrorFallback(err: string): string {
  return err || 'Không thể cập nhật ảnh bìa';
}

function LiveMomentsSheet(
  props: Omit<ComponentProps<typeof MomentsSheet>, 'currentTimeMs' | 'onSaveCurrentMoment'> & {
    onSaveCurrentMoment: (timestampMs: number, label: string) => void;
  },
) {
  const sec = usePlaybackTimeSeconds();
  const currentTimeMs = Math.round((sec || 0) * 1000);
  return (
    <MomentsSheet
      {...props}
      currentTimeMs={currentTimeMs}
      onSaveCurrentMoment={(label) => props.onSaveCurrentMoment(currentTimeMs, label)}
    />
  );
}
