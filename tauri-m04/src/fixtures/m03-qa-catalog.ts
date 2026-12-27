import { groupTimedLyricLines, parseLrcContent, type TimedLyricGroup } from '../../../src/shared/utils/lyrics-parser';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../../../src/renderer/src/assets/default-artwork';

export interface M03EditorialPlaylist {
  id: string;
  name: string;
  subtitle: string;
  trackCount: number;
  accentHex: string;
  secondaryHex: string;
  coverUrl: string;
  codecHint: string;
}

export const M03_QA_PLAYLISTS: M03EditorialPlaylist[] = [
  {
    id: 'qa-pl-1',
    name: 'M03 Lossless Reference',
    subtitle: 'WAV / FLAC 16–24 bit · WASAPI',
    trackCount: 5,
    accentHex: '#8B5CF6',
    secondaryHex: '#4C1D95',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'FLAC · WAV · ALAC',
  },
  {
    id: 'qa-pl-2',
    name: 'Phòng Thu Đêm',
    subtitle: 'Hi-Res 24-bit / 192 kHz · QA Fixture',
    trackCount: 3,
    accentHex: '#38BDF8',
    secondaryHex: '#0C4A6E',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: '24/192 FLAC',
  },
  {
    id: 'qa-pl-3',
    name: 'Giai Điệu Acoustic',
    subtitle: 'ALAC Apple Lossless · QA Fixture',
    trackCount: 4,
    accentHex: '#F59E0B',
    secondaryHex: '#78350F',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'ALAC 16/44.1',
  },
  {
    id: 'qa-pl-4',
    name: 'Lossy Parity Suite',
    subtitle: 'MP3 CBR/VBR · AAC ADTS/M4A',
    trackCount: 6,
    accentHex: '#10B981',
    secondaryHex: '#064E3B',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'MP3 · AAC',
  },
  {
    id: 'qa-pl-5',
    name: 'Opus & Vorbis Lab',
    subtitle: 'Ogg Vorbis · Opus Ogg/WebM',
    trackCount: 5,
    accentHex: '#EC4899',
    secondaryHex: '#831843',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'OPUS · VORBIS',
  },
  {
    id: 'qa-pl-6',
    name: 'Focus Vinyl Testbench',
    subtitle: 'Đĩa than & Lời cong tiếng Việt',
    trackCount: 4,
    accentHex: '#A69B87',
    secondaryHex: '#252523',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'VINYL · LRC',
  },
  {
    id: 'qa-pl-7',
    name: 'DSP & Signal Path',
    subtitle: 'Quick EQ A/B · Pure Audio Bypass',
    trackCount: 7,
    accentHex: '#6366F1',
    secondaryHex: '#1E1B4B',
    coverUrl: DEFAULT_DOREMI_ARTWORK_URL,
    codecHint: 'DSP · PURE',
  },
];

const SAMPLE_VIETNAMESE_LRC = `
[00:00.00]Nốt nhạc đầu tiên vang lên giữa căn phòng tĩnh lặng
[00:00.80]Đĩa than quay đều mang theo hơi ấm analog nguyên bản
[00:01.60]Từng dải tần số tách bạch qua bộ giải mã Rust thuần túy
[00:02.40]Không qua trình duyệt, không tầng trung gian dư thừa
[00:03.20]Giữ trọn bản sắc thiết kế từ những phiên bản đầu tiên
[00:04.00]Ánh sáng dịu nhẹ phản chiếu trên mặt đĩa màu ngọc trai
[00:04.80]Lời bài hát uốn cong theo viền tròn quen thuộc của Focus Vinyl
[00:05.60]Cần kim hạ xuống đúng rãnh nhạc ổn định qua từng nhịp phách
[00:06.40]Từ Standard đến Orbital, mọi chuyển động đều liền mạch
`;

export const M03_SAMPLE_LYRIC_GROUPS: TimedLyricGroup[] = groupTimedLyricLines(
  parseLrcContent(SAMPLE_VIETNAMESE_LRC).lines,
);
