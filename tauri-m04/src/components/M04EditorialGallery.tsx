import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Play } from 'lucide-react';
import { DEFAULT_EDITORIAL_TYPOGRAPHY } from '../../../src/shared/utils/editorial-typography';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../../../src/renderer/src/assets/default-artwork';
import { HomeEditorialTypography } from '../../../src/renderer/src/components/HomeEditorialTypography';
import {
  buildStableEditorialRenderList,
  computeGalleryDirection,
  formatEditorialCardTransform,
  getEditorialCardGeometry,
} from '../../../src/renderer/src/utils/gallery-motion';
import type { LibrarySummaryDto, PlaylistDto } from '../api/contracts';

export interface EditorialCardItem {
  id: string;
  name: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  badge: string;
  playlistId: string | null;
  trackIds: string[];
}

const PALETTES: Array<[string, string]> = [
  ['#8B5CF6', '#4C1D95'],
  ['#38BDF8', '#0C4A6E'],
  ['#F59E0B', '#78350F'],
  ['#10B981', '#064E3B'],
  ['#EC4899', '#831843'],
  ['#A69B87', '#252523'],
  ['#6366F1', '#1E1B4B'],
];

interface M04EditorialGalleryProps {
  themeMode: 'dark' | 'light';
  playlists: PlaylistDto[];
  summary: LibrarySummaryDto | null;
  favoriteIds: string[];
  onPlayCard: (card: EditorialCardItem) => void;
  onOpenLibrary: () => void;
}

export const M04EditorialGallery = memo(function M04EditorialGallery({
  themeMode,
  playlists,
  summary,
  favoriteIds,
  onPlayCard,
  onOpenLibrary,
}: M04EditorialGalleryProps) {
  const cards: EditorialCardItem[] = useMemo(() => {
    const items: EditorialCardItem[] = playlists.map((p, idx) => {
      const [accentHex, secondaryHex] = PALETTES[idx % PALETTES.length];
      return {
        id: p.id,
        name: p.name,
        subtitle: p.description || `${p.trackCount} bài hát · Rust SQLite`,
        accentHex,
        secondaryHex,
        badge: `Playlist · ${p.trackCount} bài`,
        playlistId: p.id,
        trackIds: p.orderedTrackIds,
      };
    });

    if (items.length < 7) {
      items.push({
        id: 'sqlite-favorites',
        name: 'Bài hát Yêu thích',
        subtitle: `${favoriteIds.length} bài hát · SQLite Favorites`,
        accentHex: PALETTES[5][0],
        secondaryHex: PALETTES[5][1],
        badge: 'Favorites',
        playlistId: null,
        trackIds: favoriteIds,
      });
    }
    if (items.length < 7) {
      items.push({
        id: 'sqlite-all-library',
        name: 'Toàn bộ Thư viện',
        subtitle: `${summary?.totalTracks ?? 0} bài hát · ${summary?.albumCount ?? 0} album`,
        accentHex: PALETTES[6][0],
        secondaryHex: PALETTES[6][1],
        badge: `SQLite v${summary?.schemaVersion ?? 15}`,
        playlistId: null,
        trackIds: [],
      });
    }
    while (items.length > 0 && items.length < 7) {
      const src = items[items.length % playlists.length] ?? items[0];
      items.push({
        ...src,
        id: `${src.id}-slot-${items.length}`,
      });
    }
    return items;
  }, [favoriteIds, playlists, summary]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 820,
  }));
  const prevOffsetByIdRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const onResize = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      if (cards.length === 0) return;
      setActiveIndex((prev) => (prev + delta + cards.length) % cards.length);
    },
    [cards.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'Enter' && cards[activeIndex]) {
        e.preventDefault();
        onPlayCard(cards[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, cards, onPlayCard, stepBy]);

  const compact = viewportSize.width < 1260;
  const visibleSlots = viewportSize.width >= 1080 ? 7 : 5;
  const galleryScale = useMemo(() => {
    const byW = Math.min(1.18, Math.max(0.76, viewportSize.width / 1380));
    const byH = Math.min(1.18, Math.max(0.76, (viewportSize.height - 200) / 560));
    return Number(Math.min(byW, byH).toFixed(3));
  }, [viewportSize.height, viewportSize.width]);

  const renderList = useMemo(() => {
    const list = buildStableEditorialRenderList(
      cards,
      activeIndex,
      prevOffsetByIdRef.current,
      visibleSlots,
    );
    const nextMap = new Map<string, number>();
    for (const entry of list) {
      nextMap.set(entry.item.id, entry.offset);
    }
    prevOffsetByIdRef.current = nextMap;
    return list;
  }, [activeIndex, cards, visibleSlots]);

  const activeCard = cards[activeIndex] ?? cards[0];

  return (
    <section
      data-testid="editorial-playlist-gallery"
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 pb-24 pt-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: activeCard
            ? themeMode === 'light'
              ? `radial-gradient(60% 50% at 50% 45%, ${activeCard.accentHex}1F 0%, transparent 72%)`
              : `radial-gradient(60% 50% at 50% 45%, ${activeCard.accentHex}29 0%, transparent 72%)`
            : undefined,
        }}
      />

      <HomeEditorialTypography
        settings={DEFAULT_EDITORIAL_TYPOGRAPHY}
        fonts={[]}
        themeMode={themeMode}
        hasCustomBackground={false}
      />

      <div
        data-testid="editorial-gallery-stage"
        data-visible-slots={visibleSlots}
        className="relative z-20 flex w-full flex-1 items-center justify-center"
      >
        {renderList.map(({ item, itemIndex, offset }) => {
          const geom = getEditorialCardGeometry(offset, compact, galleryScale);
          const isHero = offset === 0;
          return (
            <div
              key={item.id}
              data-testid={`editorial-card-${itemIndex}`}
              data-offset={offset}
              onClick={() => {
                if (isHero) {
                  if (item.trackIds.length > 0) onPlayCard(item);
                  else onOpenLibrary();
                } else {
                  computeGalleryDirection(activeIndex, itemIndex, cards.length);
                  setActiveIndex(itemIndex);
                }
              }}
              style={{
                width: `${geom.baseWidth}px`,
                height: `${geom.baseHeight}px`,
                transform: formatEditorialCardTransform(geom),
                opacity: geom.opacity,
                zIndex: geom.zIndex,
                filter: `brightness(${geom.brightness})`,
                transition:
                  'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease, filter 420ms ease',
              }}
              className={`group absolute cursor-pointer overflow-hidden rounded-[22px] border shadow-2xl will-change-transform ${
                isHero
                  ? 'border-white/25 shadow-[0_28px_72px_rgba(0,0,0,0.55)]'
                  : 'border-white/10'
              }`}
            >
              <div
                className="relative flex h-full w-full flex-col justify-between p-5 text-white"
                style={{
                  background: `linear-gradient(155deg, ${item.accentHex} 0%, ${item.secondaryHex} 62%, #0E1016 100%)`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-black/35 px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase backdrop-blur-md">
                    {item.badge}
                  </span>
                  <Disc3 className="h-5 w-5 opacity-75" />
                </div>

                <div className="my-auto flex items-center justify-center">
                  <img
                    src={DEFAULT_DOREMI_ARTWORK_URL}
                    alt={item.name}
                    draggable={false}
                    className="h-36 w-36 rounded-2xl object-cover shadow-xl ring-1 ring-white/20 transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                <div>
                  <p className="text-[11px] font-medium text-white/75">{item.subtitle}</p>
                  <h3 className="mt-1 line-clamp-2 text-xl font-bold leading-tight tracking-tight">
                    {item.name}
                  </h3>
                  {isHero && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.trackIds.length > 0) onPlayCard(item);
                        else onOpenLibrary();
                      }}
                      className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black shadow transition hover:scale-[1.03]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{item.trackIds.length > 0 ? 'Phát ngay' : 'Mở Thư viện'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="relative z-30 mt-2 flex items-center gap-3 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass-strong)] px-3 py-1.5 backdrop-blur-xl">
        <button
          type="button"
          aria-label="Playlist trước"
          onClick={() => stepBy(-1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5">
          {cards.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Chọn ${p.name}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-2 rounded-full transition-[width,background-color] duration-300 ${
                idx === activeIndex
                  ? 'w-6 bg-[var(--user-accent)]'
                  : 'w-2 bg-[var(--text-muted)]/40 hover:bg-[var(--text-muted)]'
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Playlist tiếp theo"
          onClick={() => stepBy(1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
});
