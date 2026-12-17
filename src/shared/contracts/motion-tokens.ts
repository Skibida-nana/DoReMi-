export type MotionMode = 'auto' | 'full' | 'balanced' | 'lite' | 'reduced';
export type EffectiveMotionMode = 'full' | 'balanced' | 'lite' | 'reduced';
export type AdpoPressureLevel = 'normal' | 'elevated' | 'critical';

export const MOTION_DURATIONS_MS = {
  instant: 0,
  micro: 100,
  fast: 140,
  control: 180,
  overlay: 210,
  page: 260,
  modal: 300,
  ambient: 480,
  story: 600,
} as const;

export const MOTION_EASINGS = {
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  emphasized: 'cubic-bezier(0.2, 0, 0, 1)',
  springSnappy: 'cubic-bezier(0.16, 1, 0.3, 1)',
  linear: 'linear',
} as const;

export const MOTION_PRESETS = {
  fadeIn: {
    durationMs: MOTION_DURATIONS_MS.fast,
    easing: MOTION_EASINGS.enter,
    keyframes: [{ opacity: 0 }, { opacity: 1 }],
  },
  fadeOut: {
    durationMs: MOTION_DURATIONS_MS.micro,
    easing: MOTION_EASINGS.exit,
    keyframes: [{ opacity: 1 }, { opacity: 0 }],
  },
  scaleIn: {
    durationMs: MOTION_DURATIONS_MS.control,
    easing: MOTION_EASINGS.springSnappy,
    keyframes: [
      { opacity: 0, transform: 'scale(0.97)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
  },
  scaleOut: {
    durationMs: MOTION_DURATIONS_MS.fast,
    easing: MOTION_EASINGS.exit,
    keyframes: [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(0.98)' },
    ],
  },
  pressFeedback: {
    durationMs: MOTION_DURATIONS_MS.micro,
    easing: MOTION_EASINGS.springSnappy,
    scale: 0.97,
  },
} as const;

export const MOTION_MODE_LABELS: Record<MotionMode, { label: string; description: string }> = {
  auto: {
    label: 'Tự động (Khuyên dùng)',
    description: 'Tự điều chỉnh theo nguồn pin, áp lực tài nguyên ADPO và cài đặt hệ thống.',
  },
  full: {
    label: 'Đầy đủ (Full)',
    description: 'Bật toàn bộ hiệu ứng chuyển động mượt mà và chuyển cảnh nền.',
  },
  balanced: {
    label: 'Cân bằng (Balanced)',
    description: 'Giữ phản hồi tương tác rõ ràng, giảm bớt hiệu ứng nền tốn GPU.',
  },
  lite: {
    label: 'Nhẹ (Lite)',
    description: 'Ưu tiên phản hồi nút bấm tức thì, tắt chuyển động trang trí.',
  },
  reduced: {
    label: 'Giảm chuyển động (Reduced)',
    description: 'Tắt chuyển động không thiết yếu, hỗ trợ khả năng tiếp cận.',
  },
};
