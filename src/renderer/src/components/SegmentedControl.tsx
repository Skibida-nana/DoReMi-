import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  testId?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: 'soft' | 'solid';
  fullWidth?: boolean;
  roleMode?: 'tablist' | 'radiogroup';
  className?: string;
}

/**
 * Unified theme-adaptive SegmentedControl (NER-14).
 * Renders a single coherent parent track with seamless unselected segments
 * and accent-aware selected state, supporting Left/Right/Home/End keys.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'soft',
  fullWidth = false,
  roleMode = 'tablist',
  className = '',
}: SegmentedControlProps<T>) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const itemRole = roleMode === 'tablist' ? 'tab' : 'radio';

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = options
      .map((opt, idx) => (!opt.disabled ? idx : -1))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(index);
    let targetIdx: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIdx = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      targetIdx = enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      targetIdx = enabledIndices[0];
    } else if (event.key === 'End') {
      targetIdx = enabledIndices[enabledIndices.length - 1];
    }
    if (targetIdx !== null) {
      event.preventDefault();
      const targetOpt = options[targetIdx];
      if (targetOpt) {
        onChange(targetOpt.id);
        itemRefs.current[targetIdx]?.focus();
      }
    }
  };

  return (
    <div
      role={roleMode}
      aria-label={ariaLabel}
      className={`not-segmented-track ${fullWidth ? 'flex w-full' : ''} ${className}`}
    >
      {options.map((opt, index) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            type="button"
            role={itemRole}
            aria-selected={roleMode === 'tablist' ? selected : undefined}
            aria-checked={roleMode === 'radiogroup' ? selected : undefined}
            data-selected={selected ? 'true' : 'false'}
            data-variant={variant}
            data-testid={opt.testId}
            disabled={opt.disabled}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`not-segmented-item ${fullWidth ? 'flex-1' : ''}`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
