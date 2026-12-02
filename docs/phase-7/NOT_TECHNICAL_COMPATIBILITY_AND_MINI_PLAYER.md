# NỐT — Hồ sơ Tương thích Kỹ thuật & Kiến trúc NỐT Mini

## 1. Tách bạch Thương hiệu Công khai & Định danh Kỹ thuật

| Thành phần | Thương hiệu công khai (NỐT) | Định danh kỹ thuật được bảo toàn | Lý do bảo toàn |
|---|---|---|---|
| Tên hiển thị & Cửa sổ | `NỐT` (`nốt.`) | `package.json#name = "lossless-player"` | Tránh đổi thư mục `userData` dev |
| App ID / AUMID | `NỐT` | `com.losslessplayer.desktop` | Giữ nguyên nâng cấp Windows, Taskbar pinning & định danh hệ thống |
| Thư mục dữ liệu | — | `%APPDATA%\Lossless Player` | Bảo toàn `library.db` (SQLite v10), playlists, history, lyrics, overrides, DPAPI secrets (`resolveSafeUserDataPath`) |
| Đường dẫn Connect API | `NỐT Connect` | `/doremi-connect/*`, `X-DoReMi-*`, `_doremi._tcp.local`, `doremi-pair` | Tương thích chéo DoReMi Host ↔ NỐT Client và NỐT Host ↔ DoReMi Client không cần ghép nối lại |
| Bộ cài Windows | `NOT-1.0.0-rc.9-x64-setup.exe` · Shortcut `NỐT` | `appId: com.losslessplayer.desktop`, `deleteAppDataOnUninstall: false` | Nâng cấp an toàn từ DoReMi mà không mất dữ liệu người dùng |

## 2. Kiến trúc NỐT Mini (Desktop Floating Mini Player)

- **Single AudioEngine**: `AudioEngine` và `PlaybackQueueController` tiếp tục thuộc về **Main Renderer** (`src/renderer/src/player/audio-engine.ts`). Cửa sổ chính luôn được giữ sống khi ẩn/thu nhỏ sang NỐT Mini; không khởi tạo bản sao `AudioEngine` thứ hai.
- **Cửa sổ nhẹ độc lập**: `MiniPlayerWindowManager` (`src/main/windows/mini-player-window.ts`) quản lý duy nhất 1 `BrowserWindow` không viền, trong suốt, tải entry riêng `src/renderer/mini-player.html` (`mini-player-main.tsx` → `DesktopMiniPlayerApp.tsx`, bundle ~16 kB). Không mount Library, Sidebar, Scanner hay Connect sampler.
- **Hai chế độ hiển thị**:
  - **Chuẩn (Standard)**: `364 × 136` logical px — Ảnh bìa, tên bài hát, nghệ sĩ, tua tiến trình, Previous/Play-Pause/Next, âm lượng/tắt tiếng, ghim trên cùng, chuyển chế độ siêu gọn, mở lại cửa sổ chính, ẩn.
  - **Siêu gọn (Ultra Compact)**: `260 × 60` logical px — Ảnh bìa/biểu tượng NỐT, tiêu đề (hỗ trợ tên tiếng Việt dài), Previous/Play-Pause/Next, thanh tiến trình tối giản 2px, nút mở rộng.
- **Đồng bộ trạng thái & IPC bảo mật**:
  - Cầu nối `src/renderer/src/player/mini-player-bridge.ts` xuất `MiniPlayerSnapshot` thu gọn (không chứa token, secret hay danh sách thư viện) với nhịp giới hạn ~450ms (lập tức khi đổi bài hoặc Play/Pause).
  - Tất cả kênh `mini-player:*` kiểm tra `event.sender.id` (chỉ Main Renderer được publish state; chỉ Main/Mini Window được gửi action) và `validateMiniPlayerAction` (allowlist action + kiểm tra biên `seek >= 0`, `volume ∈ [0, 1]`).
- **Đa màn hình, DPI & Bounds**:
  - `resolveMiniPlayerBounds` (`src/main/utils/mini-player-bounds.ts`) dùng tọa độ logic `screen.getAllDisplays()`, mặc định góc dưới-phải `workArea` chính phía trên Taskbar, hỗ trợ hít cạnh (`snapToEdges`), và tự động kẹp hoặc hồi về màn hình chính khi ngắt kết nối màn hình phụ hoặc `powerMonitor.on('resume')`.
- **Tùy chọn & Ngữ nghĩa Đóng/Ẩn/Thoát**:
  - Lưu trong `PersonalizationPreferences.miniPlayer` (Cài đặt → Giao diện): `enabled` (`true`), `autoOnMinimize` (`false`, opt-in để giữ thu nhỏ Windows bình thường), `alwaysOnTop` (`true`), `snapToEdges` (`true`), `preferredMode` (`'standard'`).
  - Đóng/ẩn NỐT Mini không dừng nhạc; có thể mở lại từ thanh phát nhạc (`enter-desktop-mini-btn`) hoặc System Tray (`Mở NỐT`, `Mở NỐT Mini`, `Phát / Tạm dừng`, `Thoát NỐT`). Khi thoát ứng dụng, `before-quit` hủy `MiniPlayerWindowManager` và `Tray` sạch sẽ.
