import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { GoogleDriveSettingsSection } from '../components/cloud/GoogleDriveSettingsSection';
import { M07ExperimentalUatSection } from '../components/M07ExperimentalUatSection';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  AudioWaveform,
  BookOpen,
  Check,
  Download,
  Flag,
  FolderOpen,
  Info,
  Palette,
  PlayCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wifi,
  X,
} from 'lucide-react';
import {
  DEFAULT_MINI_PLAYER_PREFERENCES,
  type MiniPlayerDisplayMode,
} from '../../../shared/types/mini-player';
import type { PlaybackDiagnosticScope } from '../../../shared/types/diagnostics';
import type { ListeningHistoryDiagnosticsSnapshot } from '../../../shared/types/listening-history';
import type { FadeDurationSec } from '../../../shared/types/stage5';
import type { ReplayGainMode } from '../../../shared/types/stage6';
import { getActiveSlotConfig, getAllPresets } from '../../../shared/utils/audio-dsp';
import { REPEAT_MODE_LABELS } from '../../../shared/utils/playback-controls';
import { SegmentedControl } from '../components/SegmentedControl';
import { SettingToggleRow } from '../components/ToggleSwitch';
import {
  buildPlaybackTraceReport,
  exportPlaybackTraceReport,
  playbackTrace,
} from '../player/playback-trace';
import { useConnectState } from '../stores/connect-store';
import { useLibraryState } from '../stores/library-store';
import {
  playerActions,
  useAudioDspState,
  useNativeAudioState,
} from '../stores/player-store';
import {
  describeNativeErrorCode,
  formatVerificationBadge,
} from '../player/native-audio-adapter';
import { uiStore, useUiState } from '../stores/ui-store';

const AboutSection = lazy(() =>
  import('../features/about/AboutSection').then((m) => ({ default: m.AboutSection })),
);
const UserGuideSection = lazy(() =>
  import('../features/user-guide/UserGuideSection').then((m) => ({
    default: m.UserGuideSection,
  })),
);
const UpdateSettingsSection = lazy(() =>
  import('../features/updates/UpdateSettingsSection').then((m) => ({
    default: m.UpdateSettingsSection,
  })),
);

type SettingsSection =
  | 'appearance'
  | 'playback'
  | 'audio'
  | 'library'
  | 'connect'
  | 'privacy'
  | 'updates'
  | 'about'
  | 'diagnostics'
  | 'guide';

const FADE_OPTIONS: FadeDurationSec[] = [0.5, 1, 2, 3];

const DIAGNOSTIC_SCOPE_OPTIONS: ReadonlyArray<{
  id: PlaybackDiagnosticScope;
  label: string;
  desc: string;
}> = [
  {
    id: 'combined',
    label: 'Tổng hợp (Combined)',
    desc: 'Thu thập đầy đủ trạng thái phát nhạc, đĩa than Vinyl và các mốc chuyển bài.',
  },
  {
    id: 'vinyl',
    label: 'Đĩa than (Vinyl)',
    desc: 'Tập trung kiểm tra chuyển động đĩa than, CSS animation và cấu hình hiển thị.',
  },
  {
    id: 'transition',
    label: 'Chuyển bài (Transition)',
    desc: 'Tập trung đo chuỗi thời gian chuyển bài T0–T12 và yêu cầu mạng.',
  },
];

function formatSuggestedTraceFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `doremi-playback-trace-${ymd}-${hms}.json`;
}

function formatTraceDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * M5.2 & M5.5 Settings Page
 * - "Cá nhân hóa" links directly to the unified Profile & Personalization Hub (zero duplicate Appearance UI)
 * - "Phát nhạc" holds real Chuyển bài mượt (Fade In/Out) settings synced two-way with Now Playing
 */
export function SettingsPage() {
  const ui = useUiState();
  const library = useLibraryState();
  const connect = useConnectState();
  const dsp = useAudioDspState();
  const nativeAudio = useNativeAudioState();
  const userAccent = uiStore.getUserAccentPalette();
  const [section, setSection] = useState<SettingsSection>(() => {
    return uiStore.getPendingSettingsSection().section ?? 'playback';
  });
  const [historyDiag, setHistoryDiag] = useState<ListeningHistoryDiagnosticsSnapshot | null>(null);
  const [historyDiagLoading, setHistoryDiagLoading] = useState(false);

  const refreshHistoryDiagnostics = async () => {
    if (!window.losslessApi?.getListeningHistoryDiagnostics) return;
    setHistoryDiagLoading(true);
    try {
      const snap = await window.losslessApi.getListeningHistoryDiagnostics(15);
      setHistoryDiag(snap);
    } finally {
      setHistoryDiagLoading(false);
    }
  };

  useEffect(() => {
    const { section: requested, seq } = uiStore.getPendingSettingsSection();
    if (requested) {
      setSection(requested);
      uiStore.clearPendingSettingsSection(seq);
    }
  }, [ui]);

  const { enabled: fadeEnabled, durationSec: fadeDurationSec } = ui.preferences.transition;
  const audioLab = uiStore.getAudioLabSettings();
  const replayGain = uiStore.getReplayGainSettings();
  const activeEqSlot = getActiveSlotConfig(audioLab);
  const activeEqPreset =
    getAllPresets(audioLab).find((p) => p.id === activeEqSlot.activePresetId) ?? null;
  const isElectronDesktop =
    typeof window !== 'undefined' && Boolean(window.losslessApi);

  const [settingsQuery, setSettingsQuery] = useState('');

  const navItems: Array<{
    id: SettingsSection;
    label: string;
    icon: typeof PlayCircle;
    keywords: string;
  }> = [
    {
      id: 'appearance',
      label: 'Giao diện',
      icon: Palette,
      keywords: 'theme sáng tối dark light system màu sắc accent hình nền blur opacity vinyl đĩa than chuyển động reduced motion',
    },
    {
      id: 'audio',
      label: 'Âm thanh',
      icon: AudioWaveform,
      keywords: 'wasapi shared exclusive pure audio bit perfect dac output thiết bị phát eq equalizer replaygain headroom',
    },
    {
      id: 'playback',
      label: 'Phát nhạc',
      icon: PlayCircle,
      keywords: 'fade chuyển bài mượt shuffle ngẫu nhiên repeat lặp auto continue tự động phát tiếp hàng đợi queue session restore',
    },
    {
      id: 'library',
      label: 'Thư viện',
      icon: FolderOpen,
      keywords: 'thư mục folder scan quét nhạc metadata offline tải xuống download destination',
    },
    {
      id: 'connect',
      label: 'Kết nối',
      icon: Wifi,
      keywords: 'google drive cloud oauth not connect server lan remote tailscale thiết bị từ xa',
    },
    {
      id: 'privacy',
      label: 'Dữ liệu',
      icon: ShieldCheck,
      keywords: 'lịch sử nghe history cache bộ nhớ đệm backup sao lưu restore khôi phục quyền riêng tư',
    },
    {
      id: 'updates',
      label: 'Cập nhật',
      icon: Download,
      keywords: 'cập nhật update phiên bản version github delta channel kênh stable beta dev',
    },
    {
      id: 'about',
      label: 'Về NỐT',
      icon: Info,
      keywords: 'phiên bản version cập nhật update chẩn đoán diagnostics hướng dẫn guide',
    },
  ];

  const normalizedSettingsQuery = settingsQuery.trim().toLowerCase();
  const visibleNavItems = normalizedSettingsQuery
    ? navItems.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedSettingsQuery) ||
          item.keywords.includes(normalizedSettingsQuery),
      )
    : navItems;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 pb-36 pt-2">
      <div>
        <h1 className="not-type-page-title text-[var(--text-primary)]">
          Cài đặt
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[268px_1fr]">
        {/* Left Settings Sidebar */}
        <nav className="lp-glass-panel h-fit space-y-1.5 rounded-[24px] p-3" aria-label="Danh mục cài đặt">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Tìm cài đặt..."
              aria-label="Tìm kiếm cài đặt"
              data-testid="settings-search-input"
              className="lp-surface-input w-full rounded-xl py-2 pl-8 pr-8 text-[12.5px] outline-none"
            />
            {settingsQuery && (
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                aria-label="Xóa tìm kiếm cài đặt"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Direct link to unified Profile & Personalization Hub (M5.2) */}
          <button
            type="button"
            onClick={() => uiStore.openProfileHub()}
            data-testid="settings-open-personalization-btn"
            style={{
              backgroundColor: `rgba(${userAccent.glowRgb}, 0.12)`,
              borderColor: `rgba(${userAccent.glowRgb}, 0.30)`,
            }}
            className="mb-2 flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-[13.5px] font-semibold text-[var(--text-primary)] transition hover:brightness-110"
          >
            <span className="flex items-center gap-3">
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: userAccent.activeHex }} />
              <span>Cá nhân hóa</span>
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
          </button>

          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`settings-nav-${item.id}`}
                onClick={() => setSection(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[13.5px] font-medium transition ${
                  active
                    ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-glass-light)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Content Panel */}
        <div className="lp-glass-panel rounded-[26px] p-7">
          {section === 'appearance' && (
            <div className="space-y-6" data-testid="settings-section-appearance">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                    Giao diện
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                    Chủ đề sáng/tối, màu động theo bìa đĩa, hiệu ứng đĩa than và giảm chuyển động. Đồng bộ trực tiếp với Profile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => uiStore.openProfileHub()}
                  className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold"
                >
                  <span>Mở Profile &amp; Font / Nền</span>
                  <ArrowUpRight className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                </button>
              </div>

              <div className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                    Chế độ nền (Theme)
                  </span>
                  <SegmentedControl<'dark' | 'light' | 'system'>
                    ariaLabel="Chế độ nền giao diện"
                    value={ui.preferences.themeFollowSystem ? 'system' : ui.preferences.themeMode}
                    onChange={(mode) => {
                      if (mode === 'system') {
                        uiStore.updatePreferences({ themeFollowSystem: true });
                      } else {
                        uiStore.updatePreferences({ themeMode: mode, themeFollowSystem: false });
                      }
                    }}
                    options={[
                      { id: 'dark', label: 'Tối (Dark)', testId: 'settings-theme-dark' },
                      { id: 'light', label: 'Sáng (Light)', testId: 'settings-theme-light' },
                      { id: 'system', label: 'Theo hệ thống', testId: 'settings-theme-system' },
                    ]}
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Màu động theo ảnh bìa (Dynamic Album Colors)"
                    description="Tự động điều chỉnh điểm nhấn ánh sáng theo màu sắc của bài hát đang phát."
                    checked={ui.preferences.dynamicAlbumColors}
                    onChange={(next) => uiStore.updatePreferences({ dynamicAlbumColors: next })}
                    accentHex={userAccent.activeHex}
                    testId="settings-dynamic-colors-toggle"
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Hiệu ứng xoay đĩa than (Vinyl Animation)"
                    description="Tôn trọng thiết lập giảm chuyển động của hệ điều hành Windows khi đang bật."
                    checked={ui.preferences.vinylAnimation}
                    onChange={(next) => uiStore.updatePreferences({ vinylAnimation: next })}
                    accentHex={userAccent.activeHex}
                    testId="settings-vinyl-animation-toggle"
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Giảm chuyển động (Reduced Motion)"
                    description="Giảm các chuyển tiếp phức tạp để tiết kiệm GPU trên laptop dòng U."
                    checked={ui.preferences.reducedMotion}
                    onChange={(next) => uiStore.updatePreferences({ reducedMotion: next })}
                    accentHex={userAccent.activeHex}
                    testId="settings-reduced-motion-toggle"
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Ánh sáng nền (Background Effects)"
                    description="Hiệu ứng ánh sáng dịu phía sau giao diện Đang phát và Trang chủ."
                    checked={ui.preferences.backgroundEffects}
                    onChange={(next) => uiStore.updatePreferences({ backgroundEffects: next })}
                    accentHex={userAccent.activeHex}
                    testId="settings-bg-effects-toggle"
                  />
                </div>
              </div>

              {/* NỐT Mini Desktop Floating Player Preferences */}
              {(() => {
                const miniPrefs = {
                  ...DEFAULT_MINI_PLAYER_PREFERENCES,
                  ...(ui.preferences.miniPlayer ?? {}),
                };
                const updateMini = (patch: Partial<typeof miniPrefs>) => {
                  uiStore.updatePreferences({
                    miniPlayer: {
                      ...miniPrefs,
                      ...patch,
                    },
                  });
                };
                return (
                  <div
                    data-testid="settings-mini-player-section"
                    className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                          Trình phát thu nhỏ trên Desktop (NỐT Mini)
                        </h3>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          Điều khiển nhạc qua cửa sổ nổi gọn nhẹ ngay cả khi thu nhỏ cửa sổ chính. Dùng chung một AudioEngine, không ngắt quãng.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="settings-open-mini-player-btn"
                        disabled={!miniPrefs.enabled}
                        onClick={() => {
                          void window.losslessApi?.miniPlayerEnter?.({ minimizeMain: false });
                        }}
                        className="not-control-secondary"
                      >
                        Mở thử NỐT Mini
                      </button>
                    </div>

                    <SettingToggleRow
                      variant="compact"
                      label="Bật NỐT Mini trên Desktop"
                      description="Cho phép mở cửa sổ trình phát thu nhỏ từ thanh phát nhạc hoặc khay hệ thống."
                      checked={miniPrefs.enabled}
                      onChange={(next) => updateMini({ enabled: next })}
                      accentHex={userAccent.activeHex}
                      testId="settings-mini-enabled-toggle"
                    />

                    <div className="border-t border-[var(--border-subtle)] pt-3.5">
                      <SettingToggleRow
                        variant="compact"
                        label="Tự hiện NỐT Mini khi thu nhỏ cửa sổ chính"
                        description="Mặc định tắt để giữ hành vi thu nhỏ Windows quen thuộc; bật nếu bạn muốn chuyển nhanh sang cửa sổ nổi."
                        checked={miniPrefs.autoOnMinimize}
                        disabled={!miniPrefs.enabled}
                        onChange={(next) => updateMini({ autoOnMinimize: next })}
                        accentHex={userAccent.activeHex}
                        testId="settings-mini-auto-minimize-toggle"
                      />
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-3.5">
                      <SettingToggleRow
                        variant="compact"
                        label="Luôn nổi trên cùng (Always on top)"
                        description="Giữ NỐT Mini nổi phía trên các cửa sổ ứng dụng khác."
                        checked={miniPrefs.alwaysOnTop}
                        disabled={!miniPrefs.enabled}
                        onChange={(next) => {
                          updateMini({ alwaysOnTop: next });
                          void window.losslessApi?.miniPlayerSetPin?.(next);
                        }}
                        accentHex={userAccent.activeHex}
                        testId="settings-mini-pin-toggle"
                      />
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-3.5">
                      <SettingToggleRow
                        variant="compact"
                        label="Hít cạnh màn hình (Edge Snapping)"
                        description="Tự căn sát mép vùng làm việc khi kéo NỐT Mini gần cạnh màn hình."
                        checked={miniPrefs.snapToEdges}
                        disabled={!miniPrefs.enabled}
                        onChange={(next) => updateMini({ snapToEdges: next })}
                        accentHex={userAccent.activeHex}
                        testId="settings-mini-snap-toggle"
                      />
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                          Kiểu hiển thị mặc định
                        </span>
                        <div className="flex gap-2">
                          {(
                            [
                              { id: 'standard', label: 'Chuẩn (đầy đủ)' },
                              { id: 'compact', label: 'Siêu gọn (Ultra Compact)' },
                            ] as const
                          ).map((opt) => {
                            const active = miniPrefs.preferredMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!miniPrefs.enabled}
                                data-testid={`settings-mini-mode-${opt.id}`}
                                onClick={() => {
                                  updateMini({ preferredMode: opt.id as MiniPlayerDisplayMode });
                                  void window.losslessApi?.miniPlayerSetMode?.(opt.id as MiniPlayerDisplayMode);
                                }}
                                style={
                                  active
                                    ? {
                                        backgroundColor: `rgba(${userAccent.glowRgb}, 0.18)`,
                                        borderColor: userAccent.activeHex,
                                        color: userAccent.activeHex,
                                      }
                                    : undefined
                                }
                                className={`rounded-xl border px-3 py-1.5 text-[12px] font-medium transition ${
                                  active
                                    ? ''
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {section === 'playback' && (
            <div className="space-y-6" data-testid="settings-section-playback">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                  Phát nhạc
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  Tùy chọn chuyển bài mượt, chế độ mặc định và chính sách khôi phục phiên phát.
                </p>
              </div>

              {/* Real Fade In/Out Transition Control — Two-Way Synced with Now Playing */}
              <div
                data-testid="settings-fade-section"
                className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5"
              >
                <SettingToggleRow
                  variant="compact"
                  label="Chuyển bài mượt (Fade In / Fade Out)"
                  description="Hạ nhẹ âm lượng bài đang phát và tăng mượt khi sang bài mới mà không làm đổi mức âm lượng bạn đã chọn. Đồng bộ hai chiều với nút Fade trên màn hình Đang phát."
                  checked={fadeEnabled}
                  onChange={(next) => uiStore.updateTransitionSettings({ enabled: next })}
                  accentHex={userAccent.activeHex}
                  testId="settings-fade-toggle"
                  leadingIcon={
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                        color: userAccent.activeHex,
                      }}
                    >
                      <AudioWaveform className="h-4.5 w-4.5" />
                    </div>
                  }
                />

                <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                      Thời lượng chuyển mượt
                    </span>
                    <span
                      data-testid="settings-fade-status"
                      className="text-[12px] font-semibold"
                      style={{
                        color: fadeEnabled ? userAccent.activeHex : 'var(--text-muted)',
                      }}
                    >
                      {fadeEnabled ? `Đang bật · ${fadeDurationSec}s` : 'Đang tắt'}
                    </span>
                  </div>

                  <SegmentedControl<`${FadeDurationSec}`>
                    ariaLabel="Thời lượng chuyển mượt"
                    fullWidth
                    className="mt-2.5"
                    value={`${fadeDurationSec}`}
                    onChange={(next) =>
                      uiStore.updateTransitionSettings({
                        enabled: true,
                        durationSec: Number(next) as FadeDurationSec,
                      })
                    }
                    options={FADE_OPTIONS.map((sec) => ({
                      id: `${sec}` as `${FadeDurationSec}`,
                      label: `${sec}s`,
                      testId: `settings-fade-duration-${sec}`,
                    }))}
                  />
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Điều khiển phát nhạc &amp; Hàng đợi
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    Đồng bộ trực tiếp với Mini Player và màn hình Đang phát. Hẹn giờ tắt (Sleep Timer) nằm ngay trong menu tùy chọn của thanh phát nhạc.
                  </p>
                </div>

                <SettingToggleRow
                  variant="compact"
                  label="Phát ngẫu nhiên (Shuffle)"
                  description="Xáo trộn thứ tự các bài trong mục Kế tiếp mà không làm thay đổi thứ tự Playlist đã lưu."
                  checked={ui.shuffle}
                  onChange={(next) => uiStore.setShuffle(next)}
                  accentHex={userAccent.activeHex}
                  testId="settings-shuffle-toggle"
                />

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                      Chế độ lặp (Repeat)
                    </span>
                    <span className="text-[11.5px] font-medium text-[var(--text-muted)]">
                      {REPEAT_MODE_LABELS[ui.repeat]}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {(
                      [
                        { id: 'off', label: 'Tắt' },
                        { id: 'once', label: 'Lặp 1 lần' },
                        { id: 'twice', label: 'Lặp 2 lần' },
                        { id: 'one', label: 'Lặp vô hạn' },
                        { id: 'all', label: 'Lặp tất cả' },
                      ] as const
                    ).map((opt) => {
                      const selected = ui.repeat === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-repeat-${opt.id}`}
                          onClick={() => uiStore.setRepeatMode(opt.id)}
                          style={
                            selected
                              ? {
                                  backgroundColor: `rgba(${userAccent.glowRgb}, 0.2)`,
                                  borderColor: userAccent.activeHex,
                                  color: userAccent.activeHex,
                                }
                              : undefined
                          }
                          className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[12px] font-semibold transition ${
                            selected
                              ? ''
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Tự động chuyển bài (Auto Next)"
                    description="Khi bật, NỐT tự động chuyển sang bài kế tiếp trong hàng đợi. Khi tắt, phát hết bài hiện tại (và các lượt lặp 1/2 lần nếu có) rồi dừng."
                    checked={ui.autoNext}
                    onChange={(next) => uiStore.setAutoNext(next)}
                    accentHex={userAccent.activeHex}
                    testId="settings-auto-next-toggle"
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Tự động phát tiếp khi hết danh sách"
                    description="Khi hàng đợi phát xong và không lặp tất cả, tự động tìm nhạc liên quan trong cùng nguồn và bộ lọc đang nghe."
                    checked={ui.preferences.autoContinueEnabled ?? true}
                    onChange={(next) => uiStore.setAutoContinueEnabled(next)}
                    accentHex={userAccent.activeHex}
                    testId="settings-auto-continue-toggle"
                  />
                </div>
              </div>

              {nativeAudio.capabilities.enabled && (
                <div
                  data-testid="settings-native-audio-section"
                  className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Native Audio Output (Experimental · NRC-03/04)
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        Giải mã Rust (FLAC/ALAC/WAV) và đầu ra WASAPI trên Windows. Mặc định tắt; giữ nguyên Existing Engine làm fallback.
                      </p>
                    </div>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      {nativeAudio.activeEngine === 'native'
                        ? formatVerificationBadge(nativeAudio.signalPath?.verification)
                        : 'Existing Engine'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'existing', label: 'Existing Engine (Web Audio)' },
                        { id: 'native', label: 'Native Audio — Experimental' },
                      ] as const
                    ).map((opt) => {
                      const selected = nativeAudio.requestedEngine === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-engine-${opt.id}`}
                          onClick={() => void playerActions.setPlaybackEngineMode(opt.id)}
                          style={
                            selected
                              ? {
                                  backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                                  borderColor: `rgba(${userAccent.glowRgb}, 0.45)`,
                                  color: userAccent.activeHex,
                                }
                              : undefined
                          }
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition ${
                            selected
                              ? ''
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {nativeAudio.requestedEngine === 'native' && (
                    <div className="space-y-3.5 border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="native-output-device-select"
                          className="text-[12.5px] font-medium text-[var(--text-secondary)]"
                        >
                          Thiết bị đầu ra (WASAPI)
                        </label>
                        <button
                          type="button"
                          data-testid="settings-native-refresh-devices"
                          onClick={() => void playerActions.refreshNativeOutputDevices()}
                          className="text-[11.5px] font-medium text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                        >
                          Làm mới thiết bị
                        </button>
                      </div>
                      <select
                        id="native-output-device-select"
                        data-testid="settings-native-device-select"
                        value={nativeAudio.selectedDeviceId ?? ''}
                        onChange={(e) =>
                          void playerActions.selectNativeOutputDevice(e.target.value || null)
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] focus:outline-none"
                      >
                        <option value="">System Default (Thiết bị mặc định Windows)</option>
                        {nativeAudio.outputDevices.map((dev) => (
                          <option key={dev.id} value={dev.id}>
                            {dev.name}
                            {dev.isDefault ? ' (Default)' : ''}
                          </option>
                        ))}
                      </select>

                      <div className="space-y-2">
                        <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
                          Chế độ WASAPI
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                          {(
                            [
                              { id: 'shared', label: 'WASAPI Shared' },
                              { id: 'exclusive', label: 'WASAPI Exclusive (Opt-in)' },
                            ] as const
                          ).map((modeOpt) => {
                            const selected = nativeAudio.requestedOutputMode === modeOpt.id;
                            const supported =
                              nativeAudio.capabilities.outputModes[modeOpt.id] !== 'unsupported';
                            return (
                              <button
                                key={modeOpt.id}
                                type="button"
                                disabled={!supported}
                                data-testid={`settings-native-mode-${modeOpt.id}`}
                                onClick={() =>
                                  void playerActions.setNativeOutputMode(
                                    modeOpt.id,
                                    modeOpt.id === 'exclusive' && nativeAudio.pureAudioRequested
                                      ? 'stop'
                                      : 'shared',
                                  )
                                }
                                style={
                                  selected
                                    ? {
                                        backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                                        borderColor: `rgba(${userAccent.glowRgb}, 0.45)`,
                                        color: userAccent.activeHex,
                                      }
                                    : undefined
                                }
                                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                  selected
                                    ? ''
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {selected && <Check className="h-3.5 w-3.5" />}
                                <span>{modeOpt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        {nativeAudio.requestedOutputMode === 'exclusive' && (
                          <p className="text-[11.5px] text-[var(--text-muted)]">
                            Exclusive Mode giữ quyền truy cập trực tiếp thiết bị phát và có thể tạm ngăn ứng dụng khác phát âm thanh trên cùng endpoint.
                          </p>
                        )}
                      </div>

                      {nativeAudio.capabilities.pureAudio !== 'unsupported' && (
                        <div className="border-t border-[var(--border-subtle)] pt-3">
                          <SettingToggleRow
                            variant="compact"
                            label="Pure Audio (Experimental)"
                            description="Digital gain = 1.0, bỏ qua EQ, ReplayGain và Fade; yêu cầu WASAPI Exclusive khớp định dạng gốc."
                            checked={nativeAudio.pureAudioRequested}
                            onChange={(next) => void playerActions.setNativePureAudio(next)}
                            accentHex={userAccent.activeHex}
                            testId="settings-native-pure-audio-toggle"
                          />
                          {nativeAudio.pureAudioConflict && (
                            <p
                              data-testid="settings-native-pure-conflict"
                              className="mt-1.5 text-[11.5px] text-amber-600 dark:text-amber-300"
                            >
                              {nativeAudio.pureAudioConflict}
                            </p>
                          )}
                        </div>
                      )}

                      {(nativeAudio.lastFallbackReason || nativeAudio.lastErrorCode) && (
                        <p
                          data-testid="settings-native-status-note"
                          className="text-[11.5px] text-[var(--text-muted)]"
                        >
                          {nativeAudio.lastFallbackReason ||
                            (nativeAudio.lastErrorCode
                              ? describeNativeErrorCode(nativeAudio.lastErrorCode)
                              : '')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4 text-[12.5px] text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">Khôi phục phiên phát (Session Restore)</p>
                <p className="mt-1">
                  NỐT lưu vị trí phát, hàng đợi thủ công và chế độ phát khi đóng ứng dụng, và luôn khởi động lại ở trạng thái <strong>tạm dừng</strong> để không tự phát âm thanh ngoài ý muốn.
                </p>
              </div>
            </div>
          )}

          {section === 'audio' && (
            <div className="space-y-6" data-testid="settings-section-audio">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                  Âm thanh
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  Cân bằng âm lượng ReplayGain, bộ xử lý Audio Lab DSP và đường truyền âm thanh.
                </p>
              </div>

              <div
                data-testid="settings-audio-lab-section"
                className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5"
              >
                <SettingToggleRow
                  variant="compact"
                  label="Audio Lab / Equalizer DSP"
                  description="Chuỗi lọc Web Audio Graphic 10-band & Parametric 8-band chạy hoàn toàn offline mà không thay đổi file nhạc gốc."
                  checked={audioLab.enabled}
                  onChange={(next) => uiStore.setAudioLabEnabled(next)}
                  accentHex={userAccent.activeHex}
                  testId="settings-eq-toggle"
                  leadingIcon={
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                        color: userAccent.activeHex,
                      }}
                    >
                      <SlidersHorizontal className="h-4.5 w-4.5" />
                    </div>
                  }
                />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-[12.5px]">
                  <div className="space-y-0.5">
                    <p
                      data-testid="settings-eq-preset-summary"
                      className="font-medium text-[var(--text-primary)]"
                    >
                      Preset hiện tại:{' '}
                      <span style={{ color: userAccent.activeHex }}>
                        {activeEqPreset ? activeEqPreset.name : 'Tùy chỉnh'}
                      </span>{' '}
                      · Slot {audioLab.activeSlot} ·{' '}
                      {activeEqSlot.mode === 'parametric' ? 'Parametric 8-Band' : 'Graphic 10-Band'}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      {!isElectronDesktop
                        ? 'Preview Mode · Desktop Playback Unavailable (lưu cấu hình cục bộ)'
                        : dsp.mode === 'dsp' && dsp.contextState === 'running'
                          ? `Web Audio DSP Active · ${Number((dsp.sampleRate / 1000).toFixed(1))} kHz`
                          : dsp.mode === 'error'
                            ? `DSP Error Fallback: ${dsp.lastError || 'Phát trực tiếp'}`
                            : 'DSP sẵn sàng khi phát file nhạc cục bộ'}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="settings-open-audio-lab-btn"
                    onClick={() => uiStore.navigate('audio-lab')}
                    style={{
                      backgroundColor: `rgba(${userAccent.glowRgb}, 0.14)`,
                      borderColor: `rgba(${userAccent.glowRgb}, 0.35)`,
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-[12.5px] font-semibold text-[var(--text-primary)] transition hover:brightness-110"
                  >
                    <span>Mở Audio Lab</span>
                    <ArrowUpRight className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                  </button>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <SettingToggleRow
                    variant="compact"
                    label="Auto Headroom (Bù khoảng dự trữ EQ)"
                    description="Tự động hạ nhẹ Preamp tương ứng mức tăng dương lớn nhất của EQ nhằm giảm nguy cơ clipping."
                    checked={activeEqSlot.autoHeadroom}
                    onChange={(next) => uiStore.setEqAutoHeadroom(next)}
                    accentHex={userAccent.activeHex}
                    testId="settings-auto-headroom-toggle"
                  />
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                      ReplayGain (Cân bằng âm lượng từ tag file gốc)
                    </span>
                    <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                      {replayGain.mode === 'off'
                        ? 'Đang tắt'
                        : replayGain.mode === 'album'
                          ? 'Chế độ Album'
                          : 'Chế độ Track'}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'off', label: 'Tắt' },
                        { id: 'track', label: 'Track' },
                        { id: 'album', label: 'Album' },
                      ] as Array<{ id: ReplayGainMode; label: string }>
                    ).map((opt) => {
                      const selected = replayGain.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-rg-${opt.id}`}
                          onClick={() => uiStore.updateReplayGainSettings({ mode: opt.id })}
                          style={
                            selected
                              ? {
                                  backgroundColor: `rgba(${userAccent.glowRgb}, 0.2)`,
                                  borderColor: userAccent.activeHex,
                                  color: userAccent.activeHex,
                                }
                              : undefined
                          }
                          className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[12.5px] font-semibold transition ${
                            selected
                              ? ''
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <SettingToggleRow
                      variant="compact"
                      label="Chống clipping ReplayGain"
                      description="Giới hạn mức khuếch đại dương theo thông số peak của bài hát để tránh vỡ tiếng."
                      checked={replayGain.preventClipping}
                      onChange={(next) =>
                        uiStore.updateReplayGainSettings({ preventClipping: next })
                      }
                      accentHex={userAccent.activeHex}
                      testId="settings-rg-clipping-toggle"
                    />
                  </div>
                </div>
              </div>

              {nativeAudio.capabilities.enabled && (
                <div
                  data-testid="settings-native-audio-section"
                  className="space-y-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Native Audio Output (Experimental · NRC-03/04)
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        Giải mã Rust (FLAC/ALAC/WAV) và đầu ra WASAPI trên Windows. Mặc định tắt; giữ nguyên Existing Engine làm fallback.
                      </p>
                    </div>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      {nativeAudio.activeEngine === 'native'
                        ? formatVerificationBadge(nativeAudio.signalPath?.verification)
                        : 'Existing Engine'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'existing', label: 'Existing Engine (Web Audio)' },
                        { id: 'native', label: 'Native Audio — Experimental' },
                      ] as const
                    ).map((opt) => {
                      const selected = nativeAudio.requestedEngine === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-engine-${opt.id}`}
                          onClick={() => void playerActions.setPlaybackEngineMode(opt.id)}
                          style={
                            selected
                              ? {
                                  backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                                  borderColor: `rgba(${userAccent.glowRgb}, 0.45)`,
                                  color: userAccent.activeHex,
                                }
                              : undefined
                          }
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition ${
                            selected
                              ? ''
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {nativeAudio.requestedEngine === 'native' && (
                    <div className="space-y-3.5 border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="native-output-device-select"
                          className="text-[12.5px] font-medium text-[var(--text-secondary)]"
                        >
                          Thiết bị đầu ra (WASAPI)
                        </label>
                        <button
                          type="button"
                          data-testid="settings-native-refresh-devices"
                          onClick={() => void playerActions.refreshNativeOutputDevices()}
                          className="text-[11.5px] font-medium text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                        >
                          Làm mới thiết bị
                        </button>
                      </div>
                      <select
                        id="native-output-device-select"
                        data-testid="settings-native-device-select"
                        value={nativeAudio.selectedDeviceId ?? ''}
                        onChange={(e) =>
                          void playerActions.selectNativeOutputDevice(e.target.value || null)
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] focus:outline-none"
                      >
                        <option value="">System Default (Thiết bị mặc định Windows)</option>
                        {nativeAudio.outputDevices.map((dev) => (
                          <option key={dev.id} value={dev.id}>
                            {dev.name}
                            {dev.isDefault ? ' (Default)' : ''}
                          </option>
                        ))}
                      </select>

                      <div className="space-y-2">
                        <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
                          Chế độ WASAPI
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                          {(
                            [
                              { id: 'shared', label: 'WASAPI Shared' },
                              { id: 'exclusive', label: 'WASAPI Exclusive (Opt-in)' },
                            ] as const
                          ).map((modeOpt) => {
                            const selected = nativeAudio.requestedOutputMode === modeOpt.id;
                            const supported =
                              nativeAudio.capabilities.outputModes[modeOpt.id] !== 'unsupported';
                            return (
                              <button
                                key={modeOpt.id}
                                type="button"
                                disabled={!supported}
                                data-testid={`settings-native-mode-${modeOpt.id}`}
                                onClick={() =>
                                  void playerActions.setNativeOutputMode(
                                    modeOpt.id,
                                    modeOpt.id === 'exclusive' && nativeAudio.pureAudioRequested
                                      ? 'stop'
                                      : 'shared',
                                  )
                                }
                                style={
                                  selected
                                    ? {
                                        backgroundColor: `rgba(${userAccent.glowRgb}, 0.16)`,
                                        borderColor: `rgba(${userAccent.glowRgb}, 0.45)`,
                                        color: userAccent.activeHex,
                                      }
                                    : undefined
                                }
                                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                  selected
                                    ? ''
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {selected && <Check className="h-3.5 w-3.5" />}
                                <span>{modeOpt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        {nativeAudio.requestedOutputMode === 'exclusive' && (
                          <p className="text-[11.5px] text-[var(--text-muted)]">
                            Exclusive Mode giữ quyền truy cập trực tiếp thiết bị phát và có thể tạm ngăn ứng dụng khác phát âm thanh trên cùng endpoint.
                          </p>
                        )}
                      </div>

                      {nativeAudio.capabilities.pureAudio !== 'unsupported' && (
                        <div className="border-t border-[var(--border-subtle)] pt-3">
                          <SettingToggleRow
                            variant="compact"
                            label="Pure Audio (Experimental)"
                            description="Digital gain = 1.0, bỏ qua EQ, ReplayGain và Fade; yêu cầu WASAPI Exclusive khớp định dạng gốc."
                            checked={nativeAudio.pureAudioRequested}
                            onChange={(next) => void playerActions.setNativePureAudio(next)}
                            accentHex={userAccent.activeHex}
                            testId="settings-native-pure-audio-toggle"
                          />
                          {nativeAudio.pureAudioConflict && (
                            <p
                              data-testid="settings-native-pure-conflict"
                              className="mt-1.5 text-[11.5px] text-amber-600 dark:text-amber-300"
                            >
                              {nativeAudio.pureAudioConflict}
                            </p>
                          )}
                        </div>
                      )}

                      {(nativeAudio.lastFallbackReason || nativeAudio.lastErrorCode) && (
                        <p
                          data-testid="settings-native-status-note"
                          className="text-[11.5px] text-[var(--text-muted)]"
                        >
                          {nativeAudio.lastFallbackReason ||
                            (nativeAudio.lastErrorCode
                              ? describeNativeErrorCode(nativeAudio.lastErrorCode)
                              : '')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4 text-[12.5px] text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">Độ trung thực chuỗi phát nhạc</p>
                <p className="mt-1">
                  Tệp nguồn (FLAC/ALAC/WAV) → Giải mã nguyên bản → Tầng DSP (chỉ chạy khi bật Audio Lab / ReplayGain) → Bộ trộn âm thanh hệ điều hành Windows (Electron Audio Output).
                </p>
              </div>
            </div>
          )}

          {section === 'library' && (
            <div className="space-y-5" data-testid="settings-section-library">
              <GoogleDriveSettingsSection />
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                    Thư viện
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                    Quản lý thư mục nguồn, theo dõi thay đổi tự động và xử lý tệp bị thiếu mà không xóa tệp nhạc gốc.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => uiStore.navigate('library')}
                  className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold"
                >
                  <span>Mở Thư viện nhạc</span>
                  <ArrowUpRight className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-5 text-[13px]">
                <div>
                  <span className="text-[var(--text-muted)]">Số thư mục nguồn đang theo dõi:</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">{library.roots.length} thư mục</p>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Tổng bản thu trong danh mục cục bộ:</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">{library.tracks.length} bản thu</p>
                </div>
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <span className="text-[var(--text-muted)]">Đường dẫn cơ sở dữ liệu SQLite (chỉ đọc thông tin):</span>
                  <p className="font-mono-tabular mt-1 break-all text-[12px] text-[var(--text-primary)]">
                    {library.databasePath ||
                      'Chạy trong ứng dụng desktop Electron để hiển thị đường dẫn userData SQLite thực tế.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {section === 'connect' && (
            <div className="space-y-5" data-testid="settings-section-connect">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                    Kết nối (NỐT Connect)
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                    Phát nhạc nguyên bản từ máy tính Host qua mạng LAN hoặc Remote HTTPS. Mặc định luôn tắt cho đến khi bạn chủ động bật.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="settings-open-connect-btn"
                  onClick={() => uiStore.navigate('server')}
                  style={{
                    backgroundColor: `rgba(${userAccent.glowRgb}, 0.14)`,
                    borderColor: `rgba(${userAccent.glowRgb}, 0.35)`,
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-[12.5px] font-semibold text-[var(--text-primary)] transition hover:brightness-110"
                >
                  <span>Mở NỐT Connect</span>
                  <ArrowUpRight className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-5 text-[13px]">
                <div>
                  <span className="text-[var(--text-muted)]">Trạng thái Máy chủ (Host):</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {connect.hostSnapshot?.state === 'ACTIVE' || connect.hostSnapshot?.state === 'STANDBY'
                      ? 'Đang chạy'
                      : 'Đang tắt'}{' '}
                    ·{' '}
                    {connect.hostSnapshot?.authorizedDevices.length ?? 0} thiết bị đã ghép nối
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">Trạng thái Máy khách (Client):</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {connect.clientSnapshot?.status === 'connected' && connect.clientSnapshot.activeHost
                      ? `Đã kết nối tới ${connect.clientSnapshot.activeHost.displayName}`
                      : 'Chưa kết nối tới Host'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-5" data-testid="settings-section-privacy">
              <div>
                <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
                  Dữ liệu &amp; quyền riêng tư
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  Toàn bộ thư viện, lịch sử nghe và tùy chọn cá nhân hóa được lưu cục bộ trên máy Windows — không tài khoản bắt buộc, không telemetry tự động.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5 space-y-4">
                <SettingToggleRow
                  variant="compact"
                  label="Cá nhân hóa gợi ý từ lịch sử nghe"
                  description="Cho phép NỐT dùng lịch sử nghe và Yêu thích trên máy này để xếp hạng gợi ý & Tự động phát tiếp. Khi tắt, gợi ý chỉ dựa trên metadata bài hát và lịch sử nghe vẫn được giữ nguyên."
                  checked={ui.preferences.historyPersonalizationEnabled !== false}
                  onChange={(next) => void uiStore.setHistoryPersonalizationEnabled(next)}
                  accentHex={userAccent.activeHex}
                  testId="settings-history-personalization-toggle"
                />
                <SettingToggleRow
                  variant="compact"
                  label="Nghe riêng tư (Private Listening)"
                  description="Khi bật, NỐT tạm dừng ghi nhận mọi phiên nghe mới (cả ở trình phát và SQLite Main Process) mà không xóa lịch sử đã lưu trước đó."
                  checked={ui.preferences.historyPersonalizationEnabled === false}
                  onChange={(next) => void uiStore.setHistoryPersonalizationEnabled(!next)}
                  accentHex={userAccent.activeHex}
                  testId="settings-private-listening-toggle"
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">Sao lưu &amp; Khôi phục dữ liệu</p>
                <p className="mt-1">
                  Dữ liệu cốt lõi được lưu tại{' '}
                  <span className="font-mono-tabular text-[var(--text-primary)]">library.db</span> (SQLite v11) cùng bản sao lưu snapshot tự động trước nâng cấp.
                </p>
              </div>

              <div
                className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5 space-y-3"
                data-testid="settings-listening-history-diagnostics"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Chẩn đoán Lịch sử nghe (ECU-02 QA)
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Kiểm tra sự kiện v11, nguồn phát, engine, thời lượng thực và trạng thái Nghe riêng tư.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-history-diag-refresh-btn"
                    onClick={() => void refreshHistoryDiagnostics()}
                    disabled={historyDiagLoading}
                    className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold"
                  >
                    {historyDiagLoading ? 'Đang tải...' : 'Làm mới'}
                  </button>
                </div>
                {historyDiag && (
                  <div className="space-y-2 text-[12px]">
                    <div className="flex flex-wrap gap-3 text-[var(--text-secondary)]">
                      <span>Tổng sự kiện: <strong className="text-[var(--text-primary)]">{historyDiag.totalEventsCount}</strong></span>
                      <span>ECU v11: <strong className="text-[var(--text-primary)]">{historyDiag.ecuV11EventsCount}</strong></span>
                      <span>Legacy backfill: <strong className="text-[var(--text-primary)]">{historyDiag.legacyBackfillCount}</strong></span>
                      <span>Private Listening: <strong className="text-[var(--text-primary)]">{historyDiag.privateListeningEnabled ? 'BẬT' : 'TẮT'}</strong></span>
                    </div>
                    {historyDiag.recentEvents.length > 0 ? (
                      <div className="max-h-56 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-black/20 p-2 space-y-1.5">
                        {historyDiag.recentEvents.map((ev) => (
                          <div
                            key={ev.eventId}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[var(--text-primary)]">
                                {ev.trackTitle} {ev.artist ? `— ${ev.artist}` : ''}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {ev.sourceType} · {ev.playbackEngine} · {ev.outputMode} ·{' '}
                                {ev.sourceCodec ?? '?'} {ev.sourceSampleRateHz ? `${ev.sourceSampleRateHz}Hz` : ''}{' '}
                                {ev.sourceBitDepth ? `${ev.sourceBitDepth}bit` : ''} ·{' '}
                                Bit-Perfect: {ev.bitPerfectVerified === true ? 'Verified' : 'Unverified'}
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono-tabular text-[11px]">
                              <span className="text-[var(--text-primary)]">
                                {Math.round(ev.actualListenedMs / 1000)}s
                              </span>{' '}
                              · {ev.qualifiedPlay ? 'Qualified' : 'Partial'} ·{' '}
                              {ev.isFinalized ? 'Final' : 'Open'}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--text-muted)]">Chưa có sự kiện nào được ghi nhận.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'updates' && (
            <Suspense
              fallback={
                <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
                  Đang tải thông tin cập nhật...
                </div>
              }
            >
              <UpdateSettingsSection />
            </Suspense>
          )}

          {section === 'about' && (
            <div className="space-y-5" data-testid="settings-section-about">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid="settings-open-guide-btn"
                  onClick={() => setSection('guide')}
                  className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Hướng dẫn sử dụng offline</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-playback-open-diagnostics-btn"
                  onClick={() => setSection('diagnostics')}
                  className="lp-btn-ghost inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold"
                >
                  <Activity className="h-3.5 w-3.5" style={{ color: userAccent.activeHex }} />
                  <span>Chẩn đoán phát nhạc (Dev)</span>
                </button>
              </div>
              <Suspense
                fallback={
                  <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
                    Đang tải thông tin giới thiệu...
                  </div>
                }
              >
                <AboutSection onOpenGuide={() => setSection('guide')} />
              </Suspense>
            </div>
          )}

          {section === 'diagnostics' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSection('about')}
                className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium"
              >
                ← Quay lại Giới thiệu &amp; trợ giúp
              </button>
              <PlaybackDiagnosticsPanel
                accentHex={userAccent.activeHex}
                glowRgb={userAccent.glowRgb}
                isElectronDesktop={isElectronDesktop}
              />
            </div>
          )}

          {section === 'guide' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSection('about')}
                className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium"
              >
                ← Quay lại Giới thiệu &amp; trợ giúp
              </button>
              <Suspense
                fallback={
                  <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
                    Đang tải Hướng dẫn sử dụng...
                  </div>
                }
              >
                <UserGuideSection />
              </Suspense>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PlaybackDiagnosticsPanel({
  accentHex,
  glowRgb,
  isElectronDesktop,
}: {
  accentHex: string;
  glowRgb: string;
  isElectronDesktop: boolean;
}) {
  const snap = useSyncExternalStore(
    playbackTrace.subscribe,
    playbackTrace.getSnapshot,
    playbackTrace.getSnapshot,
  );
  const [selectedScope, setSelectedScope] = useState<PlaybackDiagnosticScope>(snap.scope ?? 'combined');
  const ui = useUiState();
  const osReducedMotion =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  const [, setTick] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (snap.state === 'recording') {
      setSelectedScope(snap.scope);
    }
  }, [snap.scope, snap.state]);

  // Bounded 500ms UI duration ticker ONLY while actively recording and this panel is mounted
  useEffect(() => {
    if (snap.state !== 'recording') {
      return;
    }
    const timer = setInterval(() => {
      setTick((v) => (v + 1) % 10_000);
    }, 500);
    return () => clearInterval(timer);
  }, [snap.state]);

  const liveElapsedMs =
    snap.state === 'recording' && snap.startedAt
      ? Math.max(snap.elapsedMs, Date.now() - Date.parse(snap.startedAt))
      : snap.elapsedMs;

  const statusMeta =
    snap.state === 'recording'
      ? {
          label: 'Đang ghi (Recording)',
          badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
        }
      : snap.state === 'stopped'
        ? {
            label: 'Đã dừng (Stopped)',
            badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
          }
        : {
            label: 'Chờ ghi (Idle)',
            badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
          };

  const handleStart = () => {
    if (
      snap.hasUnsavedSession &&
      typeof window !== 'undefined' &&
      !window.confirm(
        'Phiên chẩn đoán hiện tại chưa được xuất JSON. Bắt đầu phiên mới sẽ xóa dữ liệu phiên cũ. Tiếp tục?',
      )
    ) {
      return;
    }
    setExportFeedback(null);
    playbackTrace.start({ scope: selectedScope });
  };

  const handleStop = () => {
    playbackTrace.stop();
  };

  const handleMarkIssue = () => {
    if (!playbackTrace.isRecording()) return;
    playbackTrace.add('user-observed-interruption', {}, 'user');
    setExportFeedback({
      tone: 'info',
      text: 'Đã ghi nhận mốc đánh dấu sự cố vào phiên hiện tại.',
    });
  };

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportFeedback(null);
    try {
      const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
      const suggestedFileName = formatSuggestedTraceFileName(new Date());

      const [hostSettled, clientSettled] = await Promise.allSettled([
        api?.connectGetHostSnapshot?.() ?? Promise.resolve(null),
        api?.connectGetClientDiagnostics?.() ?? Promise.resolve(null),
      ]);
      const hostData = hostSettled.status === 'fulfilled' ? hostSettled.value : null;
      const clientData = clientSettled.status === 'fulfilled' ? clientSettled.value : null;

      if (isElectronDesktop && api?.exportPlaybackDiagnosticsJson) {
        const res = await exportPlaybackTraceReport({
          host: hostData?.diagnostics ?? null,
          client: clientData ?? null,
          blockerActive: hostData?.power?.blockerActive ?? null,
          suggestedFileName,
        });
        if (res.canceled) {
          setExportFeedback({ tone: 'info', text: 'Đã hủy lưu tệp JSON.' });
        } else if (res.error) {
          setExportFeedback({
            tone: 'error',
            text: `Không thể xuất tệp chẩn đoán (${res.error}).`,
          });
        } else {
          setExportFeedback({
            tone: 'success',
            text: `Đã xuất tệp chẩn đoán thành công (${suggestedFileName}).`,
          });
        }
        return;
      }

      // Non-Electron web preview fallback
      const report = buildPlaybackTraceReport(
        hostData?.diagnostics ?? null,
        clientData ?? null,
        hostData?.power?.blockerActive ?? null,
        null,
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = suggestedFileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (snap.state === 'stopped' && snap.sessionId) {
        playbackTrace.markExported();
      }
      setExportFeedback({
        tone: 'success',
        text: `Đã tải xuống ${suggestedFileName}.`,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div data-testid="playback-diagnostics-panel" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[var(--text-primary)]">
            Chẩn đoán phát nhạc (Playback Diagnostics)
          </h2>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Ghi dữ liệu chẩn đoán phát nhạc, hiệu năng và hiển thị để hỗ trợ xử lý sự cố.
          </p>
        </div>

        <span
          data-testid="playback-diagnostics-status"
          data-recorder-state={snap.state}
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[12px] font-semibold ${statusMeta.badgeClass}`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              snap.state === 'recording'
                ? 'animate-pulse bg-emerald-400'
                : snap.state === 'stopped'
                  ? 'bg-amber-400'
                  : 'bg-[var(--text-muted)]'
            }`}
          />
          {statusMeta.label}
        </span>
      </div>

      {/* Scope Selection */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">
            Phạm vi ghi nhận (Diagnostic Scope)
          </span>
          {snap.state === 'recording' && (
            <span className="text-[11.5px] text-[var(--text-muted)]">
              Dừng phiên hiện tại nếu muốn đổi phạm vi ghi
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {DIAGNOSTIC_SCOPE_OPTIONS.map((opt) => {
            const active = (snap.state === 'recording' ? snap.scope : selectedScope) === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={snap.state === 'recording'}
                data-testid={`playback-diagnostics-scope-${opt.id}`}
                onClick={() => setSelectedScope(opt.id)}
                style={
                  active
                    ? {
                        backgroundColor: `rgba(${glowRgb}, 0.16)`,
                        borderColor: accentHex,
                      }
                    : undefined
                }
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                } disabled:cursor-not-allowed disabled:opacity-65`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                    {opt.label}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: accentHex }} />}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Session Counters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4">
          <p className="text-[11.5px] text-[var(--text-muted)]">Mã phiên (Session ID)</p>
          <p
            data-testid="playback-diagnostics-session-id"
            className="font-mono-tabular mt-1 truncate text-[13px] font-semibold text-[var(--text-primary)]"
            title={snap.sessionId ?? 'Chưa khởi tạo'}
          >
            {snap.sessionId ?? 'Chưa khởi tạo'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4">
          <p className="text-[11.5px] text-[var(--text-muted)]">Thời lượng phiên</p>
          <p
            data-testid="playback-diagnostics-duration"
            className="font-mono-tabular mt-1 text-[16px] font-semibold text-[var(--text-primary)]"
          >
            {formatTraceDurationMs(liveElapsedMs)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Giới hạn tự động: 15:00</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4">
          <p className="text-[11.5px] text-[var(--text-muted)]">Số sự kiện đã ghi</p>
          <p
            data-testid="playback-diagnostics-event-count"
            className="font-mono-tabular mt-1 text-[16px] font-semibold text-[var(--text-primary)]"
          >
            {snap.eventCount}
          </p>
          <p className="font-mono-tabular mt-0.5 text-[11px] text-[var(--text-muted)]">
            Phát: {snap.playbackEventCount} · Vinyl: {snap.vinylEventCount} · Chuyển bài: {snap.transitionEventCount}
          </p>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={snap.state === 'recording'}
          data-testid="playback-diagnostics-start-btn"
          onClick={handleStart}
          style={
            snap.state !== 'recording'
              ? {
                  backgroundColor: accentHex,
                  color: '#FFFFFF',
                }
              : undefined
          }
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:border disabled:border-[var(--border-subtle)] disabled:bg-[var(--bg-elevated)] disabled:text-[var(--text-muted)]"
        >
          <PlayCircle className="h-4 w-4" />
          <span>{snap.state === 'stopped' ? 'Bắt đầu phiên mới' : 'Bắt đầu ghi'}</span>
        </button>

        <button
          type="button"
          disabled={snap.state !== 'recording'}
          data-testid="playback-diagnostics-stop-btn"
          onClick={handleStop}
          className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2.5 text-[13px] font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:border-[var(--border-subtle)] disabled:bg-[var(--bg-elevated)] disabled:text-[var(--text-muted)]"
        >
          <Square className="h-3.5 w-3.5" />
          <span>Dừng ghi</span>
        </button>

        <button
          type="button"
          disabled={snap.state !== 'recording'}
          data-testid="playback-diagnostics-mark-btn"
          onClick={handleMarkIssue}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Flag className="h-3.5 w-3.5" />
          <span>Đánh dấu sự cố</span>
        </button>

        <button
          type="button"
          disabled={isExporting}
          data-testid="playback-diagnostics-export-btn"
          onClick={() => void handleExport()}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass-light)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Download className="h-4 w-4" />
          <span>{isExporting ? 'Đang xuất...' : 'Xuất JSON'}</span>
        </button>
      </div>

      {exportFeedback && (
        <div
          data-testid="playback-diagnostics-feedback"
          className={`rounded-2xl border p-3.5 text-[12.5px] ${
            exportFeedback.tone === 'success'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
              : exportFeedback.tone === 'error'
                ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                : 'border-[var(--border-glass)] bg-[var(--surface-glass-light)] text-[var(--text-secondary)]'
          }`}
        >
          {exportFeedback.text}
        </div>
      )}

      {/* Explicit Empty-Session / Recording Guidance / Truncation Banner */}
      {snap.state === 'recording' && snap.eventCount === 0 ? (
        <div
          data-testid="playback-diagnostics-recording-hint"
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-[12.5px] text-emerald-200"
        >
          Phiên ghi đang hoạt động. Bạn có thể rời trang Cài đặt để phát nhạc cục bộ/từ xa và mở <strong>Focus Vinyl</strong> — bộ ghi sẽ tiếp tục thu thập dữ liệu ngầm cho tới khi bạn quay lại bấm <strong>Dừng ghi</strong>.
        </div>
      ) : (snap.sessionId === null || snap.eventCount === 0) ? (
        <div
          data-testid="playback-diagnostics-empty-warning"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-[12.5px] text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div className="space-y-1">
            <p className="font-semibold">Chưa có dữ liệu phiên phát nhạc nào được ghi nhận</p>
            <p className="text-amber-100/85">
              Hãy bấm <strong>Bắt đầu ghi</strong>, sau đó mở bài hát hoặc vào chế độ Focus Vinyl để thu thập sự kiện thực tế rồi quay lại bấm <strong>Dừng ghi</strong> và <strong>Xuất JSON</strong>. Nếu xuất ngay bây giờ, tệp chỉ chứa ảnh chụp kết nối (không chứa sự kiện phát nhạc hay Vinyl).
            </p>
          </div>
        </div>
      ) : null}

      {snap.truncated && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[12px] text-amber-200">
          Phiên ghi đã chạm ngưỡng giới hạn an toàn bộ nhớ ({snap.warningCode === 'SESSION_TIME_LIMIT' ? 'tối đa 15 phút' : 'tối đa 1.024 sự kiện'}; gộp {snap.coalescedEventCount}, lược bớt {snap.droppedEventCount} mẫu lặp). Các mốc chuyển bài và trạng thái chính vẫn được ưu tiên giữ lại.
        </div>
      )}

      <M07ExperimentalUatSection accentHex={uiStore.getUserAccentPalette().activeHex} />

      {/* Quick Read-Only Runtime Policy Summary for Vinyl Troubleshooting */}
      <div
        data-testid="playback-diagnostics-vinyl-policy-summary"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4 text-[12px] text-[var(--text-secondary)]"
      >
        <p className="font-semibold text-[var(--text-primary)]">
          Kiểm tra nhanh cấu hình chuyển động đĩa than trên máy này
        </p>
        <p className="font-mono-tabular mt-1 text-[11.5px] text-[var(--text-muted)]">
          Animation đĩa than: <strong className="text-[var(--text-primary)]">{ui.preferences.vinylAnimation ? 'Bật' : 'Tắt'}</strong>
          {' · '}
          Reduced Motion (NỐT): <strong className="text-[var(--text-primary)]">{ui.preferences.reducedMotion ? 'Bật' : 'Tắt'}</strong>
          {' · '}
          Windows Reduced Motion (OS): <strong className="text-[var(--text-primary)]">{osReducedMotion ? 'Đang bật (chặn quay đĩa)' : 'Tắt'}</strong>
          {' · '}
          Chế độ giao diện: <strong className="text-[var(--text-primary)]">{ui.preferences.uiQualityPreset ?? 'balanced'}</strong>
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] p-4 text-[12px] leading-relaxed text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text-secondary)]">
          Hoạt động độc lập với Server &amp; Bảo vệ quyền riêng tư
        </p>
        <p className="mt-1">
          Công cụ này hoạt động hoàn toàn offline kể cả khi chỉ nghe nhạc cục bộ (không cần bật Host hay kết nối NỐT Connect) và tiếp tục ghi khi bạn rời trang Cài đặt sang Thư viện hoặc Focus Vinyl. Để kiểm tra riêng kết nối mạng LAN/Remote, xem mục{' '}
          <button
            type="button"
            onClick={() => uiStore.navigate('server')}
            className="font-medium underline hover:text-[var(--text-primary)]"
          >
            NỐT Connect → Chẩn đoán kết nối
          </button>
          . Tệp JSON chỉ lưu trên máy khi bạn chọn Xuất JSON; không chứa token, mã ghép nối, đường dẫn cá nhân hay tên bài hát.
        </p>
      </div>
    </div>
  );
}
