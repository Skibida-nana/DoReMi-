import { Disc3 } from 'lucide-react';
import type { RecapAccentVariant, RecapSnapshot, RecapStoryCard } from '../../../../shared/contracts/recap';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../../assets/default-artwork';
import { uiStore } from '../../stores/ui-store';
import '../../styles/recap-tokens.css';

const ACCENT_HEX: Record<RecapAccentVariant, string> = {
  'burnt-orange': '#F16B32',
  crimson: '#D93829',
  gold: '#E9B44C',
  'slate-blue': '#4A7C9B',
  lavender: '#9B8EC4',
  sage: '#5E8B7E',
};

interface RecapStoryCardViewProps {
  snapshot: RecapSnapshot;
  story: RecapStoryCard;
}

export function RecapStoryCardView({ snapshot, story }: RecapStoryCardViewProps) {
  const accentHex = ACCENT_HEX[story.accentVariant] ?? '#F16B32';
  const primaryArtId = story.artworkTrackIds[0];
  const primaryArtUrl = primaryArtId ? uiStore.getCoverForTrack(primaryArtId, 'full') : null;

  return (
    <article
      data-testid={`recap-story-card-${story.id}`}
      className="not-recap-scope not-recap-card flex aspect-[9/16] w-full max-w-[390px] flex-col justify-between rounded-[20px] p-6 shadow-2xl select-none"
      style={{
        ['--recap-card-accent' as string]: accentHex,
        backgroundImage: `radial-gradient(circle at 85% 12%, ${accentHex}33 0%, transparent 56%)`,
      }}
    >
      <div className="not-recap-grain" aria-hidden="true" />

      {/* Top Editorial Masthead */}
      <header className="relative z-10 flex items-center justify-between border-b border-[var(--recap-border)] pb-3">
        <span className="not-recap-display text-[22px]" style={{ color: accentHex }}>
          nốt.
        </span>
        <span className="text-[11px] font-bold tracking-[0.14em] text-[var(--recap-fg-muted)] uppercase">
          {snapshot.period.labelVi}
        </span>
      </header>

      {/* Main Story Composition */}
      <div className="relative z-10 my-auto flex flex-col gap-4 py-3">
        <p
          className="text-[11px] font-extrabold tracking-[0.18em] uppercase"
          style={{ color: accentHex }}
        >
          {story.eyebrow}
        </p>

        <h2
          data-testid="recap-story-heading"
          className="not-recap-display text-[34px] break-words text-[var(--recap-fg)] uppercase sm:text-[38px]"
        >
          {story.heading}
        </h2>

        <p className="text-[13.5px] leading-relaxed text-[var(--recap-fg-muted)]">
          {story.subtitle}
        </p>

        {/* Highlight Artwork (Number One Track / Artist / Cover) */}
        {(story.type === 'number-one-track' || story.type === 'number-one-artist') && (
          <div className="mt-1 flex items-center gap-3.5">
            <div className="h-28 w-28 shrink-0 overflow-hidden border-2 border-[var(--recap-fg)] bg-[#242424]">
              {primaryArtUrl ? (
                <img
                  src={primaryArtUrl}
                  alt={story.heading}
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_DOREMI_ARTWORK_URL;
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Disc3 className="h-8 w-8 text-[var(--recap-fg-muted)]" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="not-recap-ticket-strip px-3 py-2 text-[11.5px] font-semibold">
                {story.type === 'number-one-track' ? 'CA KHÚC ĐỨNG ĐẦU' : 'NGHỆ SĨ ĐỨNG ĐẦU'}
              </div>
              {story.metricPayload.qualifiedPlays !== undefined && (
                <div className="px-1 text-[12px] text-[var(--recap-fg-muted)]">
                  {String(story.metricPayload.qualifiedPlays)} lượt nghe hợp lệ
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modular Number Grid for Year in Review */}
        {story.type === 'year-in-review' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Giờ nghe</div>
              <div className="not-recap-display mt-1 text-[26px]">{String(story.metricPayload.totalHours ?? 0)}h</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Lượt hợp lệ</div>
              <div className="not-recap-display mt-1 text-[26px]">{String(story.metricPayload.qualifiedPlays ?? 0)}</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Bài hát</div>
              <div className="not-recap-display mt-1 text-[26px]">{String(story.metricPayload.uniqueTracks ?? 0)}</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Nghệ sĩ</div>
              <div className="not-recap-display mt-1 text-[26px]">{String(story.metricPayload.uniqueArtists ?? 0)}</div>
            </div>
          </div>
        )}

        {/* Audiophile High-Fidelity Strip */}
        {story.type === 'audiophile-recap' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Lossless</div>
              <div className="not-recap-display mt-1 text-[24px]">{String(story.metricPayload.losslessPct ?? 0)}%</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Hi-Res (&gt;48k/16b)</div>
              <div className="not-recap-display mt-1 text-[24px]">{String(story.metricPayload.hiResPct ?? 0)}%</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Lossy</div>
              <div className="not-recap-display mt-1 text-[22px]">{String(story.metricPayload.lossyPct ?? 0)}%</div>
            </div>
            <div className="not-recap-ticket-strip p-3">
              <div className="text-[10px] tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">Chưa rõ</div>
              <div className="not-recap-display mt-1 text-[22px]">{String(story.metricPayload.unknownQualityPct ?? 0)}%</div>
            </div>
          </div>
        )}

        {/* Ranked Lists (Tracks / Artists / Albums / Genres / Sources) */}
        {story.rankingPayload && story.rankingPayload.length > 0 && (
          <div className="flex flex-col gap-2 pt-1">
            {story.rankingPayload.map((item) => (
              <div
                key={`${item.rank}-${item.title}`}
                className="not-recap-ticket-strip flex items-center gap-3 px-3 py-2"
              >
                <span
                  className="not-recap-display w-6 shrink-0 text-[18px]"
                  style={{ color: accentHex }}
                >
                  {String(item.rank).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold text-[var(--recap-fg)]">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="truncate text-[11px] text-[var(--recap-fg-muted)]">
                      {item.subtitle}
                    </div>
                  )}
                </div>
                <span className="shrink-0 text-[11.5px] font-semibold text-[var(--recap-fg)]">
                  {item.valueLabel}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Masthead */}
      <footer className="relative z-10 flex items-center justify-between border-t border-[var(--recap-border)] pt-3 text-[10px] font-semibold tracking-[0.12em] text-[var(--recap-fg-muted)] uppercase">
        <span>YOUR MUSIC. YOUR WORLD.</span>
        <span>
          {story.index + 1} / {story.total}
        </span>
      </footer>
    </article>
  );
}
