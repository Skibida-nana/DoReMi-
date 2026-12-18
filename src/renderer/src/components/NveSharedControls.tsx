import type { MouseEvent } from 'react';
import { ListMusic, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { RepeatMode } from '../../../shared/types/player';
import { uiStore } from '../stores/ui-store';
import { ShuffleButton } from './PlaybackModeControls';
import { PlaybackOptionsPopover } from './PlaybackOptionsPopover';
import { PlaybackTransitionControl } from './PlaybackTransitionControl';
import { QuickEqPopover } from './QuickEqPopover';

export type NveControlDensity = 'full' | 'compact' | 'minimal';

export interface NveSharedControlsProps {
  density: NveControlDensity;
  hasTrack: boolean;
  isPlaying: boolean;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  autoNextEnabled: boolean;
  remainingReplays: number;
  accentHex: string;
  accentGlowRgb: string;
  primaryButtonBg?: string;
  primaryButtonFg?: string;
  onOpenQueue?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** When false in 'full' density, right-cluster utilities (QuickEQ, Fade, Queue) are rendered separately in the bar's right cluster */
  includeUtilities?: boolean;
  testIdPrefix?: string;
}

/**
 * Shared playback control group supporting Full (Now Playing), Compact (Focus Vinyl),
 * and Minimal (Orbital Vinyl) densities while sharing one authoritative uiStore state.
 */
export function NveSharedControls({
  density,
  hasTrack,
  isPlaying,
  shuffleEnabled,
  repeatMode,
  autoNextEnabled,
  remainingReplays,
  accentHex,
  accentGlowRgb,
  primaryButtonBg = accentHex,
  primaryButtonFg = '#FFFFFF',
  onOpenQueue,
  includeUtilities = true,
  testIdPrefix = 'nve-controls',
}: NveSharedControlsProps) {
  const buttonSize = density === 'full' ? 'md' : 'sm';
  const playSizeClass =
    density === 'full' ? 'h-10 w-10' : density === 'compact' ? 'h-9 w-9' : 'h-8 w-8';

  return (
    <div
      data-testid={`${testIdPrefix}-${density}`}
      data-density={density}
      className="flex items-center gap-1.5"
    >
      {density !== 'minimal' && (
        <ShuffleButton
          enabled={shuffleEnabled}
          accentColor={accentHex}
          onToggle={() => uiStore.toggleShuffle()}
          size={buttonSize}
          testId={`${testIdPrefix}-shuffle`}
        />
      )}

      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => uiStore.previousTrack()}
        title="Bài trước"
        aria-label="Bài trước"
        data-testid={`${testIdPrefix}-prev`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        <SkipBack className="h-4 w-4" />
      </button>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => uiStore.togglePlayPause()}
        title={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
        aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
        data-testid={`${testIdPrefix}-play-pause`}
        style={{ backgroundColor: primaryButtonBg, color: primaryButtonFg }}
        className={`flex ${playSizeClass} items-center justify-center rounded-full shadow-sm transition hover:scale-105 active:scale-95 disabled:opacity-40`}
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        )}
      </button>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => uiStore.nextTrack()}
        title="Bài tiếp theo"
        aria-label="Bài tiếp theo"
        data-testid={`${testIdPrefix}-next`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        <SkipForward className="h-4 w-4" />
      </button>

      <PlaybackOptionsPopover
        repeatMode={repeatMode}
        autoNextEnabled={autoNextEnabled}
        remainingReplays={remainingReplays}
        hasActiveTrack={hasTrack}
        accentColor={accentHex}
        onSelectRepeat={(mode) => uiStore.setRepeatMode(mode)}
        onToggleAutoNext={() => uiStore.toggleAutoNext()}
        size={buttonSize}
        placement="top"
        testId={`${testIdPrefix}-options`}
      />

      {density === 'full' && includeUtilities && (
        <>
          <QuickEqPopover accentHex={accentHex} accentGlowRgb={accentGlowRgb} />
          <PlaybackTransitionControl accentHex={accentHex} accentGlowRgb={accentGlowRgb} />
        </>
      )}

      {onOpenQueue && includeUtilities && (
        <button
          type="button"
          onClick={(e) => onOpenQueue(e)}
          title="Danh sách phát"
          aria-label="Mở hàng đợi phát nhạc"
          data-testid={`${testIdPrefix}-queue`}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <ListMusic className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
