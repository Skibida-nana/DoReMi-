import { useState } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import type { EqPresetDefinition, EqSlotId, PersistentDspState } from '../api/contracts';

interface M03QuickEqPopoverProps {
  dspState: PersistentDspState | undefined;
  presets: EqPresetDefinition[];
  accentHex: string;
  onToggleEnabled: (enabled: boolean) => void;
  onSwitchSlot: (slot: EqSlotId) => void;
  onApplyPreset: (presetId: string) => void;
  onOpenAudioLab: () => void;
}

export function M03QuickEqPopover({
  dspState,
  presets,
  accentHex,
  onToggleEnabled,
  onSwitchSlot,
  onApplyPreset,
  onOpenAudioLab,
}: M03QuickEqPopoverProps) {
  const [open, setOpen] = useState(false);
  const enabled = dspState?.eqEnabled ?? false;
  const activeSlot = dspState?.activeSlot ?? 'A';
  const slotConfig = activeSlot === 'A' ? dspState?.slotA : dspState?.slotB;
  const activePresetId = slotConfig?.activePresetId ?? null;
  const activePreset = presets.find((p) => p.id === activePresetId) ?? null;

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="now-playing-quick-eq-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={
          enabled
            ? {
                borderColor: `${accentHex}88`,
                backgroundColor: `${accentHex}29`,
                color: accentHex,
              }
            : undefined
        }
        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11.5px] font-semibold transition ${
          enabled
            ? ''
            : 'border-[var(--np-divider)] bg-transparent text-[var(--np-text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--np-text-primary)]'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>EQ</span>
      </button>

      {open && (
        <div
          data-testid="now-playing-quick-eq-popover"
          role="dialog"
          aria-label="Quick EQ"
          className="lp-menu-surface absolute bottom-11 right-0 z-50 w-[292px] rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-popover)] p-3.5 text-[var(--text-primary)] shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">Quick EQ</p>
              <p data-testid="quick-eq-active-preset" className="truncate text-[11.5px] text-[var(--text-muted)]">
                {enabled
                  ? `${activePreset ? activePreset.name : 'Tùy chỉnh'} · Slot ${activeSlot}`
                  : 'Đang tắt (Bypass)'}
              </p>
            </div>
            <button
              type="button"
              data-testid="quick-eq-toggle"
              onClick={() => onToggleEnabled(!enabled)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                enabled
                  ? 'bg-[var(--user-accent)] text-white'
                  : 'bg-[var(--control-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {enabled ? 'BẬT' : 'TẮT'}
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-[var(--control-segment-track)] p-1">
            {(['A', 'B'] as const).map((slot) => (
              <button
                key={slot}
                type="button"
                data-testid={`quick-eq-slot-${slot}`}
                onClick={() => onSwitchSlot(slot)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  activeSlot === slot
                    ? 'bg-[var(--user-accent)] text-white shadow'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Slot {slot}
              </button>
            ))}
          </div>

          <div className="mt-2.5 max-h-44 space-y-1 overflow-y-auto pr-1">
            {presets.map((preset) => {
              const selected = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    selected
                      ? 'bg-[var(--surface-hover)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span>{preset.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 text-[var(--user-accent)]" />}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenAudioLab();
            }}
            className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] py-1.5 text-center text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            Mở Audio Lab (10-Band EQ & Signal Path)
          </button>
        </div>
      )}
    </div>
  );
}
