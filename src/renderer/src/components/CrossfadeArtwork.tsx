import { usePreloadedArtwork } from '../utils/use-preloaded-artwork';

interface CrossfadeArtworkProps {
  src: string;
  fallbackSrc: string;
  alt: string;
  reducedMotion: boolean;
  crossfadeMs?: number;
  className?: string;
  testId?: string;
}

export function CrossfadeArtwork({
  src,
  fallbackSrc,
  alt,
  reducedMotion,
  crossfadeMs = 480,
  className = 'h-full w-full object-cover',
  testId,
}: CrossfadeArtworkProps) {
  const { activeUrl, previousUrl, isCrossfading } = usePreloadedArtwork(
    src,
    fallbackSrc,
    reducedMotion,
    crossfadeMs,
  );

  return (
    <span className="relative block h-full w-full overflow-hidden">
      {previousUrl && isCrossfading && (
        <img
          src={previousUrl}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${className}`}
        />
      )}
      <img
        key={activeUrl}
        src={activeUrl}
        alt={alt}
        data-testid={testId}
        onError={(e) => {
          const img = e.currentTarget;
          if (img.dataset.fallbackApplied !== '1') {
            img.dataset.fallbackApplied = '1';
            img.src = fallbackSrc;
          }
        }}
        className={`relative block ${isCrossfading ? 'not-artwork-enter' : ''} ${className}`}
      />
    </span>
  );
}
