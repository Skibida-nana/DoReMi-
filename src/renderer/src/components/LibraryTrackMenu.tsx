import { useId, useRef, useState } from 'react';
import { Ellipsis } from 'lucide-react';
import { isRemoteTrackId } from '../../../shared/contracts/connect-api';
import { AnchoredPopover } from './OverlayLayer';
import { uiStore } from '../stores/ui-store';
import { PlaylistPickerModal } from './PlaylistPickerModal';

interface Action {
  label: string;
  run(): void;
}

export function LibraryTrackMenu({ trackId, unavailable, play, queue, actions = [], info, playlist = false }: {
  trackId: string;
  unavailable: boolean;
  play(): void;
  queue?: (origin: 'manual' | 'play-next') => void;
  actions?: Action[];
  info?: string;
  playlist?: boolean;
}) {
  const [panel, setPanel] = useState<'actions' | 'info' | 'playlist' | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const enqueue = (origin: 'manual' | 'play-next') => {
    if (queue) queue(origin);
    else uiStore.queueTrackBatch([trackId], origin);
  };
  const close = () => {
    setPanel(null);
    trigger.current?.focus({ preventScroll: true });
  };
  const playback: Action[] = unavailable ? [] : [
    { label: 'Phát', run: play },
    { label: 'Phát tiếp theo', run: () => enqueue('play-next') },
    { label: 'Thêm vào hàng đợi', run: () => enqueue('manual') },
    ...(!isRemoteTrackId(trackId)
      ? [{ label: 'Nhạc tương tự', run: () => void uiStore.playSimilarMusic(trackId) }]
      : []),
  ];
  const floating = panel === 'actions' || panel === 'info';
  return (
    <div className="shrink-0" onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      }}>
      <button ref={trigger} type="button" aria-label="Thao tác bài hát" title="Thao tác bài hát"
        aria-expanded={floating} aria-controls={floating ? id : undefined}
        className="lp-btn-ghost flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)]"
        onClick={() => setPanel((current) => current ? null : 'actions')}>
        <Ellipsis className="h-4 w-4" />
      </button>
      <AnchoredPopover open={floating} anchorRef={trigger} onClose={close} dismissOnScroll id={id}
        role="menu"
        ariaLabel={panel === 'info' ? 'Thông tin bài hát' : 'Thao tác bài hát'}
        className="lp-glass-pill w-56 rounded-2xl p-2 text-[12px]">
        {panel === 'info' ? (
          <p className="leading-relaxed text-[var(--text-secondary)]">{info}</p>
        ) : (
          <>
            {playback.map((action) => (
              <button key={action.label} type="button" role="menuitem" className="lp-btn-ghost block w-full rounded-xl px-2.5 py-2 text-left"
                onClick={() => { close(); action.run(); }}>{action.label}</button>
            ))}
            {playlist && <button type="button" role="menuitem" className="lp-btn-ghost block w-full rounded-xl px-2.5 py-2 text-left"
              onClick={() => setPanel('playlist')}>Thêm vào Playlist</button>}
            {actions.map((action) => (
              <button key={action.label} type="button" role="menuitem" className="lp-btn-ghost block w-full rounded-xl px-2.5 py-2 text-left"
                onClick={() => { close(); action.run(); }}>{action.label}</button>
            ))}
            {isRemoteTrackId(trackId) && (
              <button
                type="button"
                role="menuitem"
                title="Chỉ áp dụng trên thiết bị này. Không xóa bài hát trên máy chủ."
                className="lp-btn-ghost block w-full rounded-xl px-2.5 py-2 text-left text-amber-300"
                onClick={() => {
                  close();
                  void uiStore.excludeRemoteTrack(trackId);
                }}
              >
                Loại bỏ khỏi thư viện của tôi
              </button>
            )}
            {info && <button type="button" role="menuitem" className="lp-btn-ghost block w-full rounded-xl px-2.5 py-2 text-left"
              onClick={() => setPanel('info')}>Thông tin bài hát</button>}
          </>
        )}
      </AnchoredPopover>
      {panel === 'playlist' && <PlaylistPickerModal trackIds={[trackId]} onClose={close} />}
    </div>
  );
}
