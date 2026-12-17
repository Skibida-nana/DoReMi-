import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  ListMusic,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  RecapArchiveSummary,
  RecapExportImageFormat,
  RecapPeriodQuery,
  RecapPeriodType,
  RecapSmartPlaylistKind,
  RecapSnapshot,
} from '../../../../shared/contracts/recap';
import { generateRecapSnapshot } from '../../../../shared/utils/recap-engine';
import { computeRecapStatistics } from '../../../../shared/utils/recap-statistics-engine';
import { formatLocalDateKey } from '../../../../shared/utils/statistics-engine';
import { uiStore } from '../../stores/ui-store';
import { RecapStoryCardView } from './RecapStoryCardView';

type RecapSubTab = 'stories' | 'details' | 'archives';

function buildSyntheticPreviewSnapshot(query: RecapPeriodQuery): RecapSnapshot {
  const now = new Date();
  const baseMs = new Date(now.getFullYear(), now.getMonth(), 5, 21, 0, 0).getTime();
  const events = [
    {
      id: 'syn-1',
      canonicalTrackId: 'syn-track-1',
      sourceTrackId: 'syn-track-1',
      sourceType: 'local' as const,
      trackTitle: 'Bản Giao Hưởng Mùa Thu (Preview)',
      artist: 'Nghệ Sĩ Mẫu',
      album: 'Acoustic Sessions',
      genre: 'Acoustic',
      releaseYear: 2024,
      startedAtMs: baseMs,
      endedAtMs: baseMs + 240_000,
      actualListenedMs: 240_000,
      trackDurationMs: 240_000,
      qualifiedPlay: true,
      repeatCount: 2,
      sourceCodec: 'flac',
      sourceContainer: 'flac',
      sourceSampleRateHz: 96_000,
      sourceBitDepth: 24,
      playbackEngine: 'native' as const,
      outputMode: 'wasapi-exclusive' as const,
      outputSampleRateHz: 96_000,
      outputBitDepth: 24,
      outputDeviceName: 'USB DAC (Preview)',
      dspActive: false,
      bitPerfectVerified: true,
      provenance: 'ecu-v11' as const,
      trackAvailable: false,
    },
  ];
  const stats = computeRecapStatistics({
    query,
    events,
    buckets: [
      {
        eventId: 'syn-1',
        localDate: formatLocalDateKey(new Date(baseMs)),
        localHour: 21,
        listenedMs: 240_000,
      },
    ],
    earliestAtMs: baseMs,
    latestAtMs: baseMs + 240_000,
    now,
  });
  return generateRecapSnapshot(stats, { isSyntheticPreview: true, now });
}

export function RecapExperience() {
  const now = useMemo(() => new Date(), []);
  const [periodType, setPeriodType] = useState<RecapPeriodType>('yearly');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>((Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4);
  const [startDate, setStartDate] = useState<string>(() => formatLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [endDate, setEndDate] = useState<string>(() => formatLocalDateKey(now));

  const [subTab, setSubTab] = useState<RecapSubTab>('stories');
  const [snapshot, setSnapshot] = useState<RecapSnapshot | null>(null);
  const [archives, setArchives] = useState<RecapArchiveSummary[]>([]);
  const [openedArchiveId, setOpenedArchiveId] = useState<string | null>(null);
  const [storyIdx, setStoryIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<RecapExportImageFormat>('png-vertical');
  const [confirmDeleteArchiveId, setConfirmDeleteArchiveId] = useState<string | null>(null);

  const query = useMemo<RecapPeriodQuery>(
    () => ({
      type: periodType,
      year,
      month,
      quarter,
      startDate,
      endDate,
    }),
    [periodType, year, month, quarter, startDate, endDate],
  );

  const loadSnapshot = useCallback(async () => {
    const api = window.losslessApi;
    if (!api?.getRecapSnapshot) return;
    setLoading(true);
    try {
      const next = await api.getRecapSnapshot(query);
      setSnapshot(next);
      setOpenedArchiveId(null);
      setStoryIdx(0);
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Không thể tạo NỐT Recap.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  const loadArchives = useCallback(async () => {
    const api = window.losslessApi;
    if (!api?.listRecapArchives) return;
    try {
      const list = await api.listRecapArchives();
      setArchives(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    void loadArchives();
  }, [loadSnapshot, loadArchives]);

  const stories = snapshot?.stories ?? [];
  const activeStory = stories[storyIdx] ?? stories[0] ?? null;

  useEffect(() => {
    if (subTab !== 'stories' || stories.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setStoryIdx((idx) => Math.min(stories.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft') {
        setStoryIdx((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subTab, stories.length]);

  const handleSaveArchive = async () => {
    const api = window.losslessApi;
    if (!api?.saveRecapArchive || !snapshot || snapshot.isSyntheticPreview) return;
    setBusyAction('save-archive');
    try {
      await api.saveRecapArchive(snapshot);
      await loadArchives();
      uiStore.showToast('Đã lưu bản chụp NỐT Recap vào Kho lưu trữ.');
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Không thể lưu archive.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenArchive = async (id: string) => {
    const api = window.losslessApi;
    if (!api?.getRecapArchive) return;
    setBusyAction('open-archive');
    try {
      const arch = await api.getRecapArchive!(id);
      if (arch) {
        setSnapshot(arch);
        setOpenedArchiveId(id);
        setStoryIdx(0);
        setSubTab('stories');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteArchive = async (id: string) => {
    const api = window.losslessApi;
    if (!api?.deleteRecapArchive) return;
    setBusyAction('delete-archive');
    try {
      await api.deleteRecapArchive(id);
      setConfirmDeleteArchiveId(null);
      await loadArchives();
      if (openedArchiveId === id) {
        void loadSnapshot();
      }
      uiStore.showToast('Đã xóa bản lưu NỐT Recap.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreatePlaylist = async (kind: RecapSmartPlaylistKind) => {
    const api = window.losslessApi;
    if (!api?.createRecapSmartPlaylist || !snapshot) return;
    if (snapshot.isSyntheticPreview) {
      uiStore.showToast('Chế độ xem thử dữ liệu mẫu không tạo playlist thật.');
      return;
    }
    setBusyAction(`playlist-${kind}`);
    try {
      const res = await api.createRecapSmartPlaylist({ snapshot, kind });
      uiStore.showToast(`Đã tạo playlist "${res.playlist.name}" (${res.playlist.trackCount} bài).`);
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Không thể tạo playlist Recap.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportImage = async () => {
    const api = window.losslessApi;
    if (!api?.exportRecapImage || !snapshot || !activeStory) return;
    setBusyAction('export-image');
    try {
      const res = await api.exportRecapImage({
        snapshot,
        storyId: activeStory.id,
        format: exportFormat,
      });
      if (!res.canceled && res.filePath) {
        uiStore.showToast(`Đã xuất ảnh PNG (${res.width}×${res.height}) tại ${res.filePath}`);
      }
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Xuất ảnh PNG thất bại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportData = async (format: 'json' | 'csv') => {
    const api = window.losslessApi;
    if (!api?.exportRecapData || !snapshot) return;
    setBusyAction(`export-${format}`);
    try {
      const res = await api.exportRecapData({ snapshot, format });
      if (!res.canceled && res.filePath) {
        uiStore.showToast(`Đã xuất dữ liệu ${format.toUpperCase()} tại ${res.filePath}`);
      }
    } catch (err) {
      uiStore.showToast(err instanceof Error ? err.message : 'Xuất dữ liệu thất bại.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div data-testid="recap-experience" className="space-y-5">
      {/* Period & Action Toolbar */}
      <div className="lp-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'monthly', label: 'Tháng' },
              { id: 'seasonal', label: 'Quý' },
              { id: 'yearly', label: 'Năm' },
              { id: 'custom', label: 'Tùy chỉnh' },
              { id: 'all-time', label: 'Toàn thời gian' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`recap-period-${p.id}`}
              onClick={() => setPeriodType(p.id)}
              className={`not-btn-press rounded-full px-3.5 py-1.5 text-[12px] font-semibold ${
                periodType === p.id
                  ? 'bg-[#F16B32] text-[#171717]'
                  : 'border border-[var(--border-glass)] bg-[var(--surface-glass-light)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}

          {(periodType === 'monthly' || periodType === 'seasonal' || periodType === 'yearly') && (
            <input
              type="number"
              aria-label="Năm"
              value={year}
              min={2020}
              max={2100}
              onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
              className="lp-surface-input h-8 w-20 rounded-lg px-2.5 text-[12px]"
            />
          )}
          {periodType === 'monthly' && (
            <input
              type="number"
              aria-label="Tháng"
              value={month}
              min={1}
              max={12}
              onChange={(e) => setMonth(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
              className="lp-surface-input h-8 w-16 rounded-lg px-2.5 text-[12px]"
            />
          )}
          {periodType === 'seasonal' && (
            <select
              aria-label="Quý"
              value={quarter}
              onChange={(e) => setQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
              className="lp-surface-input h-8 rounded-lg px-2.5 text-[12px]"
            >
              <option value={1}>Quý 1</option>
              <option value={2}>Quý 2</option>
              <option value={3}>Quý 3</option>
              <option value={4}>Quý 4</option>
            </select>
          )}
          {periodType === 'custom' && (
            <div className="flex items-center gap-1.5 text-[12px]">
              <input
                type="date"
                value={startDate}
                max={endDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="lp-surface-input h-8 rounded-lg px-2 text-[12px]"
              />
              <span>→</span>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="lp-surface-input h-8 rounded-lg px-2 text-[12px]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            data-testid="recap-save-archive-btn"
            onClick={() => void handleSaveArchive()}
            disabled={!snapshot || snapshot.isSyntheticPreview || busyAction !== null}
            className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] disabled:opacity-45"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Lưu Archive</span>
          </button>
          <button
            type="button"
            data-testid="recap-export-json-btn"
            onClick={() => void handleExportData('json')}
            disabled={!snapshot || busyAction !== null}
            className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] disabled:opacity-45"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            data-testid="recap-export-csv-btn"
            onClick={() => void handleExportData('csv')}
            disabled={!snapshot || busyAction !== null}
            className="lp-btn-ghost inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] disabled:opacity-45"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation: Story Viewer | Detailed Stats | Archives */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'stories', label: 'Story Recap (9:16)', icon: Layers },
              { id: 'details', label: 'Chi tiết số liệu', icon: BarChart3 },
              { id: 'archives', label: `Kho lưu trữ (${archives.length})`, icon: Archive },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`recap-tab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`not-btn-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold ${
                  active
                    ? 'border border-[var(--border-glass)] bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-glass-light)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {snapshot?.isSyntheticPreview && (
          <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-300">
            CHẾ ĐỘ XEM THỬ DỮ LIỆU MẪU (KHÔNG LƯU VÀO DB)
          </span>
        )}
        {openedArchiveId && (
          <span className="rounded-full border border-[#F16B32]/40 bg-[#F16B32]/15 px-3 py-1 text-[11px] font-semibold text-[#F16B32]">
            ĐANG XEM BẢN LƯU CỐ ĐỊNH ({snapshot?.period.labelVi})
          </span>
        )}
      </div>

      {/* Story Viewer */}
      {subTab === 'stories' && snapshot && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="lp-glass-panel flex flex-col items-center justify-center gap-4 rounded-[26px] p-6">
            {/* Progress Strip */}
            <div className="flex w-full max-w-[390px] gap-1">
              {stories.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Story ${idx + 1}: ${s.heading}`}
                  onClick={() => setStoryIdx(idx)}
                  className="h-1.5 flex-1 rounded-full transition-colors"
                  style={{
                    backgroundColor:
                      idx <= storyIdx ? '#F16B32' : 'rgba(255, 255, 255, 0.16)',
                  }}
                />
              ))}
            </div>

            {activeStory && <RecapStoryCardView snapshot={snapshot} story={activeStory} />}

            {/* Story Controls */}
            <div className="flex w-full max-w-[390px] items-center justify-between gap-2">
              <button
                type="button"
                data-testid="recap-prev-story-btn"
                disabled={storyIdx <= 0}
                onClick={() => setStoryIdx((i) => Math.max(0, i - 1))}
                className="lp-btn-ghost inline-flex h-9 items-center gap-1 rounded-full px-4 text-[12.5px] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Trước</span>
              </button>
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                {storyIdx + 1} / {stories.length}
              </span>
              <button
                type="button"
                data-testid="recap-next-story-btn"
                disabled={storyIdx >= stories.length - 1}
                onClick={() => setStoryIdx((i) => Math.min(stories.length - 1, i + 1))}
                className="lp-btn-ghost inline-flex h-9 items-center gap-1 rounded-full px-4 text-[12.5px] disabled:opacity-40"
              >
                <span>Tiếp</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right Action Column: Export PNG + Smart Playlists + Coverage Notes */}
          <div className="space-y-4">
            <div className="lp-glass-panel space-y-3 rounded-[22px] p-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                <ImageIcon className="h-4 w-4 text-[#F16B32]" />
                <span>Xuất ảnh PNG thẻ hiện tại</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'png-vertical', label: '9:16 (1080×1920)' },
                    { id: 'png-square', label: '1:1 (1080×1080)' },
                    { id: 'png-landscape', label: '16:9 (1920×1080)' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    data-testid={`recap-export-fmt-${fmt.id}`}
                    onClick={() => setExportFormat(fmt.id)}
                    className={`rounded-xl border px-2 py-2 text-[11px] font-semibold ${
                      exportFormat === fmt.id
                        ? 'border-[#F16B32] bg-[#F16B32]/15 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="recap-export-png-btn"
                disabled={!activeStory || !activeStory.exportEligible || busyAction !== null}
                onClick={() => void handleExportImage()}
                className="not-btn-press inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F16B32] px-4 py-2.5 text-[13px] font-bold text-[#171717] disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                <span>Xuất ảnh PNG</span>
              </button>
            </div>

            <div className="lp-glass-panel space-y-2.5 rounded-[22px] p-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                <ListMusic className="h-4 w-4 text-[#F16B32]" />
                <span>Tạo Smart Playlist Recap</span>
              </div>
              {snapshot.playlistDefinitions.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Chưa có bài hát khả dụng trong thư viện để tạo playlist cho giai đoạn này.
                </p>
              ) : (
                <div className="space-y-2">
                  {snapshot.playlistDefinitions.map((def) => (
                    <button
                      key={def.kind}
                      type="button"
                      data-testid={`recap-playlist-btn-${def.kind}`}
                      disabled={busyAction !== null}
                      onClick={() => void handleCreatePlaylist(def.kind)}
                      className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3 py-2 text-left text-[12px] hover:bg-[var(--surface-hover)]"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">{def.name}</span>
                      <span className="ml-2 shrink-0 text-[11px] text-[var(--text-muted)]">
                        {def.trackIds.length} bài
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {snapshot.coverage.limitations.length > 0 && (
              <div className="lp-glass-panel space-y-2 rounded-[22px] p-5">
                <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Phạm vi dữ liệu &amp; Ghi chú trung thực
                </p>
                <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-[var(--text-muted)]">
                  {snapshot.coverage.limitations.map((lim) => (
                    <li key={lim}>{lim}</li>
                  ))}
                </ul>
                {snapshot.core.qualifiedPlays === 0 && !snapshot.isSyntheticPreview && (
                  <button
                    type="button"
                    data-testid="recap-synthetic-preview-btn"
                    onClick={() => {
                      setSnapshot(buildSyntheticPreviewSnapshot(query));
                      setStoryIdx(0);
                    }}
                    className="mt-2 w-full rounded-xl border border-[var(--border-glass)] px-3 py-2 text-[11.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                  >
                    Xem thử giao diện với dữ liệu mẫu (không ghi DB)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detailed Statistics Tab */}
      {subTab === 'details' && snapshot && (
        <div data-testid="recap-detailed-stats" className="grid gap-4 md:grid-cols-2">
          <div className="lp-glass-panel space-y-3 rounded-[22px] p-5">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Top Bài hát ({snapshot.topTracks.length})
            </h3>
            <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
              {snapshot.topTracks.slice(0, 50).map((t, i) => (
                <div key={t.canonicalTrackId} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] odd:bg-white/[0.02]">
                  <span className="w-6 shrink-0 font-mono text-[var(--text-muted)]">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">
                    {t.title} — <span className="text-[var(--text-muted)]">{t.artist}</span>
                  </span>
                  <span className="shrink-0 text-[var(--text-secondary)]">{t.qualifiedPlays} lượt</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lp-glass-panel space-y-3 rounded-[22px] p-5">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Audiophile &amp; Nguồn phát
            </h3>
            <dl className="space-y-2 text-[12.5px]">
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Lossless / Lossy / Không rõ</dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {snapshot.audiophile.losslessPct}% / {snapshot.audiophile.lossyPct}% / {snapshot.audiophile.unknownQualityPct}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Hi-Res (&gt;48kHz hoặc &gt;16-bit)</dt>
                <dd className="font-medium text-[var(--text-primary)]">{snapshot.audiophile.hiResPctOfTotal}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Bit-Perfect đã xác minh</dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {Math.round(snapshot.audiophile.verifiedBitPerfectMs / 60_000)} phút ({snapshot.audiophile.verifiedBitPerfectPlays} lượt)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Ngõ ra ưu tiên</dt>
                <dd className="font-medium text-[var(--text-primary)]">{snapshot.audiophile.topOutputMode ?? 'unknown'}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Archives Tab */}
      {subTab === 'archives' && (
        <div data-testid="recap-archives-panel" className="lp-glass-panel space-y-3 rounded-[22px] p-5">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Kho lưu trữ NỐT Recap ({archives.length})
          </h3>
          {archives.length === 0 ? (
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Chưa có bản lưu nào. Bấm &ldquo;Lưu Archive&rdquo; để cố định số liệu cho giai đoạn hiện tại.
            </p>
          ) : (
            <div className="space-y-2">
              {archives.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-4 py-3"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {a.labelVi} {a.isPartialPeriod ? '(Chưa hết kỳ)' : ''}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      {a.totalMinutes} phút · {a.qualifiedPlays} lượt · Lưu lúc {new Date(a.generatedAt).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenArchive(a.id)}
                      className="lp-btn-ghost rounded-lg px-3 py-1.5 text-[12px]"
                    >
                      Mở bản lưu
                    </button>
                    {confirmDeleteArchiveId === a.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteArchive(a.id)}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-[12px] font-semibold text-white"
                      >
                        Xác nhận xóa
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label="Xóa bản lưu"
                        onClick={() => setConfirmDeleteArchiveId(a.id)}
                        className="lp-btn-ghost rounded-lg p-1.5 text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
