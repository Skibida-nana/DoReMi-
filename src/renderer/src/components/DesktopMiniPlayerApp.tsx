import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Pin,
  PinOff,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { NotSymbol } from '../assets/brand/NotBrandMark';
import { relativeLuminance } from '../utils/theme-presets';
import {
  INITIAL_MINI_PLAYER_SNAPSHOT,
  type MiniPlayerActionPayload,
  type MiniPlayerSnapshot,
} from '../../../shared/types/mini-player';
import { HybridWaveformSeekBar } from './HybridWaveformSeekBar';

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getContrastOnAccent(hex: string): '#FFFFFF' | '#0F1117' | '#000000' {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#FFFFFF';
  const luminance = relativeLuminance(hex) + 0.05;
  if (1.05 / luminance >= 4.5) return '#FFFFFF';
  if (luminance / (relativeLuminance('#0F1117') + 0.05) >= 4.5) return '#0F1117';
  return '#000000';
}

export function DesktopMiniPlayerApp() {
  const [snap, setSnap] = useState<MiniPlayerSnapshot>(INITIAL_MINI_PLAYER_SNAPSHOT);
  const latestGenRef = useRef<number>(0);

  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api) return;
    let disposed = false;

    const applySnapshot = (incoming: MiniPlayerSnapshot) => {
      // Reject stale out-of-order updates while allowing generation reset (0)
      if (incoming.generation > 0 && incoming.generation < latestGenRef.current) {
        return;
      }
      if (incoming.generation > 0) {
        latestGenRef.current = incoming.generation;
      }
      setSnap(incoming);
    };

    void api.miniPlayerGetState?.().then((initial) => {
      if (!disposed && initial) {
        applySnapshot(initial);
      }
    });

    const unsub = api.onMiniPlayerState?.((next) => {
      if (!disposed && next) {
        applySnapshot(next);
      }
    });

    return () => {
      disposed = true;
      unsub?.();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (snap.theme === 'light') {
      root.classList.remove('dark');
      root.dataset.theme = 'light';
    } else {
      root.classList.add('dark');
      root.dataset.theme = 'dark';
    }
    root.style.setProperty('--user-accent', snap.accentHex || '#8B5CF6');
    root.style.setProperty('--user-accent-rgb', snap.glowRgb || '139, 92, 246');
  }, [snap.theme, snap.accentHex, snap.glowRgb]);

  const dispatch = (action: MiniPlayerActionPayload) => {
    void window.losslessApi?.miniPlayerDispatchAction?.(action);
  };

  const progressRatio =
    snap.durationSec > 0 ? Math.max(0, Math.min(1, snap.positionSec / snap.durationSec)) : 0;
  const accent = snap.accentHex || '#8B5CF6';
  const glowRgb = snap.glowRgb || '139, 92, 246';
  const isCompact = snap.mode === 'compact';
  const isLight = snap.theme === 'light';

  // Translucent glass surface (~78% dark, ~82% light) tinted with Now Playing dynamic palette
  // Layered over an explicit translucent base so text remains crisp even over pure white wallpaper
  const glassSurfaceStyle: React.CSSProperties = {
    WebkitAppRegion: 'drag',
    backgroundColor: isLight ? 'rgba(246, 247, 251, 0.82)' : 'rgba(14, 16, 24, 0.78)',
    backgroundImage: isLight
      ? `linear-gradient(135deg, rgba(${glowRgb}, 0.14) 0%, rgba(246, 247, 251, 0.18) 100%)`
      : `linear-gradient(135deg, rgba(${glowRgb}, 0.16) 0%, rgba(14, 16, 24, 0.12) 100%)`,
    borderColor: isLight ? `rgba(${glowRgb}, 0.30)` : `rgba(${glowRgb}, 0.36)`,
    color: isLight ? '#121520' : '#F5F6F8',
  } as React.CSSProperties;

  const mutedTextClass = isLight ? 'text-[#4A5268]' : 'text-[#CBD0DC]';
  const btnHoverClass = isLight ? 'hover:bg-black/8' : 'hover:bg-white/12';

  if (isCompact) {
    return (
      <div
        data-testid="desktop-mini-player-compact"
        data-accent-hex={accent}
        className="relative flex h-screen w-screen select-none items-center gap-2.5 overflow-hidden rounded-full border px-2.5 transition-colors duration-300"
        style={glassSurfaceStyle}
      >
        {/* Artwork or Restored Vinyl Brand Symbol */}
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 shadow-sm"
          style={{ backgroundColor: isLight ? 'rgba(255,255,255,0.65)' : 'rgba(18,20,28,0.85)' }}
        >
          {snap.artworkUrl ? (
            <img src={snap.artworkUrl} alt={snap.title} className="h-full w-full object-cover" />
          ) : (
            <NotSymbol size={20} accentHex={accent} />
          )}
        </div>

        {/* Title */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold leading-tight" title={snap.title}>
            {snap.title}
          </p>
          <p className={`truncate text-[10px] leading-tight ${mutedTextClass}`} title={snap.artist}>
            {snap.artist}
          </p>
        </div>

        {/* Essential Controls */}
        <div
          className="flex shrink-0 items-center gap-0.5"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            type="button"
            data-testid="mini-prev-btn"
            onClick={() => dispatch({ type: 'previous' })}
            aria-label="Bài trước"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="mini-play-btn"
            onClick={() => dispatch({ type: 'toggle-play' })}
            aria-label={snap.isPlaying ? 'Tạm dừng' : 'Phát'}
            style={{ backgroundColor: accent, color: getContrastOnAccent(accent) }}
            className="flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition hover:brightness-110"
          >
            {snap.isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </button>
          <button
            type="button"
            data-testid="mini-next-btn"
            onClick={() => dispatch({ type: 'next' })}
            aria-label="Bài tiếp"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="mini-toggle-mode-btn"
            onClick={() => void window.losslessApi?.miniPlayerSetMode?.('standard')}
            title="Mở rộng NỐT Mini"
            aria-label="Chuyển sang chế độ chuẩn"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>

        {/* Minimal bottom progress bar */}
        <div className="pointer-events-none absolute inset-x-4 bottom-0 h-[2px] overflow-hidden rounded-full bg-black/15 dark:bg-white/12">
          <div
            className="h-full transition-[width] duration-300"
            style={{ width: `${(progressRatio * 100).toFixed(1)}%`, backgroundColor: accent }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="desktop-mini-player-standard"
      data-accent-hex={accent}
      className="relative flex h-screen w-screen select-none flex-col justify-between overflow-hidden rounded-[22px] border p-3.5 transition-colors duration-300"
      style={glassSurfaceStyle}
    >
      {/* Top Row: Artwork + Metadata + Compact Window Actions */}
      <div className="flex items-start gap-3">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 shadow-sm"
          style={{ backgroundColor: isLight ? 'rgba(255,255,255,0.65)' : 'rgba(18,20,28,0.85)' }}
        >
          {snap.artworkUrl ? (
            <img src={snap.artworkUrl} alt={snap.title} className="h-full w-full object-cover" />
          ) : (
            <NotSymbol size={26} accentHex={accent} />
          )}
        </div>

        <div className="min-w-0 flex-1 pt-0.5">
          <p className="truncate text-[13.5px] font-semibold leading-snug" title={snap.title}>
            {snap.title}
          </p>
          <p className={`truncate text-[11.5px] ${mutedTextClass}`} title={snap.artist}>
            {snap.artist}
          </p>
          {!snap.sourceAvailable && (
            <p className="mt-0.5 truncate text-[10px] font-medium text-amber-400">
              Nguồn phát đang tạm ngưng hoặc mất quyền
            </p>
          )}
        </div>

        {/* Grouped Window Controls */}
        <div
          className={`flex shrink-0 items-center gap-0.5 rounded-full border px-1 py-0.5 ${
            isLight ? 'border-black/10 bg-white/45' : 'border-white/12 bg-black/25'
          }`}
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            type="button"
            data-testid="mini-pin-btn"
            onClick={() => void window.losslessApi?.miniPlayerSetPin?.(!snap.alwaysOnTop)}
            title={snap.alwaysOnTop ? 'Bỏ ghim trên cùng' : 'Ghim trên cùng'}
            aria-label={snap.alwaysOnTop ? 'Bỏ ghim trên cùng' : 'Ghim trên cùng'}
            className={`flex h-6 w-6 items-center justify-center rounded-full transition ${btnHoverClass}`}
            style={snap.alwaysOnTop ? { color: accent } : undefined}
          >
            {snap.alwaysOnTop ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}
          </button>
          <button
            type="button"
            data-testid="mini-toggle-mode-btn"
            onClick={() => void window.losslessApi?.miniPlayerSetMode?.('compact')}
            title="Thu gọn siêu nhỏ"
            aria-label="Chuyển sang chế độ siêu gọn"
            className={`flex h-6 w-6 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <Minimize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            data-testid="mini-restore-btn"
            onClick={() => void window.losslessApi?.miniPlayerRestore?.()}
            title="Mở lại cửa sổ NỐT"
            aria-label="Mở lại cửa sổ đầy đủ"
            className={`flex h-6 w-6 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            data-testid="mini-hide-btn"
            onClick={() => void window.losslessApi?.miniPlayerHide?.()}
            title="Ẩn NỐT Mini (nhạc vẫn phát)"
            aria-label="Ẩn NỐT Mini"
            className={`flex h-6 w-6 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Hybrid Waveform Seek Bar */}
      <div
        className="flex items-center gap-2 text-[10.5px]"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <span className={`font-mono-tabular w-8 text-right ${mutedTextClass}`}>
          {formatClock(snap.positionSec)}
        </span>
        <div className="min-w-0 flex-1">
          <HybridWaveformSeekBar
            trackId={snap.trackId ?? ''}
            isRemoteTrack={snap.sourceType === 'remote'}
            hasTrack={Boolean(snap.trackId)}
            duration={snap.durationSec}
            accentColor={accent}
            isPlaying={snap.isPlaying}
            spectrumEnabled={true}
            pureAudioRequested={Boolean(snap.pureAudioRequested)}
            reducedMotion={false}
            isLight={isLight}
            precomputedBars={snap.waveformBars}
            externalCurrentTimeSec={snap.positionSec}
            onSeek={(value) => dispatch({ type: 'seek', value })}
            className="mt-0"
          />
        </div>
        <span className={`font-mono-tabular w-8 ${mutedTextClass}`}>
          {formatClock(snap.durationSec)}
        </span>
      </div>

      {/* Bottom Row: Playback & Volume */}
      <div
        className="flex items-center justify-between"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="mini-prev-btn"
            onClick={() => dispatch({ type: 'previous' })}
            aria-label="Bài trước"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="mini-play-btn"
            onClick={() => dispatch({ type: 'toggle-play' })}
            aria-label={snap.isPlaying ? 'Tạm dừng' : 'Phát'}
            style={{ backgroundColor: accent, color: getContrastOnAccent(accent) }}
            className="flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition hover:brightness-110"
          >
            {snap.isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </button>
          <button
            type="button"
            data-testid="mini-next-btn"
            onClick={() => dispatch({ type: 'next' })}
            aria-label="Bài tiếp"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="mini-mute-btn"
            onClick={() => dispatch({ type: 'toggle-mute' })}
            aria-label={snap.isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
            className={`flex h-6 w-6 items-center justify-center rounded-full transition ${btnHoverClass}`}
          >
            {snap.isMuted || snap.volume === 0 ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={snap.isMuted ? 0 : snap.volume}
            onChange={(e) => dispatch({ type: 'set-volume', value: Number(e.target.value) })}
            aria-label="Âm lượng"
            className="h-1 w-16 cursor-pointer accent-current"
            style={{ color: accent }}
          />
        </div>
      </div>
    </div>
  );
}
