# NOT_UI_REDESIGN_BACKLOG.md — Danh sách Vấn đề & Hạng mục Tinh chỉnh UI/UX NỐT

> **Ngày**: 2026-12-03 · **Quy chuẩn phân loại**: `P0` (Blocker nghiêm trọng) · `P1` (Lỗi usability/nhất quán lớn) · `P2` (Cải thiện có ý nghĩa) · `P3` (Hoàn thiện tùy chọn).

---

## Bảng Backlog chi tiết

| ID | Mức | Bề mặt ảnh hưởng | Mô tả & Bằng chứng | Tệp nguồn liên quan | Giải pháp đề xuất | Độ phức tạp / Rủi ro regression | Vùng bảo vệ? | Tiêu chí nghiệm thu (AC) |
|---|---|---|---|---|---|---|---|---|
| **NOT-UX-01** | **P0** | App Shell & Mini Player (`<main>`, `MiniPlayer`) | Mini Player nổi đè lên nội dung cuối trang và bị xuyên chữ bên dưới qua nền kính quá trong (`01-home-default-frosted.png`, `05-library-frosted.png`). | `src/renderer/src/app/App.tsx`, `src/renderer/src/components/MiniPlayer.tsx`, `src/renderer/src/styles/index.css` | Thêm `scroll-padding-bottom` / `pb-28` cho `<main>` ở các route không phải Now Playing; tạo token `--surface-floating-player` có độ đục tối thiểu `0.86` (Dark) / `0.92` (Light) + scrim đáy nhẹ. | Thấp / Thấp | Có chạm `MiniPlayer.tsx` (chỉ sửa độ đục/padding, giữ nguyên layout) | Cuộn tới cuối mọi trang không bị che nút cuối; chữ dưới Mini Player không xuyên qua gây nhiễu đọc ở mọi preset `crystal`..`solid`. |
| **NOT-UX-02** | **P0** | Sidebar (`960×600` responsive) | Ở chiều cao `600px` (`13-responsive-960x600.png`), tổng chiều cao 10 nút + avatar vượt quá `600px`, làm nút Settings ở đáy bị cắt cụt. | `src/renderer/src/components/Sidebar.tsx` | Cho vùng `<nav>` cuộn dọc ẩn thanh cuộn (`overflow-y-auto scrollbar-none`) và giảm gap/padding theo media query `max-h-[680px]` để 100% nút luôn truy cập được. | Thấp / Thấp | Không | Tại `960×600`, cả Avatar lẫn nút Settings ở đáy hiển thị trọn vẹn và bấm được bằng chuột/bàn phím. |
| **NOT-UX-03** | **P1** | Light Mode + Ảnh nền / Gradient (`App.tsx`, `index.css`) | Trên nền sáng có gradient/ảnh nền (`09-home-custom-bg-light.png`), `--text-muted` và tiêu đề phụ tụt contrast dưới `4.5:1`. | `src/renderer/src/app/App.tsx`, `src/renderer/src/styles/index.css` | Tăng ngưỡng sàn scrim sáng khi `isLight` hoặc thêm lớp bảo vệ đọc (adaptive light scrim) + điều chỉnh `--text-muted` Light Mode đậm hơn (`#4B5568`) để đạt `>= 4.5:1`. | Trung bình / Thấp | Không (không áp dụng cho Playlists/Now Playing) | Kiểm tra contrast trên `09-home-custom-bg-light.png`: mọi chữ phụ đạt `>= 4.5:1`. |
| **NOT-UX-04** | **P1** | Home Discovery — Featured Daily Mix | `HomePage.tsx` (dòng 730–731) hardcode `rgba(255,255,255,0.88)` / `rgba(20,23,30,0.86)`, tạo mảng đục lạc tông so với hệ thống `--glass-opacity` và `09-home-custom-bg-light.png`. | `src/renderer/src/pages/HomePage.tsx` | Thay gradient cứng bằng `lp-glass-panel` kết hợp vệt tint nhẹ từ `rgba(var(--user-accent-rgb), 0.14)` tôn trọng `--glass-opacity`. | Thấp / Thấp | Không (`HomePage` Discovery, ngoài Editorial Gallery 7 thẻ) | Thẻ Tuyển chọn khởi đầu đồng nhất chất liệu với phần còn lại của Home trên mọi preset `crystal`..`solid`. |
| **NOT-UX-05** | **P1** | Hệ thống Dropdown toàn app (17 `<select>`) | 17 thẻ `<select>` gốc dùng menu OS Windows (nền tối/sáng mặc định + highlight xanh dương `#0078D7`). | `LibraryPage.tsx`, `ServerPage.tsx`, `PlaylistDetailPage.tsx`, `LibraryFoldersTab.tsx`, `LibrarySourcePicker.tsx`, `LibrarySourcesAndMissingModal.tsx`, `ParametricEqPanel.tsx`, `RemoteLibraryBrowser.tsx`, `NowPlayingPage.tsx` | Xây dựng 1 component `CustomSelect` dùng `OverlayPortal` + `computeAnchoredPopoverPosition`, hỗ trợ keyboard (`Arrow`, `Enter`, `Esc`), theo theme & accent, thay thế dần 17 `<select>`. | Trung bình / Trung bình | Có 1 `<select>` trong `NowPlayingPage.tsx` (dòng 2555) | Mở mọi dropdown trong app đều hiện menu kính/bo góc đúng theme, highlight theo `--user-accent`, điều hướng bàn phím đầy đủ. |
| **NOT-UX-06** | **P1** | Focus Visibility & Keyboard Navigation | Cần đảm bảo `:focus-visible` ở Light Mode dùng `lightSafeHex` và không bị thanh cố định che khuất (`Focus Not Obscured`). | `src/renderer/src/styles/index.css`, `src/renderer/src/app/App.tsx` | Dùng biến `--user-accent` (đã qua `lightSafeHex` ở Light Mode) cho `:focus-visible` + `scroll-padding-bottom` trên container cuộn. | Thấp / Thấp | Không | Tab qua toàn bộ điều khiển ở cả Dark/Light Mode đều thấy vòng focus rõ, không bị Mini Player che. |
| **NOT-UX-07** | **P1** | Brand Identity `nốt.` & SVG Audit | `brand-preview.png` dùng chữ hoa `NỐT.` + `Resonance` chưa đúng định hướng `nốt.` + đĩa than lồng chữ `ố`; `wordmark-light.svg` còn `<text>` sống (`FAIL`). | `build/brand/*`, `src/renderer/src/assets/brand/*`, `scripts/generate-not-rc5-brand.mjs` | Sau khi chủ dự án duyệt Concept trong `NOT_BRAND_DIRECTION.md`, xuất bộ SVG chuẩn (outlined path, `<title>`, flat master `<= 2` màu) và `icon.ico`/`tray.ico`. | Trung bình / Thấp | Không | `svg_audit.py` đạt `0 FAIL`, `>= 90/100`; hiển thị sắc nét ở `16px` Taskbar/Tray. |
| **NOT-UX-08** | **P2** | `LibraryPage` Toolbar Density | Thanh đầu trang Library (`05-library-frosted.png`) có 2 tầng nút dày đặc trước danh sách bài hát. | `src/renderer/src/pages/LibraryPage.tsx` | Gom nút ít dùng vào menu ngữ cảnh / Progressive Disclosure, giữ thanh tab + Tìm nhanh + Phát tất cả gọn gàng. | Trung bình / Trung bình | Không | Giảm chiều cao vùng header Library, tăng không gian hiển thị danh sách bài hát. |
| **NOT-UX-09** | **P2** | `ServerPage` Information Architecture (`UI-BACKLOG-04`) | `ServerPage.tsx` vẫn chứa nhiều khối quản trị Host/Client/Diagnostics dài trên cùng một trang. | `src/renderer/src/pages/ServerPage.tsx` | Tách rõ 2 chế độ **Kết nối (Client)** và **Chia sẻ (Host)**; đưa thông số mạng/bảo mật sâu vào khối **Nâng cao** đóng mặc định. | Trung bình / Trung bình | Không (bảo toàn 100% guard bảo mật & ConnectStore) | Người dùng mới ghép Client trong <= 3 bước rõ ràng; toàn bộ test Connect pass. |
| **NOT-UX-10** | **P2** | `DesktopMiniPlayerApp` Contrast & Shape Scale | `DesktopMiniPlayerApp.tsx` hardcode `color: '#FFFFFF'` trên nút accent; các trang dùng xen kẽ `rounded-[22..28px]`. | `src/renderer/src/components/DesktopMiniPlayerApp.tsx`, `src/renderer/src/pages/*.tsx` | Dùng `onAccentText` từ `theme-presets.ts`; chuẩn hóa radius token (`10px` / `16px` / `22px` / `9999px`) và semantic status colors (`--status-*`). | Thấp / Thấp | `MiniPlayer` (cửa sổ desktop) | Nút Play trên `NỐT Mini` đạt contrast >= 4.5:1 với mọi accent sáng/tối. |
| **NOT-UX-11** | **P3** | Empty / Loading / Error State Consistency | Trạng thái trống/lỗi ở Playlist, Library, Search, Mix có style chưa đồng nhất hoàn toàn. | `PlaylistsPage.tsx`, `LibraryPage.tsx`, `SearchPage.tsx`, `ServerPage.tsx` | Chuẩn hóa 1 component `EmptyStateCard` nhẹ dùng chung (icon SVG nhất quán, tiêu đề, 1 dòng giải thích, 1 CTA chính). | Thấp / Thấp | `PlaylistsPage` (giữ nguyên Giant Typography phía sau) | Mọi màn hình trống đều nhất quán, rõ hành động tiếp theo. |
| **NOT-UX-12** | **P3** | Dev Storyboard & Hardcoded Hex Cleanup | `VinylStoryboardPage.tsx` và vài điểm lẻ trong `ProfilePage.tsx` còn hex cứng (`#F5F6F8`, `#8B5CF6`). | `src/renderer/src/pages/VinylStoryboardPage.tsx`, `ProfilePage.tsx` | Thay hex cứng bằng CSS variables ngữ nghĩa (`var(--text-primary)`, `var(--user-accent)`). | Thấp / Thấp | Không | Không còn hex cứng sai theme trong renderer pages. |


---

## Trạng thái xử lý sau Final Visual Refinement (2026-12-03)

| ID | Trạng thái | Ghi chú bằng chứng |
|---|---|---|
| **NOT-UX-01** | `FIXED` (Awaiting Physical UAT) | `--surface-floating-player` + `pb-28` + `scrollPaddingBottom: 112px` (`App.tsx`, `MiniPlayer.tsx`, `index.css`). |
| **NOT-UX-02** | `FIXED` (Visually Verified) | `Sidebar.tsx` cuộn dọc ẩn scrollbar; nút Settings hiển thị trọn vẹn ở `960×600`. |
| **NOT-UX-03** | `FIXED` (Awaiting Physical UAT) | `--text-secondary: #2B3140`, `--text-muted: #3E4556`, và top atmospheric veil trong `App.tsx` giữ nguyên wallpaper cá nhân. |
| **NOT-UX-04** | `FIXED` (Visually Verified) | `HomePage.tsx` bỏ gradient cứng trắng/đen, dùng `lp-glass-panel` + radial accent + bố cục bất đối xứng với `Continue Listening`. |
| **NOT-UX-05** | `FIXED` (Awaiting Codex/UAT) | `CustomSelect.tsx` trên `OverlayPortal` đã thay **17/17** thẻ `<select>` gốc trên 9 tệp. |
| **NOT-UX-06** | `FIXED` (Awaiting Physical UAT) | `:focus-visible` dùng `var(--user-accent)` + `scrollPaddingBottom: 112px`. |
| **NOT-UX-07** | `FIXED` (Visually Verified) | Bộ `nốt.` / `n.` (`Concept 03 — Editorial Signature`, `98–100/100` `svg_audit.py`), `NotBrandMark.tsx`, `TopHeader.tsx` (chỉ hiển thị `nốt.`). |
| **NOT-UX-08** | `FIXED` (Visually Verified) | `LibraryPage.tsx` thu gọn toolbar `lp-glass-subtle`, bỏ khung lồng, bỏ pill định dạng, ẩn action phụ tới khi hover/focus. |
| **NOT-UX-09** | `PARTIALLY_FIXED` | Đã thay 4 `<select>` trong `ServerPage.tsx` bằng `CustomSelect`; giữ nguyên cấu trúc guard `ConnectStore` chờ Codex kiểm toán trước khi tách sâu hơn. |
| **NOT-UX-10** | `FIXED` (Awaiting Physical UAT) | `DesktopMiniPlayerApp.tsx` dùng `getContrastOnAccent(accent)`; chuẩn hóa `--radius-*` trong `index.css`. |
| **NOT-UX-11** | `FIXED` | Tạo `EmptyStateCard.tsx` dùng chung. |
| **NOT-UX-12** | `DEFERRED` (Dev-Only) | `VinylStoryboardPage.tsx` là trang dev nội bộ (`UX-37`), không ảnh hưởng release UI. |

## Đối chiếu Codex trên ứng viên nội bộ

| ID | Disposition và evidence |
|---|---|
| NOT-UX-01 | Sàn kính pill 0.86/0.92; hit-test action cuối trong Library ở 960×600 CSS đạt; text bleed trên wallpaper thật còn A26. |
| NOT-UX-02 | Capture Home 960×600 CSS, Sidebar hiện Settings; thử Tab và window chrome vật lý A26. |
| NOT-UX-03 | Phát hiện contrast thấp ở caption Chọn nhanh, thêm lớp bảo vệ ngay quanh caption; 5 mẫu composited 6.75–6.93:1. Các vùng và wallpaper khác còn A25–A26. |
| NOT-UX-04 | Giữ Featured Mix dùng glass/accent và bố cục Home được duyệt; runtime xem 4 preset. |
| NOT-UX-05 | 17 call sites, 9 tệp. Sửa keyboard/focus/ARIA và lớp dropdown modal; runtime Library, lyrics modal đạt. |
| NOT-UX-06 | Kiểm Tab/Escape, focus và hit-test action cuối. Narrator, các DPI Windows, toàn bộ bề mặt còn A26. |
| NOT-UX-07 | Raster ICO/PNG lại từ master n.; runtime tint đúng glyph. Kiểm shell Windows A32. |
| NOT-UX-08 | Giữ toolbar/row đã duyệt. Chặn key event ở action con kích hoạt playback của row. Favorite qua Space và hit-test nút cuối đạt. |
| NOT-UX-09 | `PARTIALLY_FIXED`. Guard giữ nguyên, handoff tổ chức vai trò và Advanced ở RC-A07, không rewrite ServerPage. |
| NOT-UX-10 | NỐT Mini chọn foreground theo luminance tuyến tính; kiểm A13 trên cửa sổ vật lý. |
| NOT-UX-11 | Kiểm source component chung và Home fixture; toàn bộ empty/error routes còn A01/A27. |
| NOT-UX-12 | `DEFERRED` cho Storyboard. Không thấy Storyboard trong ASAR; diagnostics nội bộ còn phục vụ UAT. |

[Báo cáo audit và bằng chứng](NOT_FINAL_TECHNICAL_AUDIT.md).
