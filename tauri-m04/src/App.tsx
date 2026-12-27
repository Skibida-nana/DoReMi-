import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Disc3,
  FolderOpen,
  Library,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  Orbit,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  Repeat,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../../src/renderer/src/assets/default-artwork';
import { NotSymbol, NotWordmark } from '../../src/renderer/src/assets/brand/NotBrandMark';
import { AudioSpectrumAnalyzerModal } from '../../src/renderer/src/components/AudioSpectrumAnalyzerModal';
import { FocusMinimalLyrics } from '../../src/renderer/src/components/FocusMinimalLyrics';
import { HybridWaveformSeekBar } from '../../src/renderer/src/components/HybridWaveformSeekBar';
import { NveSpectrumCanvas } from '../../src/renderer/src/components/NveSpectrumCanvas';
import { OrbitalMinimalLyrics } from '../../src/renderer/src/components/OrbitalMinimalLyrics';
import { VinylTurntable } from '../../src/renderer/src/components/VinylTurntable';
import {
  computeFocusRadialLayout,
  computeOrbitalLyricsRegionLayout,
  computeUnifiedVinylPlacement,
} from '../../src/renderer/src/utils/focus-radial-layout';
import { findActiveLyricGroupIndex } from '../../src/shared/utils/lyrics-parser';
import { M03QuickEqPopover } from './components/M03QuickEqPopover';
import { M04EditorialGallery, type EditorialCardItem } from './components/M04EditorialGallery';
import { M04LibraryView, type LibrarySubTab } from './components/M04LibraryView';
import { M03_SAMPLE_LYRIC_GROUPS } from './fixtures/m03-qa-catalog';
import { updateTauriTelemetryState } from './api/tauri-player-store-shim';
import { notTauriApi } from './api/tauri-adapter';
import type {
  AudioEndpointInfo,
  EqPresetDefinition,
  FeatureDomainStatusDto,
  LibrarySummaryDto,
  PlaybackSnapshot,
  PlaylistDto,
  QueueStateDto,
  ReferenceDecodeReport,
  RepeatMode,
  ShellInfoDto,
  TelemetryFrame,
} from './api/contracts';

type MainRoute = 'home' | 'library' | 'now-playing' | 'lab';
type DisplayMode = 'standard' | 'focus' | 'orbital';

function formatTime(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function baseName(p: string | null): string {
  if (!p) return 'Chưa chọn bài hát';
  const parts = p.split(/[\\/]/);
  return (parts[parts.length - 1] || p).replace(/\.[^.]+$/, '');
}

export function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const [route, setRoute] = useState<MainRoute>(
    (initialParams.get('route') as MainRoute) || 'home',
  );
  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    (initialParams.get('mode') as DisplayMode) || 'standard',
  );
  const [orbitalLyricsOpen, setOrbitalLyricsOpen] = useState<boolean>(
    initialParams.get('lyrics') === 'open',
  );
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(
    initialParams.get('theme') === 'light' ? 'light' : 'dark',
  );
  const [followSystemTheme, setFollowSystemTheme] = useState(false);

  const [shell, setShell] = useState<ShellInfoDto | null>(null);
  const [devices, setDevices] = useState<AudioEndpointInfo[]>([]);
  const [fixtures, setFixtures] = useState<string[]>([]);
  const [presets, setPresets] = useState<EqPresetDefinition[]>([]);
  const [domains, setDomains] = useState<FeatureDomainStatusDto[]>([]);
  const [snap, setSnap] = useState<PlaybackSnapshot | null>(null);
  const [queueState, setQueueState] = useState<QueueStateDto | null>(null);
  const [summary, setSummary] = useState<LibrarySummaryDto | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistDto[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryFrame | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [refReport, setRefReport] = useState<ReferenceDecodeReport | null>(null);
  const [showSignalPath, setShowSignalPath] = useState(false);
  const [showAnalyzer, setShowAnalyzer] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));

  const lastGenRef = useRef<number>(0);
  const reqIdRef = useRef<number>(1);
  const sessionSeqRef = useRef<number>(1);
  const accentHex = '#8B5CF6';
  const glowRgb = '139, 92, 246';

  const refreshLibraryData = useCallback(async () => {
    const [sum, pls, favs] = await Promise.all([
      notTauriApi.getLibrarySummary(),
      notTauriApi.listPlaylists(),
      notTauriApi.listFavorites(),
    ]);
    setSummary(sum);
    setPlaylists(pls);
    setFavoriteIds(favs);
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'light') {
      root.classList.remove('dark');
      root.dataset.theme = 'light';
    } else {
      root.classList.add('dark');
      root.dataset.theme = 'dark';
    }
  }, [themeMode]);

  useEffect(() => {
    if (!followSystemTheme) return;
    void notTauriApi.getSystemAppearance().then((app) => setThemeMode(app.theme));
  }, [followSystemTheme]);

  useEffect(() => {
    let disposed = false;
    let cleanupTelemetry: (() => Promise<void>) | null = null;
    const unlisteners: (() => void)[] = [];
    const register = (fn: () => void) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    };

    (async () => {
      try {
        const [sh, devs, s, q, eqPresets, doms, prefs, sess] = await Promise.all([
          notTauriApi.getShellInfo(),
          notTauriApi.listDevices(),
          notTauriApi.getPlaybackSnapshot(),
          notTauriApi.getQueueState(),
          notTauriApi.listEqPresets(),
          notTauriApi.getFeatureDomainStatus(),
          notTauriApi.getShellPreferences(),
          notTauriApi.loadSession(),
        ]);
        if (disposed) return;
        setShell(sh);
        setDevices(devs);
        setSnap(s);
        setQueueState(q);
        setPresets(eqPresets);
        setDomains(doms);
        if (sess.status === 'ok') {
          sessionSeqRef.current = sess.snapshot.sequence;
        }
        if (!initialParams.get('theme')) {
          setFollowSystemTheme(prefs.themeFollowSystem);
          if (!prefs.themeFollowSystem) setThemeMode(prefs.themeMode);
        }

        await refreshLibraryData();

        let files: string[] = [];
        try {
          files = await notTauriApi.listFixtureFiles();
          if (!disposed) setFixtures(files);
        } catch {}

        const extFiles = await notTauriApi.consumeExternalFiles();
        if (extFiles.length > 0 && !disposed) {
          const loaded = await notTauriApi.loadQueue(extFiles, 0, true);
          setSnap(loaded);
          setRoute('now-playing');
        } else if (initialParams.get('autoplay') === '1' && files.length > 0 && !disposed) {
          const valid = files.filter((f) => !baseName(f).startsWith('neg-'));
          if (valid.length > 0) {
            setSnap(await notTauriApi.loadQueue(valid, 0, true));
          }
        }

        cleanupTelemetry = await notTauriApi.subscribeTelemetry((frame) => {
          if (!disposed && frame.generation >= lastGenRef.current) setTelemetry(frame);
        });
        if (disposed) {
          await cleanupTelemetry();
          return;
        }

        register(
          await notTauriApi.onPlaybackEvent((ev) => {
            if (ev.type === 'stateChanged' && ev.snapshot.generation >= lastGenRef.current) {
              lastGenRef.current = ev.snapshot.generation;
              setSnap(ev.snapshot);
            } else if (ev.type === 'deviceChanged') {
              setDevices(ev.devices);
            } else if (ev.type === 'error') {
              setStatusMsg(`Lỗi âm thanh [${ev.error.code}]: ${ev.error.message}`);
            }
          }),
        );
        register(
          await notTauriApi.onQueueState((nextQ) => {
            setQueueState(nextQ);
          }),
        );
        register(
          await notTauriApi.onExternalFiles(async (paths) => {
            if (paths.length > 0) {
              setSnap(await notTauriApi.loadQueue(paths, 0, true));
              setRoute('now-playing');
            }
          }),
        );
      } catch (err) {
        setStatusMsg(`Lỗi khởi tạo: ${String(err)}`);
      }
    })();

    return () => {
      disposed = true;
      unlisteners.forEach((u) => u());
      if (cleanupTelemetry) void cleanupTelemetry();
    };
  }, [initialParams, refreshLibraryData]);

  const isPlaying = snap?.state === 'playing';
  const positionSeconds = telemetry?.positionSeconds ?? snap?.positionSeconds ?? 0;
  const durationSeconds = telemetry?.durationSeconds ?? snap?.durationSeconds ?? 0;
  const progressPct =
    durationSeconds > 0 ? Math.max(0, Math.min(100, (positionSeconds / durationSeconds) * 100)) : 0;

  useEffect(() => {
    updateTauriTelemetryState(telemetry, positionSeconds, isPlaying, snap?.pureAudio ?? false);
  }, [isPlaying, positionSeconds, snap?.pureAudio, telemetry]);

  useEffect(() => {
    let active = true;
    setWaveform([]);
    if (!snap?.trackPath) return;
    void notTauriApi
      .getWaveformPeaks(snap.trackPath, 256)
      .then((bins) => {
        if (active) setWaveform(bins);
      })
      .catch(() => {
        if (active) setWaveform([]);
      });
    return () => {
      active = false;
    };
  }, [snap?.generation, snap?.trackPath]);

  // Coalesced session save every 10s when queue has a track
  useEffect(() => {
    if (!queueState?.current) return;
    const timer = setInterval(() => {
      sessionSeqRef.current += 1;
      void notTauriApi.saveSession({
        version: 1,
        sequence: sessionSeqRef.current,
        savedAtMs: Date.now(),
        positionSeconds,
        durationSeconds,
        volume: snap?.volume ?? 0.85,
        muted: snap?.muted ?? false,
        queue: queueState,
      });
    }, 10_000);
    return () => clearInterval(timer);
  }, [durationSeconds, positionSeconds, queueState, snap?.muted, snap?.volume]);

  const nextReqId = () => {
    reqIdRef.current += 1;
    return reqIdRef.current;
  };

  const handleTogglePlay = useCallback(async () => {
    if (!snap) return;
    try {
      if (snap.state === 'playing') {
        setSnap(await notTauriApi.transport('pause', nextReqId()));
      } else if (snap.state === 'paused') {
        setSnap(await notTauriApi.transport('resume', nextReqId()));
      } else if (snap.queue.length > 0) {
        setSnap(await notTauriApi.transport('play', nextReqId()));
      } else {
        const valid = fixtures.filter((f) => !baseName(f).startsWith('neg-'));
        if (valid.length > 0) {
          setSnap(await notTauriApi.loadQueue(valid, 0, true));
        }
      }
    } catch (e) {
      setStatusMsg(String(e));
    }
  }, [fixtures, snap]);

  const handleNext = useCallback(async () => {
    if (queueState?.current) {
      setQueueState(await notTauriApi.queueNext());
    } else {
      setSnap(await notTauriApi.transport('next', nextReqId()));
    }
  }, [queueState?.current]);

  const handlePrevious = useCallback(async () => {
    if (queueState?.current) {
      setQueueState(await notTauriApi.queuePrevious());
    } else {
      setSnap(await notTauriApi.transport('previous', nextReqId()));
    }
  }, [queueState?.current]);

  const handleSeek = useCallback(async (sec: number) => {
    try {
      setSnap(await notTauriApi.transport('seek', nextReqId(), sec));
    } catch (e) {
      setStatusMsg(String(e));
    }
  }, []);

  const handlePlayLibraryContext = useCallback(
    async (contextId: string, kind: string, label: string, trackIds: string[], startIndex: number) => {
      try {
        const q = await notTauriApi.playQueueContext({ contextId, kind, label }, trackIds, startIndex, true);
        setQueueState(q);
        setRoute('now-playing');
      } catch (e) {
        setStatusMsg(String(e));
      }
    },
    [],
  );

  const handlePlayGalleryCard = useCallback(
    async (card: EditorialCardItem) => {
      if (card.trackIds.length > 0) {
        await handlePlayLibraryContext(
          card.playlistId ? `playlist:${card.playlistId}` : card.id,
          card.playlistId ? 'playlist' : 'custom',
          card.name,
          card.trackIds,
          0,
        );
      } else {
        setRoute('library');
      }
    },
    [handlePlayLibraryContext],
  );

  const placement = useMemo(
    () =>
      computeUnifiedVinylPlacement({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        isFocusMode: displayMode === 'focus',
        mode: displayMode,
        isOrbitalLyricsOpen: orbitalLyricsOpen,
      }),
    [displayMode, orbitalLyricsOpen, viewport.height, viewport.width],
  );

  const focusRadial = useMemo(
    () =>
      computeFocusRadialLayout({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        placement,
        hasLyrics: true,
        reserveSpectrumClearance: true,
      }),
    [placement, viewport.height, viewport.width],
  );

  const orbitalRegion = useMemo(
    () =>
      computeOrbitalLyricsRegionLayout({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        placement,
      }),
    [placement, viewport.height, viewport.width],
  );

  const activeLyricIndex = useMemo(
    () => findActiveLyricGroupIndex(M03_SAMPLE_LYRIC_GROUPS, positionSeconds),
    [positionSeconds],
  );

  useEffect(() => {
    if (initialParams.get('smoke') !== '1') return;
    const t = setTimeout(() => {
      const vinylMountCount = document.querySelectorAll('[data-testid="vinyl-turntable-stage"]').length;
      const galleryCards = document.querySelectorAll('[data-testid^="editorial-card-"]').length;
      void notTauriApi.reportRenderReady({
        route,
        displayMode,
        themeMode,
        viewport,
        vinylMountCount,
        galleryCards,
        libraryTracks: summary?.totalTracks ?? 0,
        electronPresent: false,
      });
    }, 400);
    return () => clearTimeout(t);
  }, [displayMode, initialParams, route, summary?.totalTracks, themeMode, viewport]);

  const isLight = themeMode === 'light';
  const trackTitle = queueState?.current?.title ?? snap?.currentItem?.title ?? baseName(snap?.trackPath ?? null);
  const trackArtist =
    queueState?.current?.artist ??
    (snap?.trackInfo
      ? `${snap.trackInfo.codec.toUpperCase()} · ${(snap.trackInfo.sampleRateHz / 1000).toFixed(1)} kHz · ${snap.trackInfo.validBits}-bit`
      : 'NỐT 2.0 Rust Audio Engine');

  return (
    <div
      data-testid="m04-app-root"
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)] select-none"
    >
      {/* Top Shell Header */}
      <header
        className={`relative z-40 flex h-11 shrink-0 items-center justify-between px-4 transition-colors ${
          route === 'now-playing' && displayMode === 'focus'
            ? 'border-b border-transparent bg-transparent'
            : 'border-b border-[var(--border-subtle)] bg-[var(--surface-glass-strong)] backdrop-blur-xl'
        }`}
      >
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="flex items-center gap-2 text-[var(--text-primary)]"
            aria-label="NỐT 2.0 Trang chủ"
          >
            <NotWordmark height={20} />
            <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)]">
              M04 LIBRARY
            </span>
          </button>

          <nav className="flex items-center gap-1 rounded-full bg-[var(--control-segment-track)] p-0.5 text-xs">
            {(
              [
                ['home', 'Trang chủ'],
                ['library', 'Thư viện'],
                ['now-playing', 'Đang phát'],
                ['lab', 'Audio Lab & QA'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`nav-${id}`}
                onClick={() => setRoute(id)}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  route === id
                    ? 'bg-[var(--user-accent)] text-white shadow'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFollowSystemTheme(false);
              setThemeMode((t) => (t === 'dark' ? 'light' : 'dark'));
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setFollowSystemTheme((v) => !v)}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium ${
              followSystemTheme
                ? 'bg-[var(--user-accent)]/20 text-[var(--user-accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Monitor className="h-3 w-3" />
            <span>OS</span>
          </button>
          <button
            type="button"
            onClick={() => void notTauriApi.miniPlayerOpen('standard', true)}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
            <span>Mini</span>
          </button>
          <button
            type="button"
            onClick={() => void notTauriApi.windowAction('minimize')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void notTauriApi.windowAction('toggleFullscreen')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        {route === 'home' && (
          <M04EditorialGallery
            themeMode={themeMode}
            playlists={playlists}
            summary={summary}
            favoriteIds={favoriteIds}
            onPlayCard={handlePlayGalleryCard}
            onOpenLibrary={() => setRoute('library')}
          />
        )}

        {route === 'library' && (
          <M04LibraryView
            initialSubTab={(initialParams.get('subtab') as LibrarySubTab) || 'songs'}
            initialSearch={initialParams.get('search') || ''}
            summary={summary}
            playlists={playlists}
            favoriteIds={favoriteIds}
            onRefreshAll={refreshLibraryData}
            onPlayContext={handlePlayLibraryContext}
            onPlayNext={async (id) => {
              setQueueState(await notTauriApi.enqueuePlayNext(id));
            }}
            onAddToQueue={async (id) => {
              setQueueState(await notTauriApi.enqueueManual(id));
            }}
          />
        )}

        {route === 'now-playing' && (
          <div data-testid="now-playing-stage" data-mode={displayMode} className="relative h-full w-full overflow-hidden">
            <div className="absolute right-5 top-4 z-40 flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass-strong)] p-1 backdrop-blur-xl">
                {(
                  [
                    ['standard', 'Standard', Disc3],
                    ['focus', 'Focus Vinyl', Sparkles],
                    ['orbital', 'Orbital', Orbit],
                  ] as const
                ).map(([m, label, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDisplayMode(m)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                      displayMode === m
                        ? 'bg-[var(--user-accent)] text-white shadow'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              {displayMode === 'orbital' && (
                <button
                  type="button"
                  onClick={() => setOrbitalLyricsOpen((v) => !v)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-xl transition ${
                    orbitalLyricsOpen
                      ? 'border-[var(--user-accent)] bg-[var(--user-accent)]/20 text-[var(--user-accent)]'
                      : 'border-[var(--border-glass)] bg-[var(--surface-glass-strong)] text-[var(--text-secondary)]'
                  }`}
                >
                  Lời bài hát
                </button>
              )}
            </div>

            {displayMode === 'focus' && (
              <NveSpectrumCanvas
                variant="arc"
                styleMode="bars"
                visible
                isPlaying={isPlaying}
                spectrumEnabled
                pureAudioRequested={snap?.pureAudio ?? false}
                isHidden={false}
                reducedMotion={false}
                qualityPreset="balanced"
                intensity={1}
                accentColor={accentHex}
                glowRgb={glowRgb}
                centerX={placement.centerX}
                centerY={placement.centerY}
                radiusPx={placement.discRadiusPx}
                className="pointer-events-none fixed inset-0 z-10 h-full w-full"
                testId="focus-arc-spectrum"
              />
            )}

            {displayMode === 'orbital' && (
              <>
                <NveSpectrumCanvas
                  variant="orbital"
                  styleMode="bars"
                  visible
                  isPlaying={isPlaying}
                  spectrumEnabled
                  pureAudioRequested={snap?.pureAudio ?? false}
                  isHidden={false}
                  reducedMotion={false}
                  qualityPreset="balanced"
                  intensity={1}
                  accentColor={accentHex}
                  glowRgb={glowRgb}
                  centerX={placement.centerX}
                  centerY={placement.centerY}
                  radiusPx={Math.round(placement.targetSizePx * 0.42)}
                  className="pointer-events-none fixed inset-0 z-10 h-full w-full"
                  testId="orbital-360-spectrum"
                />
                <NveSpectrumCanvas
                  variant="orbital-horizontal"
                  styleMode="bars"
                  visible
                  isPlaying={isPlaying}
                  spectrumEnabled
                  pureAudioRequested={snap?.pureAudio ?? false}
                  isHidden={false}
                  reducedMotion={false}
                  qualityPreset="balanced"
                  intensity={1}
                  accentColor={accentHex}
                  glowRgb={glowRgb}
                  centerX={placement.centerX}
                  centerY={placement.centerY}
                  radiusPx={Math.round(placement.targetSizePx * 0.42)}
                  className="pointer-events-none fixed inset-0 z-10 h-full w-full"
                  testId="orbital-horizontal-spectrum"
                />
              </>
            )}

            <div
              data-testid="vinyl-turntable-stage"
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                width: `${placement.baseSizePx}px`,
                height: `${placement.baseSizePx}px`,
                transformOrigin: 'top left',
                transform: `translate3d(${placement.translateX}px, ${placement.translateY}px, 0) scale(${placement.scale})`,
                transition: 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)',
                zIndex: 20,
              }}
            >
              <VinylTurntable
                coverUrl={DEFAULT_DOREMI_ARTWORK_URL}
                albumTitle={trackTitle}
                accentColor={accentHex}
                glowRgb={glowRgb}
                isPlaying={isPlaying}
                sizePx={placement.baseSizePx}
                themeMode={themeMode}
                showProgressRing={displayMode !== 'orbital'}
                progressPresentation={displayMode === 'focus' ? 'arc' : 'circle'}
                progressPct={progressPct}
                currentTimeSec={positionSeconds}
                durationSec={durationSeconds}
                stageScale={placement.scale}
                focusArcRadiusPx={placement.focusArcRadiusPx}
                focusArcViewportCenter={{ x: placement.centerX, y: placement.centerY }}
                viewportHeight={viewport.height}
                seekResetKey={`${snap?.generation ?? 0}-${displayMode}`}
                onSeek={(sec) => void handleSeek(sec)}
              />
            </div>

            {displayMode === 'standard' && (
              <div className="relative z-30 flex h-full w-full items-center justify-between px-6 pb-8 pt-6">
                {placement.hasThreeZoneDesktop && (
                  <aside
                    style={{ width: `${placement.standardZones.leftQueueWidth}px` }}
                    className="flex h-full max-h-[620px] flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-4 backdrop-blur-xl"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Rust Queue Authority
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {queueState?.context?.label ?? `${fixtures.length} QA fixture`} · {queueState?.upcoming.length ?? 0} tiếp theo
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Shuffle"
                          onClick={() =>
                            void notTauriApi
                              .setQueueShuffle(!(queueState?.shuffle ?? false))
                              .then(setQueueState)
                          }
                          className={`rounded-full p-1.5 ${
                            queueState?.shuffle ? 'bg-[var(--user-accent)] text-white' : 'hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Xóa hàng đợi"
                          onClick={() => void notTauriApi.clearUpcoming().then(setQueueState)}
                          className="rounded-full p-1.5 hover:bg-[var(--surface-hover)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoute('library')}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-1 text-[10px] font-medium hover:bg-[var(--surface-hover)]"
                        >
                          <Library className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
                      {queueState?.current ? (
                        <>
                          <div className="rounded-xl bg-[var(--user-accent)]/20 px-3 py-2 text-xs font-semibold text-[var(--user-accent)]">
                            <p className="truncate">{queueState.current.title}</p>
                            <p className="truncate text-[10px] opacity-80">{queueState.current.artist}</p>
                          </div>
                          {queueState.upcoming.map((entry) => (
                            <div
                              key={entry.queueEntryId}
                              className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate">{entry.title}</p>
                                <p className="truncate text-[10px] text-[var(--text-muted)]">
                                  {entry.artist} · {entry.origin}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void notTauriApi.removeUpcoming(entry.queueEntryId).then(setQueueState)
                                }
                                className="ml-1 text-[10px] text-[var(--text-muted)] hover:text-rose-400"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </>
                      ) : (
                        fixtures.map((f, idx) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => void notTauriApi.loadQueue(fixtures, idx, true).then(setSnap)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                              snap?.trackPath === f
                                ? 'bg-[var(--user-accent)]/20 font-semibold text-[var(--user-accent)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <span className="truncate">{baseName(f)}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </aside>
                )}

                <div className="flex-1" />

                <section
                  style={{ width: `${placement.standardZones.rightInfoWidth}px` }}
                  className="flex flex-col gap-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-6 backdrop-blur-xl"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--user-accent)]">
                      {snap?.signalPath?.outputStage.actualMode.toUpperCase() ?? 'WASAPI'} ·{' '}
                      {snap?.pureAudio ? 'PURE AUDIO' : 'DSP ACTIVE'}
                    </p>
                    <h1 className="mt-1 truncate text-2xl font-bold tracking-tight">{trackTitle}</h1>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{trackArtist}</p>
                  </div>

                  <HybridWaveformSeekBar
                    trackId={snap?.trackPath ?? 'none'}
                    isRemoteTrack={false}
                    hasTrack={Boolean(snap?.trackPath)}
                    duration={durationSeconds}
                    accentColor={accentHex}
                    isPlaying={isPlaying}
                    spectrumEnabled
                    pureAudioRequested={snap?.pureAudio ?? false}
                    reducedMotion={false}
                    isLight={isLight}
                    precomputedBars={waveform.length > 0 ? waveform : null}
                    externalCurrentTimeSec={positionSeconds}
                    onSeek={(sec) => void handleSeek(sec)}
                  />

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePrevious()}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                      >
                        <SkipBack className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePlay()}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--user-accent)] text-white shadow-lg"
                      >
                        {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleNext()}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                      >
                        <SkipForward className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <M03QuickEqPopover
                        dspState={snap?.dspState}
                        presets={presets}
                        accentHex={accentHex}
                        onToggleEnabled={(en) => void notTauriApi.setEqEnabled(en).then(setSnap)}
                        onSwitchSlot={(slot) => void notTauriApi.setEqSlot(slot).then(setSnap)}
                        onApplyPreset={(id) => void notTauriApi.applyEqPreset(id).then(setSnap)}
                        onOpenAudioLab={() => setRoute('lab')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignalPath((v) => !v)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--np-divider)] px-2.5 text-[11px] font-semibold text-[var(--np-text-secondary)] hover:bg-[var(--surface-hover)]"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Signal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAnalyzer(true)}
                        disabled={!snap?.trackPath}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--np-divider)] px-2.5 text-[11px] font-semibold text-[var(--np-text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                      >
                        <Waves className="h-3.5 w-3.5" />
                        <span>ACRA</span>
                      </button>
                    </div>
                  </div>

                  {showSignalPath && snap?.signalPath && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[11px]">
                      <p className="font-semibold">{snap.signalPath.summaryLabel}</p>
                      <p className="mt-1 text-[var(--text-muted)]">
                        Hardware bit-perfect: {String(snap.signalPath.hardwareBitPerfectVerified)}
                      </p>
                    </div>
                  )}
                </section>
              </div>
            )}

            {displayMode === 'focus' && (
              <div className="pointer-events-none fixed inset-0 z-30">
                <div
                  className="pointer-events-auto fixed"
                  style={{
                    left: `${focusRadial.groupATrackIdentity.leftPx}px`,
                    top: `${focusRadial.groupATrackIdentity.topPx}px`,
                    maxWidth: `${focusRadial.groupATrackIdentity.maxWidthPx}px`,
                  }}
                >
                  <h1 className="truncate font-bold leading-[1.06] tracking-tight" style={{ fontSize: 'clamp(44px, 4.1vw, 76px)' }}>
                    {trackTitle}
                  </h1>
                  <p
                    className="mt-1 truncate text-[var(--np-text-secondary)]"
                    style={{
                      fontSize: 'clamp(18px, 1.45vw, 26px)',
                      transform: `translateX(${focusRadial.groupATrackIdentity.artistRadialOffsetPx}px)`,
                    }}
                  >
                    {trackArtist}
                  </p>
                </div>

                <div
                  className="pointer-events-auto fixed flex items-center gap-3"
                  style={{
                    left: `${focusRadial.groupBPlaybackInteraction.leftPx}px`,
                    top: `${focusRadial.groupBPlaybackInteraction.topPx}px`,
                    maxWidth: `${focusRadial.groupBPlaybackInteraction.maxWidthPx}px`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void handlePrevious()}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--control-surface)] hover:bg-[var(--control-hover)]"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePlay()}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--user-accent)] text-white shadow-lg"
                  >
                    {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleNext()}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--control-surface)] hover:bg-[var(--control-hover)]"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <span className="ml-2 font-mono text-xs text-[var(--np-text-secondary)]">
                    {formatTime(positionSeconds)} / {formatTime(durationSeconds)}
                  </span>
                </div>

                <div
                  data-testid="focus-group-lyrics"
                  style={{
                    position: 'fixed',
                    left: `${focusRadial.groupCLyrics.baseLeftPx}px`,
                    top: `${focusRadial.groupCLyrics.topPx}px`,
                    width: `${focusRadial.groupCLyrics.maxWidthPx}px`,
                    pointerEvents: 'auto',
                  }}
                >
                  <FocusMinimalLyrics
                    lyricGroups={M03_SAMPLE_LYRIC_GROUPS}
                    activeGroupIndex={activeLyricIndex}
                    trackKey={snap?.trackPath ?? 'm04-focus'}
                    isFocusActive
                    focusRadial={focusRadial}
                    accentColor={accentHex}
                    textPrimary={isLight ? '#121520' : '#F5F6F8'}
                    textSecondary={isLight ? '#4A5268' : '#C8CDD8'}
                    textMuted={isLight ? '#6B7280' : '#949CAB'}
                    buttonBg="var(--control-surface)"
                    buttonFg="var(--text-primary)"
                    buttonBorder="var(--control-border)"
                    transitionMs={320}
                    onSeekToLine={(sec) => void handleSeek(sec)}
                  />
                </div>
              </div>
            )}

            {displayMode === 'orbital' && (
              <>
                {orbitalLyricsOpen && (
                  <div
                    data-testid="orbital-lyrics-panel"
                    className="pointer-events-auto fixed z-30 overflow-hidden"
                    style={{
                      left: `${orbitalRegion.leftPx}px`,
                      top: `${orbitalRegion.topPx}px`,
                      width: `${orbitalRegion.maxWidthPx}px`,
                      height: `${orbitalRegion.maxHeightPx}px`,
                    }}
                  >
                    <OrbitalMinimalLyrics
                      lyricGroups={M03_SAMPLE_LYRIC_GROUPS}
                      activeGroupIndex={activeLyricIndex}
                      trackKey={snap?.trackPath ?? 'm04-orbital'}
                      isLrcLyrics
                      isTxtLyrics={false}
                      isLoadingLyrics={false}
                      resolvedLyrics={{
                        trackId: snap?.trackPath ?? 'm04-orbital',
                        format: 'lrc',
                        source: 'sidecar',
                        rawContent: '',
                        timedLines: [],
                        plainLines: [],
                        hasCustomLyrics: false,
                        sidecarPath: null,
                      }}
                      region={orbitalRegion}
                      accentColor={accentHex}
                      buttonBg="var(--control-surface)"
                      buttonFg="var(--text-primary)"
                      buttonBorder="var(--control-border)"
                      transitionMs={320}
                      onSeekToLine={(sec) => void handleSeek(sec)}
                      onOpenLyricsEditor={() => {}}
                      onImportLyricsFile={() => {}}
                    />
                  </div>
                )}

                <div className="fixed inset-x-0 bottom-6 z-30 flex flex-col items-center gap-2 px-6">
                  <h2 className="max-w-xl truncate text-center text-xl font-bold">{trackTitle}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">{trackArtist}</p>
                  <div className="mt-1 flex items-center gap-3 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass-strong)] px-4 py-1.5 backdrop-blur-xl">
                    <button
                      type="button"
                      onClick={() => void handlePrevious()}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTogglePlay()}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--user-accent)] text-white"
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleNext()}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {formatTime(positionSeconds)} / {formatTime(durationSeconds)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {route === 'lab' && (
          <div className="h-full overflow-y-auto p-6 pb-28">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Radio className="h-4 w-4 text-[var(--user-accent)]" />
                  <span>WASAPI Output & Signal Path</span>
                </h2>
                <div className="mt-3 space-y-3 text-xs">
                  <select
                    value={snap?.selectedDeviceId ?? ''}
                    onChange={(e) =>
                      void notTauriApi
                        .setOutputConfig(
                          snap?.requestedMode ?? 'shared',
                          e.target.value || null,
                          true,
                          snap?.pureAudio ?? false,
                        )
                        .then(setSnap)
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                  >
                    <option value="">Default Windows Audio Endpoint</option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.isDefault ? '(Default)' : ''} — {d.mixSampleRateHz ?? '?'} Hz
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap gap-2">
                    {(['shared', 'exclusive'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          void notTauriApi
                            .setOutputConfig(mode, snap?.selectedDeviceId ?? null, true, snap?.pureAudio ?? false)
                            .then(setSnap)
                        }
                        className={`rounded-full px-3 py-1 font-semibold uppercase ${
                          snap?.requestedMode === mode
                            ? 'bg-[var(--user-accent)] text-white'
                            : 'bg-[var(--control-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        WASAPI {mode}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const order: RepeatMode[] = ['off', 'once', 'twice', 'one', 'all'];
                        const cur = queueState?.repeatMode ?? snap?.repeatMode ?? 'off';
                        const next = order[(order.indexOf(cur) + 1) % order.length];
                        void notTauriApi.setQueueRepeatMode(next).then(setQueueState);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--control-surface)] px-3 py-1 font-semibold"
                    >
                      <Repeat className="h-3 w-3" />
                      <span>Repeat: {queueState?.repeatMode ?? snap?.repeatMode ?? 'off'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--user-accent)]" />
                  <span>DSP · ACRA · PCM Reference</span>
                </h2>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    disabled={!snap?.trackPath}
                    onClick={() => setShowAnalyzer(true)}
                    className="rounded-full bg-[var(--user-accent)] px-3 py-1 font-semibold text-white disabled:opacity-40"
                  >
                    Mở ACRA Spectrum Analyzer
                  </button>
                  <button
                    type="button"
                    disabled={!snap?.trackPath}
                    onClick={async () => {
                      if (!snap?.trackPath) return;
                      setRefReport(await notTauriApi.verifyReferencePcm(snap.trackPath));
                    }}
                    className="rounded-full bg-[var(--control-surface)] px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Verify PCM SHA-256
                  </button>
                </div>
                {refReport && (
                  <pre className="mt-3 overflow-x-auto rounded-xl bg-[var(--bg-elevated)] p-3 font-mono text-[11px]">
                    {JSON.stringify(refReport, null, 2)}
                  </pre>
                )}
              </div>

              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-glass)] p-5 lg:col-span-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Runtime Isolation & Domain Boundaries</span>
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Runtime: {shell?.runtime} · Electron: {String(shell?.electronPresent)} · N-API:{' '}
                  {String(shell?.napiPresent)} · SMTC: {String(shell?.smtcReady)} · Profile:{' '}
                  {shell?.profile.rootDir}
                </p>
                {statusMsg && <p className="mt-2 text-xs text-amber-400">{statusMsg}</p>}
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {domains.map((d) => (
                    <div
                      key={d.domain}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[11px]"
                    >
                      <p className="font-semibold">{d.domain}</p>
                      <p className="text-[var(--user-accent)]">{d.status}</p>
                      <p className="mt-0.5 text-[var(--text-muted)]">{d.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {route !== 'now-playing' && (
        <div
          data-testid="floating-mini-player"
          className="fixed bottom-4 left-1/2 z-40 flex h-[78px] w-[min(94vw,980px)] -translate-x-1/2 items-center gap-4 rounded-full border border-[var(--border-glass)] bg-[var(--surface-floating-player)] px-5 shadow-[var(--pill-shadow)] backdrop-blur-2xl"
        >
          <button
            type="button"
            onClick={() => setRoute('now-playing')}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-elevated)]">
              <NotSymbol size={28} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{trackTitle}</p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">{trackArtist}</p>
            </div>
          </button>

          <div className="hidden w-56 sm:block">
            <HybridWaveformSeekBar
              trackId={snap?.trackPath ?? 'none'}
              isRemoteTrack={false}
              hasTrack={Boolean(snap?.trackPath)}
              duration={durationSeconds}
              accentColor={accentHex}
              isPlaying={isPlaying}
              spectrumEnabled
              pureAudioRequested={snap?.pureAudio ?? false}
              reducedMotion={false}
              isLight={isLight}
              precomputedBars={waveform.length > 0 ? waveform : null}
              externalCurrentTimeSec={positionSeconds}
              onSeek={(sec) => void handleSeek(sec)}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handlePrevious()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleTogglePlay()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--user-accent)] text-white shadow"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleNext()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void notTauriApi.transport('stop', nextReqId())}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                void notTauriApi
                  .setVolume(snap?.volume ?? 0.85, !(snap?.muted ?? false))
                  .then(setSnap)
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
            >
              {snap?.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void notTauriApi.miniPlayerOpen('standard', true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-hover)]"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {showAnalyzer && snap?.trackPath && (
        <AudioSpectrumAnalyzerModal
          track={{
            id: snap.trackPath,
            title: trackTitle,
            artist: trackArtist,
            artworkUrl: null,
            codec: snap.trackInfo?.codec ?? null,
            sampleRateHz: snap.trackInfo?.sampleRateHz ?? null,
            bitDepth: snap.trackInfo?.validBits ?? null,
            fileSizeBytes: null,
          }}
          onClose={() => setShowAnalyzer(false)}
        />
      )}
    </div>
  );
}
