import { useCallback, useLayoutEffect, useReducer, useRef, type RefObject } from 'react';
import { unifiedLibrarySources, type LibrarySourceId } from '../../../shared/contracts/library-source';
import { useCloudDriveSnapshot } from '../stores/cloud-store';
import { useConnectClientSnapshot } from '../stores/connect-store';
import type { LibraryBrowseView } from '../stores/library-browse-memory';
import { uiStore } from '../stores/ui-store';

export function useLibrarySource(preferred: LibrarySourceId) {
  const snapshot = useConnectClientSnapshot();
  const cloud = useCloudDriveSnapshot();
  const gdriveAvailable =
    cloud.tracks.length > 0 || cloud.accounts.some((a) => a.status === 'connected');
  const sources = unifiedLibrarySources(snapshot, { gdriveAvailable });
  return { source: sources.find(({ id }) => id === preferred) ?? sources[0], sources, snapshot };
}

export function useLibraryBrowseView(key: string, preferenceKey = key) {
  const [, update] = useReducer((revision: number) => revision + 1, 0);
  const updateView = useCallback((change: Partial<LibraryBrowseView>) => {
    uiStore.libraryBrowse.updateView(key, change, preferenceKey);
    update();
  }, [key, preferenceKey]);
  return [uiStore.libraryBrowse.getView(key, preferenceKey), updateView] as const;
}

export function useLibraryBrowseAnchor(
  key: string,
  rootRef: RefObject<HTMLElement | null>,
  options: {
    ready?: boolean;
    listRef?: RefObject<HTMLElement | null>;
    rowIds?: readonly string[];
    rowHeight?: number;
  } = {},
) {
  const { ready = true, listRef, rowIds, rowHeight } = options;
  const latestIds = useRef(rowIds);
  latestIds.current = rowIds;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const main = root?.closest('main');
    if (!root || !main || !ready) return;
    const remembered = uiStore.libraryBrowse.getAnchor(key);
    const rows = () => [...root.querySelectorAll<HTMLElement>('[data-browse-id]')];
    const locate = (id: string) => rows().find((row) => row.dataset.browseId === id);
    let focus = remembered?.focus ?? null;
    let frame = 0;

    if (remembered) {
      const row = remembered.row ? locate(remembered.row) : undefined;
      const index = remembered.row ? latestIds.current?.indexOf(remembered.row) ?? -1 : -1;
      const list = listRef?.current;
      const mainTop = main.getBoundingClientRect().top;
      const anchorTop = row?.getBoundingClientRect().top ??
        (list && rowHeight && index >= 0 ? list.getBoundingClientRect().top + index * rowHeight : undefined);
      main.scrollTop = anchorTop === undefined
        ? remembered.top
        : main.scrollTop + anchorTop - mainTop - remembered.offset;
      if (focus) {
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            const target = focus ? locate(focus) : undefined;
            (target ?? root.querySelector<HTMLElement>('[data-browse-heading]'))?.focus({ preventScroll: true });
          });
        });
      }
    } else {
      main.scrollTop = 0;
    }

    let scrollFrame = 0;
    const save = () => {
      const bounds = main.getBoundingClientRect();
      const visible = rows().find((row) => {
        const rect = row.getBoundingClientRect();
        return rect.bottom > bounds.top && rect.top < bounds.bottom;
      });
      uiStore.libraryBrowse.setAnchor(key, {
        row: visible?.dataset.browseId ?? null,
        offset: visible ? visible.getBoundingClientRect().top - bounds.top : 0,
        top: main.scrollTop,
        focus,
      });
    };
    const scheduleSave = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        save();
      });
    };
    const rememberFocus = (event: FocusEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-browse-id]');
      focus = target?.dataset.browseId ?? null;
      save();
    };
    main.addEventListener('scroll', scheduleSave, { passive: true });
    root.addEventListener('focusin', rememberFocus);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrollFrame);
      main.removeEventListener('scroll', scheduleSave);
      root.removeEventListener('focusin', rememberFocus);
    };
  }, [key, rootRef, ready, listRef, rowHeight]);
}
