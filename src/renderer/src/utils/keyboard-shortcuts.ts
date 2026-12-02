export type GlobalShortcutCommand = 'toggle-play-pause' | 'focus-search' | 'navigate-back';

export interface KeyboardEventLike {
  key: string;
  code?: string;
  keyCode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target?: EventTarget | null;
}

export function isEditableOrImeEvent(event: KeyboardEventLike): boolean {
  if (event.isComposing || event.keyCode === 229) {
    return true;
  }
  const target = event.target as HTMLElement | null | undefined;
  if (!target || typeof target !== 'object') {
    return false;
  }
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  if (typeof target.getAttribute === 'function') {
    const role = target.getAttribute('role');
    if (role === 'textbox' || role === 'searchbox' || role === 'combobox') {
      return true;
    }
  }
  return false;
}

export function isInteractiveControlTarget(event: KeyboardEventLike): boolean {
  const target = event.target as HTMLElement | null | undefined;
  if (!target || typeof target !== 'object') {
    return false;
  }
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') {
    return true;
  }
  if (typeof target.getAttribute === 'function') {
    const role = target.getAttribute('role');
    if (
      role === 'button' ||
      role === 'menuitem' ||
      role === 'menuitemradio' ||
      role === 'switch' ||
      role === 'slider' ||
      role === 'option' ||
      role === 'tab'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves global application keyboard shortcuts while strictly respecting
 * text inputs, dialogs, interactive controls, and Vietnamese IME composition.
 */
export function resolveGlobalAppShortcut(event: KeyboardEventLike): GlobalShortcutCommand | null {
  if (event.defaultPrevented || isEditableOrImeEvent(event)) {
    return null;
  }

  const mod = Boolean(event.ctrlKey || event.metaKey);
  if (mod && !event.altKey && event.key.toLowerCase() === 'f') {
    return 'focus-search';
  }

  if (event.altKey && !mod && event.key === 'ArrowLeft') {
    return 'navigate-back';
  }

  if (
    (event.code === 'Space' || event.key === ' ') &&
    !mod &&
    !event.altKey &&
    !event.shiftKey &&
    !isInteractiveControlTarget(event)
  ) {
    return 'toggle-play-pause';
  }

  return null;
}
