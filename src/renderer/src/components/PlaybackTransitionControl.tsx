import { useRef, useState } from 'react';
import { AudioWaveform } from 'lucide-react';
import type { FadeDurationSec } from '../../../shared/types/stage5';
import { uiStore, useUiState } from '../stores/ui-store';
import { AnchoredPopover } from './OverlayLayer';
import { SegmentedControl } from './SegmentedControl';
import { SettingToggleRow } from './ToggleSwitch';

const FADE_OPTIONS: FadeDurationSec[] = [0.5, 1, 2, 3];

interface PlaybackTransitionControlProps {
  accentHex: string;
  accentGlowRgb: string;
}

/**
 * Compact "Chuyển bài mượt" (Fade In/Out) trigger button & popover placed directly
 * in the Now Playing bottom control bar, synchronized two-way with Settings > Phát nhạc.
 */
export function PlaybackTransitionControl({
  accentHex,
  accentGlowRgb,
}: PlaybackTransitionControlProps) {
  const ui = useUiState();
  const { enabled, durationSec } = ui.preferences.transition;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const statusText = enabled
    ? `Đang bật · ${durationSec}s`
    : 'Đang tắt';

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Chuyển bài mượt (Fade In/Out)"
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`Chuyển bài mượt — ${statusText}`}
        data-testid="now-playing-fade-trigger"
        style={
          enabled
            ? {
                color: accentHex,
                backgroundColor: `rgba(${accentGlowRgb}, 0.16)`,
                borderColor: `rgba(${accentGlowRgb}, 0.42)`,
              }
            : undefined
        }
        className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
          enabled
            ? 'shadow-sm'
            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <AudioWaveform className="h-4 w-4 shrink-0" />
        <span className="hidden xl:inline">{enabled ? `${durationSec}s` : 'Fade'}</span>
      </button>

      <AnchoredPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        placement="top"
        align="end"
        role="dialog"
        ariaLabel="Cài đặt Chuyển bài mượt"
        testId="now-playing-fade-popover"
        className="lp-menu-surface w-[268px] rounded-2xl p-4"
      >
          <SettingToggleRow
            variant="compact"
            label="Chuyển bài mượt"
            description="Fade In/Out khi chuyển track"
            checked={enabled}
            onChange={(next) => uiStore.updateTransitionSettings({ enabled: next })}
            accentHex={accentHex}
            testId="fade-popover-toggle"
          />

          <div className="mt-3.5">
            <p className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">
              Thời lượng chuyển mượt
            </p>
            <SegmentedControl<`${FadeDurationSec}`>
              ariaLabel="Thời lượng chuyển mượt"
              fullWidth
              value={`${durationSec}`}
              onChange={(next) =>
                uiStore.updateTransitionSettings({
                  enabled: true,
                  durationSec: Number(next) as FadeDurationSec,
                })
              }
              options={FADE_OPTIONS.map((sec) => ({
                id: `${sec}` as `${FadeDurationSec}`,
                label: `${sec}s`,
                testId: `fade-duration-${sec}`,
              }))}
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
            <span className="text-[var(--text-muted)]">Trạng thái</span>
            <span
              className="font-medium"
              style={{ color: enabled ? accentHex : 'var(--text-secondary)' }}
            >
              {statusText}
            </span>
          </div>
      </AnchoredPopover>
    </div>
  );
}
