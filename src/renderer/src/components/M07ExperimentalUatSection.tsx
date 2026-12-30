import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import {
  getExperimentalFeatureGates,
  setExperimentalUatGateOverride,
  type ExperimentalFeatureGates,
} from '../../../shared/contracts/feature-gates';
import { ToggleSwitch } from './ToggleSwitch';
import { uiStore } from '../stores/ui-store';

export function M07ExperimentalUatSection({ accentHex }: { accentHex: string }) {
  const [gates, setGates] = useState<ExperimentalFeatureGates>(() =>
    getExperimentalFeatureGates(),
  );

  const toggleGate = async (
    key: keyof ExperimentalFeatureGates,
    nextVal: boolean,
  ) => {
    const updated = setExperimentalUatGateOverride({ [key]: nextVal });
    setGates(updated);

    // Sync to native bridge (Android) or Tauri (Windows) if available
    try {
      const w = window as unknown as {
        notAndroidBridge?: {
          invoke?: (method: string, payload?: unknown) => Promise<unknown>;
        };
        __TAURI_INTERNALS__?: {
          invoke?: (cmd: string, args?: unknown) => Promise<unknown>;
        };
      };
      if (typeof w.notAndroidBridge?.invoke === 'function') {
        await w.notAndroidBridge.invoke('setExperimentalFeatureGates', updated);
      } else if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
        await w.__TAURI_INTERNALS__.invoke('set_experimental_gates', {
          momentsMvp: updated.momentsMvp,
          adaptiveLibraryMvp: updated.adaptiveLibraryMvp,
        });
      }
    } catch {
      // Non-fatal in pure web/unit preview
    }

    uiStore.showToast(
      `Đã ${nextVal ? 'bật' : 'tắt'} ${key === 'momentsMvp' ? 'NỐT Moments MVP' : 'Adaptive Library MVP'} trong hồ sơ UAT.`,
    );
  };

  return (
    <div
      data-testid="m07-uat-experimental-section"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4 text-[12.5px]"
    >
      <div className="flex items-center gap-2">
        <FlaskConical className="h-4 w-4 shrink-0" style={{ color: accentHex }} />
        <h3 className="font-semibold text-[var(--text-primary)]">
          Thử nghiệm M07 (Hồ sơ UAT cô lập)
        </h3>
        <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
          Default OFF
        </span>
      </div>
      <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">
        Bật/tắt các tính năng thử nghiệm M07 để đối chiếu baseline. Tắt đi không xóa dữ liệu đã lưu trên đĩa.
      </p>

      <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-[var(--text-primary)]">NỐT Moments MVP</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Lưu khoảnh khắc theo thời gian thực trên Now Playing &amp; đồng bộ Host có xác thực
            </p>
          </div>
          <ToggleSwitch
            checked={gates.momentsMvp}
            onChange={(v) => void toggleGate('momentsMvp', v)}
            ariaLabel="Bật hoặc tắt NỐT Moments MVP"
            accentHex={accentHex}
            testId="m07-toggle-moments-mvp"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-[var(--text-primary)]">Adaptive Library MVP</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Ưu tiên bản Local trùng khớp SHA-256 chính xác khi có cả Local và Windows Host
            </p>
          </div>
          <ToggleSwitch
            checked={gates.adaptiveLibraryMvp}
            onChange={(v) => void toggleGate('adaptiveLibraryMvp', v)}
            ariaLabel="Bật hoặc tắt Adaptive Library MVP"
            accentHex={accentHex}
            testId="m07-toggle-adaptive-library-mvp"
          />
        </div>
      </div>
    </div>
  );
}
