import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Play } from 'lucide-react';
import { DEFAULT_EDITORIAL_TYPOGRAPHY } from '../../../src/shared/utils/editorial-typography';
import { HomeEditorialTypography } from '../../../src/renderer/src/components/HomeEditorialTypography';
import {
  buildStableEditorialRenderList,
  computeGalleryDirection,
  formatEditorialCardTransform,
  getEditorialCardGeometry,
  type GalleryNavigationDirection,
} from '../../../src/renderer/src/utils/gallery-motion';
import { M03_QA_PLAYLISTS, type M03EditorialPlaylist } from '../fixtures/m03-qa-catalog';

interface M03EditorialGalleryProps {
  themeMode: 'dark' | 'light';
  onPlayPlaylist: (playlist: M03EditorialPlaylist) => void;
}

export const M03EditorialGallery = memo(function M03EditorialGallery({
  themeMode,
  onPlayPlaylist,
}: M03EditorialGalleryProps) {
  const playlists = M03_QA_PLAYLISTS;
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 820,
  }));
  const prevIndexRef = useRef(0);
  const directionRef = useRef<GalleryNavigationDirection>(0);
  const prevOffsetByIdRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const onResize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => {
        const next = (prev + delta + playlists.length) % playlists.length;
        directionRef.current = computeGalleryDirection(prev, next, playlists.length);
        prevIndexRef.current = prev;
        return next;
      });
    },
    [playlists.length],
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
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onPlayPlaylist(playlists[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, onPlayPlaylist, playlists, stepBy]);

  const compact = viewportSize.width < 1260;
  const visibleSlots = viewportSize.width >= 1080 ? 7 : 5;
  const galleryScale = useMemo(() => {
    const byW = Math.min(1.18, Math.max(0.76, viewportSize.width / 1380));
    const byH = Math.min(1.18, Math.max(0.76, (viewportSize.height - 200) / 560));
    return Number(Math.min(byW, byH).toFixed(3));
  }, [viewportSize.height, viewportSize.width]);

  const renderList = useMemo(() => {
    const list = buildStableEditorialRenderList(
      playlists,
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
  }, [activeIndex, playlists, visibleSlots]);

  const activePlaylist = playlists[activeIndex];

  return (
    <section
      data-testid="editorial-playlist-gallery"
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 pb-24 pt-6"
    >
      {/* Layer 2: Dynamic Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background:
            themeMode === 'light'
              ? `radial-gradient(60% 50% at 50% 45%, ${activePlaylist.accentHex}1F 0%, transparent 72%)`
              : `radial-gradient(60% 50% at 50% 45%, ${activePlaylist.accentHex}29 0%, transparent 72%)`,
        }}
      />

      {/* Layer 3: Giant Editorial Background Typography (LOCKED) */}
      <HomeEditorialTypography
        settings={DEFAULT_EDITORIAL_TYPOGRAPHY}
        fonts={[]}
        themeMode={themeMode}
        hasCustomBackground={false}
      />

      {/* Layer 4: 7 Staggered Portrait Playlist Cards (Strictly stable DOM order by itemIndex) */}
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
                  onPlayPlaylist(item);
                } else {
                  directionRef.current = computeGalleryDirection(
                    activeIndex,
                    itemIndex,
                    playlists.length,
                  );
                  prevIndexRef.current = activeIndex;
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
                    M03 QA · {item.codecHint}
                  </span>
                  <Disc3 className="h-5 w-5 opacity-75" />
                </div>

                <div className="my-auto flex items-center justify-center">
                  <img
                    src={item.coverUrl}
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
                        onPlayPlaylist(item);
                      }}
                      className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black shadow transition hover:scale-[1.03]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Phát ngay</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Layer 5: Floating Gallery Controls & Dot Strip */}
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
          {playlists.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Chọn ${p.name}`}
              onClick={() => {
                directionRef.current = computeGalleryDirection(activeIndex, idx, playlists.length);
                prevIndexRef.current = activeIndex;
                setActiveIndex(idx);
              }}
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
