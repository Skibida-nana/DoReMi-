# NỐT 2.0 — UI/UX & DESIGN SKILLS BASELINE AUDIT (M00)

## 1. Xác minh Design Skills đã cài trên Antigravity

| Skill | Đường dẫn | Phiên bản / Tác giả | Quy tắc áp dụng cho NỐT 2.0 | Quy tắc KHÔNG phù hợp (loại trừ) |
|---|---|---|---|---|
| **Unslop** | `C:\Users\Admin\.gemini\config\skills\unslop\SKILL.md` (+ `references/signs.md`) | `CC-BY-4.0`, Damir Sokolovsky (`@heydamir`) | 9-pass redline (4px grid spacing, 1 neutral ramp + 1 accent, 1 icon set `lucide-react` 16/18px, plain Vietnamese copy bỏ `!` và placeholder dài, sentence case bỏ uppercase tracked labels, `tabular-nums`, nested radius, bỏ `transition-all`/`animate-pulse`) | Không xóa **artwork-derived ambient lighting**, **Focus Vinyl arc**, **Orbital 360°**, hay **Editorial 7-card gallery**; không thay bằng giao diện xám đơn điệu làm mất bản sắc Listening Room |
| **TasteSkill** (`design-taste-frontend`) | `C:\Users\Admin\.gemini\config\skills\design-taste-frontend\SKILL.md` | **Taste Skill 2.6** | Art direction rõ ràng (`Product / Character / World / Moments / Signature`), tương phản Light/Dark, hierarchy theo kích thước & không gian, keyboard/focus & reduced-motion | Bỏ qua quy tắc *8+ sections* của marketing landing page (NỐT là desktop/mobile audio workspace, dùng mục Dashboard/App) |
| **Taste Copywriting** | `C:\Users\Admin\.gemini\config\skills\taste-copywriting\SKILL.md` | Kèm Taste Skill | Nhãn nút 2–4 từ rõ hành động, báo lỗi nêu nguyên nhân & nút thử lại cụ thể, số liệu/định dạng đồng nhất | Không áp dụng quy tắc ngữ pháp tiếng Đức (`du`/`Sie`) — giữ tiếng Việt/Anh tự nhiên của NỐT |

## 2. Audit ảnh chụp Baseline thực tế (M00)

- **Windows (`fix/windows-host-v2-clean-baseline` @ `990af83`, `1280×800` & maximized):** 15 ảnh chụp tại `docs/not-2.0/qa/screenshots/windows/` (`01-floating-player...` đến `15-settings.png`).
  - *Điểm mạnh cần bảo toàn:* Editorial Gallery, Standard Now Playing (`03-now-playing-standard-dark.png`, `09-now-playing-standard-light.png`), Quick EQ popover (`04`), Focus Vinyl vòng cung + phổ (`05`), Orbital 360° (`06`, `07`), Desktop MiniPlayer (`02`).
  - *Điểm cần polish ở M06:* Một số nhãn phụ/badge kỹ thuật ở `Settings` và `Connect` (`13-connect.png`, `15-settings.png`) có mật độ thông tin dày; nhiều lớp `transition-all` / tracking chữ hoa trong CSS; trạng thái rỗng thư viện (`11-library-empty.png`) cần hướng dẫn nhập nhạc rõ ràng hơn theo Taste Copywriting.
- **Android (`NOT_Phone_QA` AVD `1080×2400`, APK `1.0.0-rc.14-hotfix.2`):** 2 ảnh chụp tại `docs/not-2.0/qa/screenshots/android/` (`01-android-portrait.png`, `02-android-landscape.png`).
  - *Điểm cần xử lý:* `STG0-12` (`MiniPlayer` live waveform fail trên TS test), `STG0-13` (khoảng hở timestamp landscape trên Focus Vinyl), và đồng bộ mật độ chạm ≥48dp ở M06.
- **Honor X9e Pro vật lý:** `NOT_RUN / BLOCKED` (0 thiết bị ADB trong M00).
