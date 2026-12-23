# NOT_IUR_R02_FIX1_PHYSICAL_UAT.md — Bộ Kiểm thử Vật lý Tổng hợp (FIX1 · `v1.2.0-dev.5`)

> **Cách cập nhật nhanh:** Nếu máy đang cài `1.2.0-dev.1..4`, mở **Cài đặt → Cập nhật → chọn kênh `Dev / Internal` → Kiểm tra cập nhật** để tải Delta (~6 MB) lên thẳng **`v1.2.0-dev.5`** từ GitHub Releases. Hoặc cài mới [`NOT-1.2.0-dev.5-x64-setup.exe`](../../qa/packaged/iur-r02-fix1-uat/fix1-dev5/NOT-1.2.0-dev.5-x64-setup.exe).

### A — Spectrum & Waveform
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-A1` | Now Playing / Focus Vinyl (260 thanh) / Orbital (vòng phổ 360°) hiển thị phổ âm phản ứng theo nhạc, bật/tắt `orbital-spectrum-toggle` hoạt động & lưu sau khi đổi mode/đổi bài. | `NOT_RUN` | |
| `UAT-A2` | `MiniPlayer` & `NỐT Mini` hiển thị Static Waveform 72 thanh (`HybridWaveformSeekBar`), click/drag seek chính xác, đổi bài cập nhật waveform mới. | `NOT_RUN` | |

### B — Theme & Background
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-B1` | Đổi Windows System Theme (Light ↔ Dark) → NỐT & NỐT Mini đồng bộ nền tự động; thử Light/Dark/Accent/Custom Background/Blur/Overlay/Opacity. | `NOT_RUN` | |

### C — Protected Now Playing UI
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-C1` | Standard Mode, Focus Vinyl, Orbital Mode, Radial Lyrics, Transport Bar, Playback Options, Quick EQ, Queue, Fullscreen/Esc khớp hoàn toàn với R19. | `NOT_RUN` | |

### D — Full Application Regression
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-D1` | Library, Search, Playlist, Home Discovery (7 thẻ Editorial), Audio Engine (FLAC/ALAC/WAV, WASAPI), Local/LAN/Remote, Google Drive, Year Recap, Settings, Branding/Taskbar Icon. | `NOT_RUN` | |

### E — Live GitHub Update
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-E1` | Từ `dev.1..4` cập nhật Delta qua GitHub lên `v1.2.0-dev.5`: nhận đúng version, tải ~6 MB, cài đặt sạch, tự mở lại, bảo toàn toàn bộ dữ liệu. | `NOT_RUN` | |

### F — Post-Update Feature Parity
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-F1` | Sau khi cập nhật Delta lên `v1.2.0-dev.5`, kiểm tra lại Spectrum Orbital/Focus, Static Waveform MiniPlayer, System Theme, Google Drive, Year Recap hoạt động 100%. | `NOT_RUN` | |

### G — Final Performance
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-G1` | Không giật audio, không freeze UI, không tăng RAM/CPU bất thường, không có process `NOT.exe` dư sau khi đóng. | `NOT_RUN` | |
