import { Bookmark, Clock, Pencil, Play, Trash2, AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { formatDurationSeconds } from '../utils/formatters';

export interface TrackMomentUiItem {
  id: string;
  trackId: string;
  recordingIdentity: string;
  timestampMs: number;
  trackDurationMs: number;
  label: string;
  updatedAt: string | number;
  status?: 'available' | 'master_mismatch' | 'track_unavailable';
}

export interface MomentsSheetProps {
  open: boolean;
  trackTitle: string;
  trackArtist: string;
  artworkUrl?: string | null;
  currentTimeMs: number;
  accentHex: string;
  moments: TrackMomentUiItem[];
  onClose: () => void;
  onSaveCurrentMoment: (label: string) => void;
  onJumpToMoment: (moment: TrackMomentUiItem) => void;
  onRenameMoment: (id: string, nextLabel: string) => void;
  onDeleteMoment: (id: string) => void;
}

export function MomentsSheet({
  open,
  trackTitle,
  trackArtist,
  artworkUrl,
  currentTimeMs,
  accentHex,
  moments,
  onClose,
  onSaveCurrentMoment,
  onJumpToMoment,
  onRenameMoment,
  onDeleteMoment,
}: MomentsSheetProps) {
  const [newLabel, setNewLabel] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  if (!open) return null;

  const sorted = [...moments].sort((a, b) => a.timestampMs - b.timestampMs);

  return (
    <div
      role="dialog"
      aria-label="NỐT Moments"
      data-testid="moments-sheet"
      data-no-swipe="true"
      className="fixed inset-0 z-[82] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lp-glass-panel flex max-h-[82vh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[26px] border border-[var(--border-glass)] bg-[var(--bg-elevated)] p-4 shadow-2xl sm:rounded-[24px] sm:p-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex min-w-0 items-center gap-3">
            {artworkUrl ? (
              <img
                src={artworkUrl}
                alt={trackTitle}
                className="h-11 w-11 shrink-0 rounded-xl border border-[var(--border-subtle)] object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)]">
                <Bookmark className="h-5 w-5 text-[var(--text-muted)]" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display truncate text-[16px] font-semibold text-[var(--text-primary)]">
                Moments · {trackTitle}
              </h2>
              <p className="truncate text-[12px] text-[var(--text-secondary)]">
                {trackArtist}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="moments-sheet-close"
            aria-label="Đóng Moments"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Quick save at current actual playback position */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveCurrentMoment(newLabel.trim());
            setNewLabel('');
          }}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            maxLength={80}
            placeholder={`Ghi chú tại ${formatDurationSeconds(Math.floor(currentTimeMs / 1000))} (tùy chọn)`}
            data-testid="moments-new-label-input"
            className="lp-surface-input h-10 min-w-0 flex-1 rounded-xl px-3.5 text-[13px] focus:outline-none"
          />
          <button
            type="submit"
            data-testid="moments-save-btn"
            style={{ backgroundColor: accentHex, color: '#FFFFFF' }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition hover:opacity-90"
          >
            <Bookmark className="h-4 w-4" />
            <span>Lưu {formatDurationSeconds(Math.floor(currentTimeMs / 1000))}</span>
          </button>
        </form>

        {/* Moments list */}
        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {sorted.length === 0 ? (
            <div
              data-testid="moments-empty-state"
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-4 py-6 text-center text-[13px] text-[var(--text-muted)]"
            >
              Chưa có khoảnh khắc nào được lưu cho bản thu này.
            </div>
          ) : (
            sorted.map((item) => {
              const isEditing = editingId === item.id;
              const isWarn =
                item.status === 'master_mismatch' || item.status === 'track_unavailable';

              return (
                <div
                  key={item.id}
                  data-testid={`moment-row-${item.id}`}
                  className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3 py-2"
                >
                  <button
                    type="button"
                    data-testid={`moment-jump-${item.id}`}
                    onClick={() => onJumpToMoment(item)}
                    className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className="font-mono-tabular inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: accentHex,
                      }}
                    >
                      <Play className="h-3 w-3" />
                      {formatDurationSeconds(Math.floor(item.timestampMs / 1000))}
                    </span>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              onRenameMoment(item.id, editDraft.trim());
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          maxLength={80}
                          className="lp-surface-input h-8 w-full rounded-lg px-2.5 text-[12.5px]"
                        />
                      ) : (
                        <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {item.label || `Khoảnh khắc ${formatDurationSeconds(Math.floor(item.timestampMs / 1000))}`}
                        </p>
                      )}
                      {isWarn && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-500">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>
                            {item.status === 'master_mismatch'
                              ? 'Khác bản thu/master gốc'
                              : 'Bản thu hiện không khả dụng'}
                          </span>
                        </p>
                      )}
                    </div>
                  </button>

                  {isEditing ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRenameMoment(item.id, editDraft.trim());
                        setEditingId(null);
                      }}
                      className="lp-btn-ghost h-8 shrink-0 rounded-lg px-3 text-[12px] font-semibold"
                    >
                      Lưu
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Đổi tên Moment"
                      data-testid={`moment-edit-${item.id}`}
                      onClick={() => {
                        setEditingId(item.id);
                        setEditDraft(item.label);
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Xóa Moment"
                    data-testid={`moment-delete-${item.id}`}
                    onClick={() => onDeleteMoment(item.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Gắn với định danh bản thu chính xác — không áp dụng nhầm cho bản remix/remaster khác.</span>
        </p>
      </div>
    </div>
  );
}
