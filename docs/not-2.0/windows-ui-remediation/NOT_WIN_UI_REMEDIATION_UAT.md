# NỐT 2.0 — Windows UI Remediation UAT Checklist

## Technical Acceptance Gates (Antigravity Verified)
| Gate | Description | Status |
| :--- | :--- | :--- |
| **Gate A — Lyrics** | `[ti:]/[ar:]/[by:]` & `<mm:ss.xx>` stripped; Standard & Enhanced LRC parsed | **PASS** |
| **Gate B — Waveform Seekbar** | Two-tier mirrored static waveform seekbar across all 3 modes; click/drag preview & seek-on-release | **PASS** |
| **Gate C — Audio Visualizer** | 1024-pt/30Hz FFT + direct Catmull-Rom + `tanh` soft-knee; real motion bursts | **PASS** |
| **Gate D — Vinyl & Orbital Artwork** | `80.9%` (`338/418`) artwork + 2 outer LP grooves + tonearm clearance | **PASS** |
| **Gate E — Mode Settings Isolation** | Independent `standard`, `focus`, `orbital` persisted settings & menus | **PASS** |
| **Gate F — Geometry & UI Quality** | `76px` sidebar clearance, `scale(1.12)` seek parallax, Light/Dark, `1280×720`, `1920×1080` fullscreen | **PASS** |
| **Gate G — Performance** | Cold `2434 ms` / Warm `2235 ms`, `cache/waveforms/` disk cache | **PASS** (GPU/WASAPI dropout counter `NOT_RUN`) |
| **Gate H — Ecosystem Regression** | `not-connect` Rust tests, `iur-update-system` tests, `release/v1.2.0/` untouched | **PASS** (Live Honor X9e Pro LAN test `NOT_RUN`) |
| **Gate I — Owner Physical UAT** | Final visual, audio, and multi-DPI confirmation by Product Owner | **NOT_RUN** (`OWNER UAT REQUIRED`) |

## Product Owner Physical UAT Checklist
- [ ] **[NOT_RUN]** `WIN-UI-01`: Mở bài hát Enhanced LRC và Standard LRC trên Windows — xác nhận không còn `[ti:]`, `[ar:]`, `[by:]`, `[00:xx.xx]`, `<00:xx.xx>` ở Now Playing, Focus Vinyl và Orbital.
- [ ] **[NOT_RUN]** `WIN-UI-02`: Kiểm tra thanh tua dạng waveform hai tầng phản chiếu mật độ cao ở cả 3 chế độ và MiniPlayer; kiểm tra click/kéo tua mượt, không giật tiếng.
- [ ] **[NOT_RUN]** `WIN-UI-03`: Phát nhạc có bass/vocal/dynamic range cao — xác nhận sóng âm Now Playing, Focus Vinyl và Orbital biến thiên tự nhiên, không bão hòa thành khối chữ nhật.
- [ ] **[NOT_RUN]** `WIN-UI-04`: Mở Focus Vinyl & Orbital — xác nhận artwork lớn (~81%), 2 rãnh đĩa ngoài sắc nét, cần kim nằm gọn trên rãnh ngoài không chạm mép artwork.
- [ ] **[NOT_RUN]** `WIN-UI-05`: Tắt sóng âm / ẩn controls ở Now Playing → chuyển sang Focus Vinyl & Orbital → xác nhận không ảnh hưởng chéo; nhấn `Escape` khi ẩn controls để khôi phục controls mà không thoát sai mode.
- [ ] **[NOT_RUN]** `WIN-UI-06/07`: Mở Sidebar trong Now Playing (không bị sóng âm/layout đè lên Sidebar); kéo waveform seekbar để kiểm tra tooltip thời gian và parallax artwork không hở viền.
- [ ] **[NOT_RUN]** `WIN-UI-11`: Kiểm tra Dark/Light mode, Fullscreen (`F11`), cửa sổ nhỏ `1280×720`, và màn hình DPI `125%/150%` (nếu có).
- [ ] **[NOT_RUN]** Regression: Phát FLAC/ALAC/WAV local, Host V2 kết nối Android Honor X9e Pro, kiểm tra `release/v1.2.0/` hoạt động bình thường.
