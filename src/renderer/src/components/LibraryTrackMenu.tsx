import { useId, useRef, useState } from 'react';
import {
  Ellipsis,
  Info,
  ListEnd,
  ListPlus,
  Play,
  PlusSquare,
  Radio,
  Trash2,
} from 'lucide-react';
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
        className="lp-menu-surface w-60 rounded-xl p-1.5">
        {panel === 'info' ? (
          <div className="px-2.5 py-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {info}
          </div>
        ) : (
          <>
            {playback.map((action) => {
              const Icon =
                action.label === 'Phát'
                  ? Play
                  : action.label === 'Phát tiếp theo'
                    ? ListPlus
                    : action.label === 'Thêm vào hàng đợi'
                      ? ListEnd
                      : Radio;
              return (
                <button
                  key={action.label}
                  type="button"
                  role="menuitem"
                  className="lp-menu-item"
                  onClick={() => { close(); action.run(); }}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">{action.label}</span>
                </button>
              );
            })}
            {playlist && (
              <button
                type="button"
                role="menuitem"
                className="lp-menu-item"
                onClick={() => setPanel('playlist')}
              >
                <PlusSquare className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span className="truncate">Thêm vào Playlist</span>
              </button>
            )}
            {(playback.length > 0 || playlist) && (actions.length > 0 || info || isRemoteTrackId(trackId)) && (
              <div className="lp-menu-separator" role="separator" />
            )}
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                className="lp-menu-item"
                onClick={() => { close(); action.run(); }}
              >
                <span className="truncate">{action.label}</span>
              </button>
            ))}
            {isRemoteTrackId(trackId) && (
              <button
                type="button"
                role="menuitem"
                title="Chỉ áp dụng trên thiết bị này. Không xóa bài hát trên máy chủ."
                className="lp-menu-item text-amber-400"
                onClick={() => {
                  close();
                  void uiStore.excludeRemoteTrack(trackId);
                }}
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Loại bỏ khỏi thư viện của tôi</span>
              </button>
            )}
            {info && (
              <>
                {actions.length > 0 && <div className="lp-menu-separator" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  className="lp-menu-item"
                  onClick={() => setPanel('info')}
                >
                  <Info className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">Thông tin bài hát</span>
                </button>
              </>
            )}
          </>
        )}
      </AnchoredPopover>
      {panel === 'playlist' && <PlaylistPickerModal trackIds={[trackId]} onClose={close} />}
    </div>
  );
}
