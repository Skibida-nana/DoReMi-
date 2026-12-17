import { Check, ChevronDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  OverlayPortal,
  computeAnchoredPopoverPosition,
} from './OverlayLayer';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  options: readonly CustomSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  menuMinWidthPx?: number;
  align?: 'start' | 'end' | 'center';
  placeholder?: string;
  'data-testid'?: string;
}

/**
 * Theme- & Accent-aware accessible Select replacing native OS `<select>` popups (`NOT-UX-05`).
 * Renders via `OverlayPortal` to escape `backdrop-filter` / `overflow-hidden` ancestors.
 */
export function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  disabled = false,
  className = '',
  menuMinWidthPx = 180,
  align = 'end',
  placeholder = 'Chọn...',
  'data-testid': testId,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<T>();
  const [coords, setCoords] = useState({ top: 0, left: 0, width: menuMinWidthPx, maxHeight: 280 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const typeahead = useRef({ prefix: '', lastKeyAt: 0 });
  const listboxId = useId();

  const selectedOption = options.find((o) => o.value === value) ?? null;
  const enabledOptions = options.filter((option) => !option.disabled);
  const activeOption = enabledOptions.find((option) => option.value === activeValue)
    ?? enabledOptions.find((option) => option.value === value)
    ?? enabledOptions[0];
  const activeIndex = activeOption ? options.indexOf(activeOption) : -1;
  const unavailable = disabled || enabledOptions.length === 0;
  const expanded = open && !unavailable;
  const activeId = expanded && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined;

  const openMenu = () => {
    setActiveValue(undefined);
    typeahead.current = { prefix: '', lastKeyAt: 0 };
    setOpen(true);
  };

  const commit = (option: CustomSelectOption<T> | undefined) => {
    if (!option || option.disabled) return;
    setOpen(false);
    if (option.value !== value) onChange(option.value);
  };

  useEffect(() => {
    if (unavailable) setOpen(false);
  }, [unavailable]);

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [expanded]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const edge = 12;
    const offset = 6;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!rect || !menu) return;
      const width = Math.min(Math.max(menuMinWidthPx, rect.width), window.innerWidth - edge * 2);
      const roomAbove = rect.top - edge - offset;
      const roomBelow = window.innerHeight - rect.bottom - edge - offset;
      const height = Math.min(280, menu.scrollHeight);
      const maxHeight = Math.max(0, Math.min(height, Math.max(roomAbove, roomBelow)));
      const pos = computeAnchoredPopoverPosition({
        anchor: rect,
        panelWidth: width,
        panelHeight: maxHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        placement: 'bottom',
        align,
        offsetPx: offset,
        edgePaddingPx: edge,
      });
      setCoords({ top: pos.top, left: pos.left, width, maxHeight });
    };
    const handleScroll = (event: Event) => {
      if (event.target !== menuRef.current) updatePosition();
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [expanded, options.length, menuMinWidthPx, align]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const item = activeId ? document.getElementById(activeId) : null;
    if (!menu || !item) return;
    const bounds = menu.getBoundingClientRect();
    const option = item.getBoundingClientRect();
    if (option.top < bounds.top) menu.scrollTop += option.top - bounds.top;
    if (option.bottom > bounds.bottom) menu.scrollTop += option.bottom - bounds.bottom;
  }, [activeId, coords.maxHeight]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!expanded) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        openMenu();
      }
      return;
    }

    const index = activeOption ? enabledOptions.indexOf(activeOption) : -1;
    switch (e.key) {
      case 'Escape':
        setOpen(false);
        break;
      case 'ArrowDown':
        setActiveValue(enabledOptions[Math.min(enabledOptions.length - 1, index + 1)]?.value);
        break;
      case 'ArrowUp':
        setActiveValue(enabledOptions[Math.max(0, index - 1)]?.value);
        break;
      case 'Home':
        setActiveValue(enabledOptions[0]?.value);
        break;
      case 'End':
        setActiveValue(enabledOptions.at(-1)?.value);
        break;
      case 'Enter':
      case ' ':
        if (!e.repeat) commit(activeOption);
        break;
      default: {
        if (e.key.length !== 1) return;
        const key = e.key.toLocaleLowerCase('vi');
        const last = typeahead.current;
        const prefix = e.timeStamp - last.lastKeyAt < 500 && last.prefix !== key
          ? last.prefix + key
          : key;
        typeahead.current = { prefix, lastKeyAt: e.timeStamp };
        const start = prefix.length === 1 ? index + 1 : index;
        const ordered = [...enabledOptions.slice(start), ...enabledOptions.slice(0, start)];
        const match = ordered.find(({ label }) => label.toLocaleLowerCase('vi').startsWith(prefix));
        if (match) setActiveValue(match.value);
        break;
      }
    }
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        data-testid={testId}
        disabled={unavailable}
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? listboxId : undefined}
        aria-activedescendant={activeId}
        onClick={() => expanded ? setOpen(false) : openMenu()}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className={`lp-surface-input inline-flex items-center justify-between gap-2 rounded-[10px] px-3 py-1.5 text-left text-[13px] font-medium transition hover:border-[var(--border-glass)] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        <span className="truncate">{selectedOption?.label ?? placeholder}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <OverlayPortal layer={triggerRef.current?.closest('[aria-modal="true"]') ? 'modal' : 'popover'}>
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="lp-popover-surface not-overlay-enter pointer-events-auto fixed overflow-y-auto rounded-[12px] p-1.5"
            style={{ ...coords, transformOrigin: 'top center' }}
            onMouseDown={(event) => {
              if ((event.target as HTMLElement).closest('[role="option"]')) event.preventDefault();
            }}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  id={`${listboxId}-${idx}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setActiveValue(opt.value)}
                  onClick={() => commit(opt)}
                  className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] transition ${
                    isSelected
                      ? 'font-semibold text-[var(--text-primary)]'
                      : isActive
                        ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  } disabled:cursor-not-allowed disabled:opacity-45`}
                  style={
                    isSelected
                      ? { backgroundColor: 'rgba(var(--user-accent-rgb), 0.14)' }
                      : undefined
                  }
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--user-accent)]" />}
                </button>
              );
            })}
          </div>
        </OverlayPortal>
      )}
    </>
  );
}
