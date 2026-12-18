export interface ReleaseNoteGroup {
  features: string[];
  improvements: string[];
  fixes: string[];
}

export interface BundledReleaseNotesEntry {
  version: string;
  releaseDate: string;
  titleVi: string;
  titleEn: string;
  groups: ReleaseNoteGroup;
  releasePageUrl: string;
}

export const BUNDLED_RELEASE_NOTES: Readonly<Record<string, BundledReleaseNotesEntry>> = {
  '1.2.0': {
    version: '1.2.0',
    releaseDate: '2026-12-18',
    titleVi: 'NỐT v1.2.0 — Có gì mới',
    titleEn: "NỐT v1.2.0 — What's New",
    groups: {
      features: [
        'Tích hợp Google Drive: duyệt thư viện đám mây, phát nhạc trực tuyến (AAC/ALAC/FLAC), tải ngoại tuyến có chọn thư mục và tách biệt với thư viện cục bộ.',
        'NỐT Recap & Lịch sử nghe nhạc: tổng hợp thống kê nghe nhạc theo thời gian và bài hát yêu thích.',
        'Cập nhật thông minh qua GitHub Releases: ưu tiên tải vi sai (Delta Update) tiết kiệm băng thông, xác minh SHA-512 và giữ nguyên dữ liệu người dùng.',
        'Thông báo "Có gì mới" ở lần khởi động đầu tiên sau khi nâng cấp.',
      ],
      improvements: [
        'Làm mới thanh điều khiển Now Playing 3 vùng cân đối, đồng bộ giao diện kính và màu nhấn.',
        'Focus Vinyl nâng mật độ phổ âm lên 260 thanh; Orbital giữ vòng phổ 360° và chuyển động mượt khi mở lời bài hát.',
        'Floating Player & NỐT Mini sử dụng Waveform tĩnh 72 thanh ổn định, tiết kiệm CPU/GPU.',
        'Đồng bộ System Theme (Sáng/Tối theo Windows) nhất quán trên cả cửa sổ chính và NỐT Mini.',
      ],
      fixes: [
        'Khắc phục tương tác điều khiển phát nhạc, giữ trạng thái lời bài hát và ổn định chuyển bài Auto Continue.',
        'Đóng gói đầy đủ Rust Native Core (addon.node) và Native Analyzer Worker trong bản cài đặt Windows.',
      ],
    },
    releasePageUrl: 'https://github.com/Skibida-nana/DoReMi-/releases',
  },
};

export function findBundledReleaseNotes(version: string): BundledReleaseNotesEntry | null {
  const normalized = (version || '').trim().replace(/^v/i, '');
  if (BUNDLED_RELEASE_NOTES[normalized]) {
    return BUNDLED_RELEASE_NOTES[normalized];
  }
  const baseSemver = normalized.split('-')[0];
  return BUNDLED_RELEASE_NOTES[baseSemver] ?? null;
}
