import { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { UpdateWhatsNewAnnouncement } from '../../../../shared/types/update';
import { OverlayPortal } from '../../components/OverlayLayer';
import { uiStore } from '../../stores/ui-store';

export interface WhatsNewModalProps {
  announcement: UpdateWhatsNewAnnouncement;
  onDismiss: () => void;
}

export function WhatsNewModal({ announcement, onDismiss }: WhatsNewModalProps) {
  const userAccent = uiStore.getUserAccentPalette();
  const { features, improvements, fixes } = announcement.groups;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onDismiss]);

  return (
    <OverlayPortal layer="modal">
      <div
        className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        onClick={onDismiss}
        role="presentation"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="whats-new-title"
          data-testid="whats-new-modal"
          onClick={(e) => e.stopPropagation()}
          className="lp-glass-panel relative w-full max-w-[540px] rounded-[24px] border border-[var(--border-glass)] p-6 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0" style={{ color: userAccent.activeHex }} />
                <h2
                  id="whats-new-title"
                  className="font-display text-[18px] font-semibold text-[var(--text-primary)]"
                >
                  {announcement.title}
                </h2>
              </div>
              <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                Phiên bản v{announcement.version}
                {announcement.releaseDate ? ` · ${announcement.releaseDate}` : ''}
              </p>
            </div>
            <button
              type="button"
              aria-label="Đóng thông báo Có gì mới"
              onClick={onDismiss}
              className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 max-h-[55vh] space-y-4 overflow-y-auto pr-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {features.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                  Tính năng mới
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  {features.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {improvements.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                  Cải tiến
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  {improvements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {fixes.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                  Sửa lỗi
                </h3>
                <ul className="list-disc space-y-1 pl-4">
                  {fixes.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {announcement.fallbackText && (
              <p className="whitespace-pre-wrap">{announcement.fallbackText}</p>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              data-testid="whats-new-guide-btn"
              onClick={() => {
                onDismiss();
                uiStore.openSettingsSection('guide');
              }}
              className="lp-btn-ghost inline-flex h-9 items-center rounded-xl px-3.5 text-[12.5px] font-medium"
            >
              Xem hướng dẫn
            </button>
            <button
              type="button"
              data-testid="whats-new-dismiss-btn"
              onClick={onDismiss}
              style={{ backgroundColor: userAccent.activeHex }}
              className="inline-flex h-9 items-center rounded-xl px-4 text-[12.5px] font-semibold text-[#0B0C10] transition hover:brightness-110"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
