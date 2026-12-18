import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { mountMiniPlayerBridge } from '../player/mini-player-bridge';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { MiniPlayer } from '../components/MiniPlayer';
import { OVERLAY_Z_INDEX, OverlayHostProvider } from '../components/OverlayLayer';
import { Sidebar } from '../components/Sidebar';
import { TopHeader } from '../components/TopHeader';
import { HomePage } from '../pages/HomePage';
import { ConnectPlaybackLifecycle, connectStore } from '../stores/connect-store';
import { cloudStore } from '../stores/cloud-store';
import { libraryStore } from '../stores/library-store';
import { playerActions, usePlaybackCoreState } from '../stores/player-store';
import { uiStore, useUiState } from '../stores/ui-store';
import { updateStore, useUpdateState } from '../stores/update-store';
import { WhatsNewModal } from '../features/updates/WhatsNewModal';
import {
  getCachedAdaptiveArtworkTheme,
  resolveAdaptiveArtworkTheme,
} from '../utils/adaptive-artwork';
import { useForegroundResumeState, useUiAnimationPolicy } from '../utils/animation-policy';
import { resolveGlobalAppShortcut } from '../utils/keyboard-shortcuts';
import {
  DEFAULT_BACKGROUND_BLUR_PX,
  DEFAULT_BACKGROUND_OVERLAY_OPACITY,
  DEFAULT_SURFACE_OPACITY,
  clampBackgroundBlurPx,
  clampBackgroundOverlayOpacity,
  clampSurfaceOpacity,
} from '../../../shared/utils/appearance-presets';

const QueueDrawer = lazy(() =>
  import('../components/QueueDrawer').then((m) => ({ default: m.QueueDrawer })),
);
const AlbumDetailPage = lazy(() =>
  import('../pages/AlbumDetailPage').then((m) => ({ default: m.AlbumDetailPage })),
);
const ArtistDetailPage = lazy(() =>
  import('../pages/ArtistDetailPage').then((m) => ({ default: m.ArtistDetailPage })),
);
const AudioLabPage = lazy(() =>
  import('../pages/AudioLabPage').then((m) => ({ default: m.AudioLabPage })),
);
const LibraryPage = lazy(() =>
  import('../pages/LibraryPage').then((m) => ({ default: m.LibraryPage })),
);
const NowPlayingPage = lazy(() =>
  import('../pages/NowPlayingPage').then((m) => ({ default: m.NowPlayingPage })),
);
const PlaylistsPage = lazy(() =>
  import('../pages/PlaylistsPage').then((m) => ({ default: m.PlaylistsPage })),
);
const MixDetailPage = lazy(() =>
  import('../pages/MixDetailPage').then((m) => ({ default: m.MixDetailPage })),
);
const PlaylistDetailPage = lazy(() =>
  import('../pages/PlaylistDetailPage').then((m) => ({ default: m.PlaylistDetailPage })),
);
const ProfilePage = lazy(() =>
  import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const SearchPage = lazy(() =>
  import('../pages/SearchPage').then((m) => ({ default: m.SearchPage })),
);
const SettingsPage = lazy(() =>
  import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ServerPage = lazy(() =>
  import('../pages/ServerPage').then((m) => ({ default: m.ServerPage })),
);
const StatisticsPage = lazy(() =>
  import('../pages/StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
);

export function App() {
  const ui = useUiState();
  const playbackCore = usePlaybackCoreState();
  const updateState = useUpdateState();
  const notifiedUpdateKeyRef = useRef<string | null>(null);
  const activeTrackId = playbackCore.currentTrackId;
  const policy = useUiAnimationPolicy(ui.preferences);
  useForegroundResumeState();
  const palette = uiStore.getCurrentPalette();
  const userAccent = uiStore.getUserAccentPalette();
  const effectiveThemeMode = uiStore.getEffectiveThemeMode();
  const brandAccentHex = uiStore.getEffectiveBrandAccentHex();
  const {
    homeBackgroundMode,
    customBackgroundUrl,
    customBackgroundColor,
    backgroundFit,
    surfaceOpacity,
    backgroundBlurPx,
    backgroundOverlayOpacity,
    backgroundEffects,
    uiQualityPreset,
  } = ui.preferences;
  const isPowerSaver = uiQualityPreset === 'power-saver';
  const [customBgErrorUrl, setCustomBgErrorUrl] = useState<string | null>(null);
  const [activeCustomBgUrl, setActiveCustomBgUrl] = useState<string | null>(
    customBackgroundUrl ?? null,
  );
  const [bgTransitionArmed, setBgTransitionArmed] = useState(false);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => setBgTransitionArmed(true));
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (!customBackgroundUrl) {
      setActiveCustomBgUrl(null);
      return;
    }
    if (customBackgroundUrl === activeCustomBgUrl) {
      return;
    }
    let cancelled = false;
    const preloader = new Image();
    preloader.decoding = 'async';
    preloader.onload = () => {
      if (cancelled) return;
      setCustomBgErrorUrl(null);
      setActiveCustomBgUrl(customBackgroundUrl);
    };
    preloader.onerror = () => {
      if (cancelled) return;
      setCustomBgErrorUrl(customBackgroundUrl);
    };
    preloader.src = customBackgroundUrl;
    return () => {
      cancelled = true;
    };
  }, [customBackgroundUrl, activeCustomBgUrl]);
  const effectiveSurfaceOpacity = isPowerSaver
    ? Math.max(0.88, clampSurfaceOpacity(surfaceOpacity, DEFAULT_SURFACE_OPACITY))
    : clampSurfaceOpacity(surfaceOpacity, DEFAULT_SURFACE_OPACITY);
  const effectiveBgBlurPx = isPowerSaver
    ? 0
    : clampBackgroundBlurPx(backgroundBlurPx, DEFAULT_BACKGROUND_BLUR_PX);
  const effectiveBgOverlay = clampBackgroundOverlayOpacity(
    backgroundOverlayOpacity,
    DEFAULT_BACKGROUND_OVERLAY_OPACITY,
  );

  useEffect(() => {
    void libraryStore.initialize();
    void uiStore.hydrateFromDesktop();
    void connectStore.initialize();
    void cloudStore.initialize();
    void playerActions.initializeNativeAudio();
    const unmountMiniBridge = mountMiniPlayerBridge();
    return () => {
      unmountMiniBridge();
      libraryStore.dispose();
      connectStore.dispose();
      updateStore.dispose();
    };
  }, []);

  useEffect(() => {
    updateStore.syncPlaybackActive(playbackCore.status === 'playing');
  }, [playbackCore.status]);

  useEffect(() => {
    if (updateState.status === 'update-available' && updateState.availableUpdate) {
      const ver = updateState.availableUpdate.version;
      const key = `available:${ver}`;
      if (ver !== updateState.deferredVersion && notifiedUpdateKeyRef.current !== key) {
        notifiedUpdateKeyRef.current = key;
        uiStore.showToast(`NỐT v${ver} đã sẵn sàng để cập nhật.`, {
          label: 'Xem cập nhật',
          run: () => uiStore.openSettingsSection('updates'),
        });
      }
    } else if (updateState.status === 'ready-to-install' && updateState.downloadedVersion) {
      const ver = updateState.downloadedVersion;
      const key = `ready:${ver}`;
      if (notifiedUpdateKeyRef.current !== key) {
        notifiedUpdateKeyRef.current = key;
        uiStore.showToast(`NỐT v${ver} đã tải xong và sẵn sàng cài đặt.`, {
          label: 'Cài đặt',
          run: () => uiStore.openSettingsSection('updates'),
        });
      }
    }
  }, [
    updateState.status,
    updateState.availableUpdate,
    updateState.downloadedVersion,
    updateState.deferredVersion,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const cmd = resolveGlobalAppShortcut(event);
      if (!cmd) return;
      event.preventDefault();
      if (cmd === 'toggle-play-pause') {
        void playerActions.togglePlayPause();
      } else if (cmd === 'focus-search') {
        uiStore.navigate('search');
      } else if (cmd === 'navigate-back') {
        uiStore.goBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!ui.preferences.dynamicAlbumColors || !activeTrackId) {
      return;
    }
    let cancelled = false;
    const coverUrl = uiStore.getCoverForTrack(activeTrackId, 'thumb');
    const cached = getCachedAdaptiveArtworkTheme({
      artworkUrl: coverUrl,
      themeMode: effectiveThemeMode,
      dynamicAlbumColors: true,
      qualityPreset: uiQualityPreset ?? 'balanced',
    });
    if (cached) {
      const hex =
        effectiveThemeMode === 'light' ? cached.lightZoneAccentHex : cached.focusAccentHex;
      uiStore.setSynchronizedTrackAccent(activeTrackId, hex);
      return;
    }
    void resolveAdaptiveArtworkTheme({
      artworkUrl: coverUrl,
      themeMode: effectiveThemeMode,
      dynamicAlbumColors: true,
      qualityPreset: uiQualityPreset ?? 'balanced',
    }).then((theme) => {
      if (cancelled) return;
      const hex =
        effectiveThemeMode === 'light' ? theme.lightZoneAccentHex : theme.focusAccentHex;
      uiStore.setSynchronizedTrackAccent(activeTrackId, hex);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTrackId, ui.preferences.dynamicAlbumColors, effectiveThemeMode, uiQualityPreset]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const root = document.documentElement;
    root.dataset.theme = effectiveThemeMode;
    root.dataset.quality = uiQualityPreset ?? 'balanced';
    root.dataset.motionMode = policy.effectiveMotionMode;
    root.classList.toggle('dark', effectiveThemeMode === 'dark');
    root.style.setProperty('--glass-opacity', String(effectiveSurfaceOpacity));
    root.style.setProperty('--accent-primary', palette.dominant);
    root.style.setProperty('--accent-glow-rgb', palette.glowRgb);
    root.style.setProperty('--accent-secondary-rgb', palette.secondaryGlowRgb);
    root.style.setProperty('--user-accent', userAccent.activeHex);
    root.style.setProperty('--user-accent-rgb', userAccent.glowRgb);
    root.style.setProperty('--user-accent-on', userAccent.onAccentText);
    root.style.setProperty('--brand-accent', brandAccentHex);
    root.style.setProperty('--brand-accent-secondary', userAccent.secondaryHex);
  }, [
    effectiveThemeMode,
    uiQualityPreset,
    policy.effectiveMotionMode,
    effectiveSurfaceOpacity,
    palette.dominant,
    palette.glowRgb,
    palette.secondaryGlowRgb,
    userAccent.activeHex,
    userAccent.glowRgb,
    userAccent.onAccentText,
    brandAccentHex,
    userAccent.secondaryHex,
  ]);

  const dynamicCssVars = {
    '--accent-primary': palette.dominant,
    '--accent-glow-rgb': palette.glowRgb,
    '--accent-secondary-rgb': palette.secondaryGlowRgb,
    '--user-accent': userAccent.activeHex,
    '--user-accent-rgb': userAccent.glowRgb,
    '--user-accent-on': userAccent.onAccentText,
    '--brand-accent': brandAccentHex,
    '--brand-accent-secondary': userAccent.secondaryHex,
    '--glass-opacity': String(effectiveSurfaceOpacity),
  } as CSSProperties;

  const isNowPlaying = ui.route === 'now-playing';
  const isHome = ui.route === 'home';
  const isPlaylists = ui.route === 'playlists';
  const isEditorialSurface = isHome || isPlaylists;
  const isProtectedBackdropRoute = isNowPlaying || isPlaylists;
  const isLight = effectiveThemeMode === 'light';
  const effectiveCustomBgUrl = activeCustomBgUrl ?? customBackgroundUrl;
  const showCustomOrdinaryBg =
    !isProtectedBackdropRoute &&
    homeBackgroundMode === 'custom' &&
    Boolean(effectiveCustomBgUrl) &&
    customBgErrorUrl !== effectiveCustomBgUrl;
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollKey = (() => {
    switch (ui.route) {
      case 'home':
        return `home:${ui.librarySourceId}`;
      case 'library':
        return `library:${ui.libraryTab}:${ui.librarySourceId}`;
      case 'album-detail':
        return `album-detail:${ui.selectedAlbumId}`;
      case 'playlist-detail':
        return `playlist-detail:${ui.selectedPlaylistId ?? ''}`;
      case 'artist-detail':
        return `artist-detail:${ui.selectedArtistName}`;
      case 'mix-detail':
        return `mix-detail:${ui.selectedMixId ?? ''}`;
      default:
        return ui.route;
    }
  })();

  useLayoutEffect(() => {
    const el = mainScrollRef.current;
    if (!el || isNowPlaying) return;
    const targetScroll = uiStore.getRouteScrollTop(scrollKey);
    el.scrollTop = targetScroll;
    if (targetScroll <= 0) return;

    let attempts = 0;
    let rafId = 0;
    const restoreWhenReady = () => {
      const node = mainScrollRef.current;
      if (!node) return;
      node.scrollTop = targetScroll;
      attempts += 1;
      if (Math.abs(node.scrollTop - targetScroll) > 4 && attempts < 18) {
        rafId = window.requestAnimationFrame(restoreWhenReady);
      }
    };
    rafId = window.requestAnimationFrame(restoreWhenReady);
    return () => window.cancelAnimationFrame(rafId);
  }, [scrollKey, isNowPlaying]);

  const renderActivePage = () => {
    switch (ui.route) {
      case 'home':
        return <HomePage />;
      case 'playlists':
        return <PlaylistsPage />;
      case 'mix-detail':
        return <MixDetailPage />;
      case 'library':
        return <LibraryPage />;
      case 'album-detail':
        return <AlbumDetailPage />;
      case 'playlist-detail':
        return <PlaylistDetailPage />;
      case 'artist-detail':
        return <ArtistDetailPage />;
      case 'now-playing':
        return <NowPlayingPage />;
      case 'audio-lab':
        return <AudioLabPage />;
      case 'search':
        return <SearchPage />;
      case 'statistics':
        return <StatisticsPage />;
      case 'server':
        return <ServerPage />;
      case 'settings':
        return <SettingsPage />;
      case 'profile':
        return <ProfilePage />;
      default:
        return <HomePage />;
    }
  };

  const ambientBackground = (() => {
    if (isNowPlaying) {
      return isLight
        ? 'linear-gradient(180deg, #F6F6F4 0%, #F1F1EE 100%)'
        : 'linear-gradient(180deg, #111216 0%, #0C0D10 100%)';
    }

    if (!isProtectedBackdropRoute && homeBackgroundMode === 'solid') {
      return customBackgroundColor ?? (isLight ? '#F2F4FA' : '#0E1016');
    }

    if (
      !backgroundEffects ||
      isPowerSaver ||
      (!isProtectedBackdropRoute && homeBackgroundMode === 'default') ||
      (isPlaylists && homeBackgroundMode === 'default')
    ) {
      return isLight
        ? 'linear-gradient(180deg, #F7F8FC 0%, #ECEEF5 100%)'
        : 'linear-gradient(180deg, #0E1016 0%, #080A0F 100%)';
    }

    const glowRgb = isEditorialSurface ? palette.glowRgb : userAccent.glowRgb;
    const secondaryRgb = isEditorialSurface ? palette.secondaryGlowRgb : userAccent.secondaryGlowRgb;

    if (!isProtectedBackdropRoute && homeBackgroundMode === 'gradient') {
      return isLight
        ? `linear-gradient(135deg, rgba(${glowRgb}, 0.24) 0%, rgba(${secondaryRgb}, 0.14) 48%, #F4F6FB 100%)`
        : `linear-gradient(135deg, rgba(${glowRgb}, 0.34) 0%, rgba(${secondaryRgb}, 0.18) 50%, #0A0C12 100%)`;
    }

    return isLight
      ? `
          radial-gradient(ellipse 64% 52% at 50% 14%, rgba(${glowRgb}, 0.20) 0%, rgba(${secondaryRgb}, 0.08) 46%, rgba(238,241,248,0) 78%),
          radial-gradient(ellipse 46% 38% at 86% 86%, rgba(${secondaryRgb}, 0.12) 0%, rgba(238,241,248,0) 72%),
          linear-gradient(180deg, #F7F8FC 0%, #EEF1F8 100%)
        `
      : `
          radial-gradient(ellipse 64% 52% at 50% 14%, rgba(${glowRgb}, 0.28) 0%, rgba(${secondaryRgb}, 0.12) 46%, rgba(8,10,15,0) 78%),
          radial-gradient(ellipse 46% 38% at 86% 86%, rgba(${secondaryRgb}, 0.14) 0%, rgba(8,10,15,0) 72%),
          linear-gradient(180deg, #0E1016 0%, #080A0F 100%)
        `;
  })();

  const bgFitClass =
    backgroundFit === 'contain'
      ? 'object-contain object-center'
      : backgroundFit === 'center'
        ? 'object-none object-center'
        : 'object-cover object-center';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const cmd = resolveGlobalAppShortcut(event);
      if (!cmd) return;
      event.preventDefault();
      if (cmd === 'toggle-play-pause') {
        void playerActions.togglePlayPause();
      } else if (cmd === 'focus-search') {
        uiStore.navigate('search');
      } else if (cmd === 'navigate-back') {
        uiStore.goBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <OverlayHostProvider>
      <ConnectPlaybackLifecycle />
      <div
        style={dynamicCssVars}
        data-custom-wallpaper={showCustomOrdinaryBg || undefined}
        className={`relative flex h-screen w-screen overflow-hidden bg-[var(--bg-deep)] text-[var(--text-primary)] ${
          policy.reducedMotionEffective ? 'reduced-motion' : ''
        }`}
      >
        {/* Dynamic / Theme Default Atmospheric Backdrop */}
        <div
          aria-hidden="true"
          data-testid="app-ambient-backdrop"
          className="lp-ambient-layer pointer-events-none fixed inset-0 z-0"
          style={{
            background: ambientBackground,
            transition:
              bgTransitionArmed && !policy.reducedMotionEffective
                ? 'background var(--not-dur-ambient) var(--not-ease-standard)'
                : undefined,
            filter:
              !isProtectedBackdropRoute && !showCustomOrdinaryBg && effectiveBgBlurPx > 0
                ? `blur(${Math.min(24, Math.round(effectiveBgBlurPx * 0.6))}px)`
                : undefined,
          }}
        />

        {/* Shared Ordinary-Screen Custom Background with Single Blur & Adjustable Overlay */}
        {showCustomOrdinaryBg && effectiveCustomBgUrl && (
          <div
            aria-hidden="true"
            data-testid="app-custom-background-layer"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <img
              key={effectiveCustomBgUrl}
              src={effectiveCustomBgUrl}
              alt=""
              decoding="async"
              onError={() => setCustomBgErrorUrl(effectiveCustomBgUrl)}
              style={{
                filter: effectiveBgBlurPx > 0 ? `blur(${effectiveBgBlurPx}px)` : undefined,
                transform: effectiveBgBlurPx > 0 ? 'scale(1.04)' : undefined,
              }}
              className={`not-bg-crossfade h-full w-full ${bgFitClass}`}
            />
            <div
              data-testid="app-background-overlay"
              className="absolute inset-0"
              style={{
                backgroundColor: isLight
                  ? `rgba(246, 247, 251, ${effectiveBgOverlay})`
                  : `rgba(8, 10, 15, ${effectiveBgOverlay})`,
                backgroundImage: isLight
                  ? 'linear-gradient(180deg, rgba(246, 247, 251, 0.56) 0%, rgba(246, 247, 251, 0.20) 26%, rgba(246, 247, 251, 0.06) 100%)'
                  : undefined,
              }}
            />
          </div>
        )}

        {/* Fixed 76px Theme-Aware Glass Sidebar */}
        <Sidebar />

        {/* Main Content Shell */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
          {!isNowPlaying && <TopHeader />}

          <main
            ref={mainScrollRef}
            onScroll={(event) => {
              if (!isNowPlaying) {
                uiStore.setRouteScrollTop(scrollKey, event.currentTarget.scrollTop);
              }
            }}
            style={!isNowPlaying ? { scrollPaddingBottom: '112px' } : undefined}
            className={
              isNowPlaying
                ? 'flex-1 overflow-hidden'
                : isEditorialSurface
                  ? 'flex-1 overflow-y-auto px-6 pt-1 pb-28 sm:px-9'
                  : 'flex-1 overflow-y-auto px-6 pt-2 pb-28 sm:px-9'
            }
          >
            <AppErrorBoundary
              resetKey={`${ui.route}:${ui.selectedPlaylistId ?? ''}:${ui.selectedAlbumId ?? ''}:${ui.selectedArtistName ?? ''}:${ui.selectedMixId ?? ''}`}
              onGoHome={() => uiStore.navigate('home')}
            >
              <Suspense fallback={null}>
                <div
                  key={ui.route}
                  data-testid="app-page-transition"
                  className={isNowPlaying ? 'not-page-enter h-full w-full' : 'not-page-enter'}
                >
                  {renderActivePage()}
                </div>
              </Suspense>
            </AppErrorBoundary>
          </main>
        </div>

        {/* Floating Pill Mini Player (Hidden in Now Playing fullscreen) */}
        <MiniPlayer />

        {/* Slide-over Frosted Queue Drawer (loaded on demand when opened) */}
        {ui.isQueueOpen && (
          <Suspense fallback={null}>
            <QueueDrawer />
          </Suspense>
        )}

        {/* FSR-17: Post-update What's New Announcement (one-time per upgraded version) */}
        {updateState.whatsNew && (
          <WhatsNewModal
            announcement={updateState.whatsNew}
            onDismiss={() => void updateStore.dismissWhatsNew(updateState.whatsNew?.version)}
          />
        )}

        {/* Subtle Toast Notification — highest semantic layer so nothing ever occludes it */}
        {ui.toastMessage && (
          <div
            role="status"
            data-testid="app-toast"
            style={{ zIndex: OVERLAY_Z_INDEX.toast }}
            className={`lp-glass-pill not-toast-enter fixed flex max-w-[440px] items-center gap-3 rounded-2xl px-4 py-3 text-[13px] font-medium text-[var(--text-primary)] ${
              isNowPlaying ? 'bottom-[96px] left-1/2 -translate-x-1/2' : 'top-20 right-8'
            }`}
          >
            <span>{ui.toastMessage}</span>
            {ui.toastAction && (
              <button
                type="button"
                data-testid="app-toast-undo-btn"
                onClick={() => {
                  const action = ui.toastAction;
                  uiStore.dismissToast();
                  action?.run();
                }}
                className="shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border-glass)] transition hover:bg-[var(--surface-hover)]"
              >
                {ui.toastAction.label}
              </button>
            )}
          </div>
        )}
      </div>
    </OverlayHostProvider>
  );
}
