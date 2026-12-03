# NOT_UI_UX_AUDIT.md — Kiểm toán Toàn diện Giao diện & Trải nghiệm NỐT

> **Ngày kiểm toán**: 2026-12-03 · **Phương pháp**: Kiểm tra mã nguồn `src/renderer/src/*` kết hợp đối chiếu trực quan 14 ảnh runtime RC5 tại `qa/logs/phase710-adaptive-brand-personalization-rc5/`.

---

## 1. Kiểm kê toàn bộ màn hình & bề mặt (Complete UI Inventory)

| # | Bề mặt / Màn hình | Tệp nguồn chính | Mục đích chức năng | Trạng thái xác minh |
|---|---|---|---|---|
| 1 | **App Shell & Ambient Backdrop** | `src/renderer/src/app/App.tsx` | Khung ứng dụng, nền động/tùy chỉnh, vùng cuộn `<main>`, Toast | Visually verified (RC5 PNG) + Source |
| 2 | **Top Header** | `src/renderer/src/components/TopHeader.tsx` | Dải định danh `NỐT.`, Back/Forward history, badge nguồn Remote | Visually verified (RC5 PNG) + Source |
| 3 | **Sidebar** | `src/renderer/src/components/Sidebar.tsx` | Điều hướng 3 nhóm + Avatar Hồ sơ + Auto-hide ở Now Playing | Visually verified (RC5 PNG) + Source |
| 4 | **Home (Music Discovery)** | `src/renderer/src/pages/HomePage.tsx` | Tiếp tục nghe, Tuyển chọn khởi đầu, Chọn nhanh, Mix gợi ý, Album/Nghệ sĩ | Visually verified (RC5 PNG) + Source |
| 5 | **Playlists (Editorial Gallery)** | `src/renderer/src/pages/PlaylistsPage.tsx`, `EditorialPlaylistGallery.tsx`, `HomeEditorialTypography.tsx` | Phòng trưng bày 7 thẻ Editorial + Giant Typography (`PROTECTED`) | Visually verified (`10-playlists-protected.png`) |
| 6 | **Playlist Detail** | `src/renderer/src/pages/PlaylistDetailPage.tsx` | Chi tiết playlist, thêm/sắp xếp/xóa bài, đổi ảnh bìa | Source-only |
| 7 | **Mix Detail** | `src/renderer/src/pages/MixDetailPage.tsx` | Chi tiết Tuyển tập gợi ý (Daily/Artist/Genre/Rediscover Mix) | Source-only |
| 8 | **Music Library** | `src/renderer/src/pages/LibraryPage.tsx`, `LibraryFoldersTab.tsx`, `LibrarySourcePicker.tsx`, `RemoteLibraryBrowser.tsx` | Duyệt Bài hát / Album / Nghệ sĩ / Thư mục / Playlist / Yêu thích theo nguồn | Visually verified (`05-library-frosted.png`) |
| 9 | **Album Detail & Coverflow** | `src/renderer/src/pages/AlbumDetailPage.tsx`, `AlbumCoverflow.tsx`, `EditorialAlbumGallery.tsx` | Chi tiết album & Coverflow (`PROTECTED`) | Source-only |
| 10 | **Artist Detail** | `src/renderer/src/pages/ArtistDetailPage.tsx` | Chi tiết nghệ sĩ, album và danh sách bài | Source-only |
| 11 | **Search** | `src/renderer/src/pages/SearchPage.tsx` | Tìm kiếm theo nguồn (Local / Host đang chọn), lọc nhanh, gợi ý | Source-only |
| 12 | **Now Playing (Dual-Tone)** | `src/renderer/src/pages/NowPlayingPage.tsx`, `NowPlayingLyricsPanel.tsx` | Màn hình phát nhạc toàn màn hình Dual-Tone + Hàng đợi + Lyrics (`PROTECTED`) | Visually verified (`11-now-playing-dual-tone.png`) |
| 13 | **Focus Vinyl** | `src/renderer/src/components/VinylTurntable.tsx`, `FocusMinimalLyrics.tsx` | Mâm đĩa than + cần kim + Radial Lyrics vòng cung (`PROTECTED`) | Visually verified (`12-now-playing-focus-vinyl.png`) |
| 14 | **Mini Player (Trong app)** | `src/renderer/src/components/MiniPlayer.tsx`, `PlaybackOptionsPopover.tsx` | Thanh phát nổi dạng viên thuốc ở đáy cửa sổ | Visually verified (RC5 PNG) + Source |
| 15 | **NỐT Mini (Desktop Window)** | `src/renderer/src/components/DesktopMiniPlayerApp.tsx`, `src/main/windows/mini-player-window.ts` | Cửa sổ nổi Desktop độc lập (Chuẩn `364×136` / Siêu gọn `260×60`) | Source-only (RC5) |
| 16 | **Play Queue Drawer** | `src/renderer/src/components/QueueDrawer.tsx`, `PlaybackQueuePanel.tsx` | Ngăn kéo hàng đợi phát trượt từ bên phải | Source-only |
| 17 | **Audio Lab & Quick EQ** | `src/renderer/src/pages/AudioLabPage.tsx`, `GraphicEqPanel.tsx`, `ParametricEqPanel.tsx`, `QuickEqPopover.tsx` | EQ đồ họa/tham số, ReplayGain, Preamp, Preset A/B, Spectrum | Source-only |
| 18 | **NỐT Connect (Host & Client)** | `src/renderer/src/pages/ServerPage.tsx`, `AnalogResourceGauge.tsx` | Bật Host, QR pairing, LAN/Remote HTTPS, thiết bị, tài nguyên analog | Source-only |
| 19 | **Profile & Personalization** | `src/renderer/src/pages/ProfilePage.tsx`, `ProfileAvatar.tsx` | Ảnh đại diện, tên, Sáng/Tối/Hệ thống, Accent, Chất lượng, Ảnh nền | Visually verified (`06-profile-personalization.png`) |
| 20 | **Settings** | `src/renderer/src/pages/SettingsPage.tsx`, `AboutSection.tsx`, `UserGuideSection.tsx` | 7 nhóm cài đặt + Hướng dẫn + Chẩn đoán phát nhạc | Source-only |
| 21 | **Statistics** | `src/renderer/src/pages/StatisticsPage.tsx` | Thống kê lịch sử nghe cục bộ | Source-only |
| 22 | **Modals / Menus / Overlays** | `OverlayLayer.tsx`, `TrackMetadataModal.tsx`, `PlaylistPickerModal.tsx`, `LibrarySourcesAndMissingModal.tsx`, `LibraryTrackMenu.tsx` | Cổng nổi z-index, sửa tag, thêm playlist, quản lý thư mục/tệp thiếu | Source-only |
| 23 | **Dev Storyboard** | `src/renderer/src/pages/VinylStoryboardPage.tsx` | Trang thử nghiệm nội bộ trạng thái Vinyl (chỉ dev) | Source-only |

---

## 2. Điểm mạnh thiết kế cần bảo tồn (Strengths Worth Preserving)

1. **Dual-Tone Now Playing & Focus Vinyl** (`11-now-playing-dual-tone.png`, `12-now-playing-focus-vinyl.png`): Tách mảng tối/sáng thanh lịch, mâm đĩa than + cần kim chân thực, Radial Lyrics ôm vòng cung không lẫn vào bất kỳ trình phát nhạc nào khác.
2. **Editorial Playlist Gallery** (`10-playlists-protected.png`): Giant Typography `YOUR MUSIC / YOUR WORLD` và bố cục 7 thẻ giữ được cá tính biên tập rõ rệt.
3. **Overlay Layer Architecture** (`OverlayLayer.tsx`): Đã có hệ thống `OVERLAY_Z_INDEX` và `computeAnchoredPopoverPosition` tính toán chống tràn viewport.
4. **Top Header tối giản** (`TopHeader.tsx`): Đã loại bỏ nút cửa sổ giả và toolbar thừa, nhường chỗ cho native Windows chrome.

---

## 3. Các vấn đề UI/UX lớn phát hiện (Major Findings)

### F-UI-01 (P0 · Visually Verified) — Mini Player che khuất & xuyên thấu chữ nội dung bên dưới
- **Bằng chứng**: `01-home-default-frosted.png` và `05-library-frosted.png`. Ở Library, thanh Mini Player nằm đè lên dòng bài hát số 6; nền kính quá trong (`--surface-glass-strong` khi `--glass-opacity: 0.30` chỉ đạt `~0.615` alpha) khiến chữ bên dưới xuyên qua chữ của Mini Player, cả hai đều khó đọc. Đồng thời `<main>` trong `App.tsx` (dòng 377–379) thiếu `pb-28` / `scroll-padding-bottom` chuẩn.
- **Tác động**: Gây rối mắt nghiêm trọng khi cuộn danh sách dài hoặc xem cuối trang Home/Profile/Library.

### F-UI-02 (P0 · Visually Verified) — Sidebar bị cắt cụt nút Settings ở độ cao cửa sổ nhỏ (`960×600`)
- **Bằng chứng**: `13-responsive-960x600.png` + `Sidebar.tsx` dòng 354–512. Tổng chiều cao các nút (Avatar 44px + `mb-7` + `py-4` + 10 icon nav + dividers) vượt quá `600px` (~624px+), trong khi `<aside>` không có `overflow-y-auto` hay chế độ co gọn theo chiều cao (`max-h`). Nút Cài đặt (bánh răng) ở đáy bị cắt mất một nửa.
- **Tác động**: Người dùng trên màn hình laptop 1366×768 hoặc cửa sổ thu nhỏ `960×600` không thấy hoặc khó bấm nút Cài đặt.

### F-UI-03 (P1 · Visually Verified) — Mất tương phản nghiêm trọng ở Light Mode có ảnh nền / gradient
- **Bằng chứng**: `09-home-custom-bg-light.png`. Trên nền gradient sáng tím-cam, các nhãn `--text-muted` (`#5F6980`), phụ đề `Offline Windows Hi-Res Audio`, `KHÁM PHÁ BỘ SƯU TẬP`, và mô tả `Một số bản thu nổi bật...` bị chìm hẳn xuống nền, không đạt chuẩn WCAG AA `4.5:1`.
- **Nguyên nhân**: Layer overlay nền sáng trong `App.tsx` dùng `rgba(246, 247, 251, effectiveBgOverlay)` với mặc định `0.20` — quá mỏng để bảo vệ chữ tối trên ảnh nền đậm/sặc sỡ.

### F-UI-04 (P1 · Visually Verified & Source) — Thẻ Featured Daily Mix ở Home dùng gradient cứng lệch khỏi theme
- **Bằng chứng**: `HomePage.tsx` dòng 730–731 & `09-home-custom-bg-light.png`. Thẻ `Tuyển chọn khởi đầu` hardcode `rgba(255,255,255,0.88)` (Light) và `rgba(20,23,30,0.86)` (Dark), tạo ra một mảng trắng đục lạc lõng giữa các thẻ kính mờ xung quanh và không tôn trọng `--glass-opacity`.

### F-UI-05 (P1 · Source Verified) — 17 `<select>` gốc dùng menu OS mặc định (nền tối/trắng + highlight xanh dương Windows)
- **Bằng chứng**: Tìm kiếm `Select-String` tìm thấy 17 thẻ `<select>` ở `LibraryPage.tsx` (5 chỗ), `ServerPage.tsx` (4 chỗ), `PlaylistDetailPage.tsx` (2 chỗ), `LibraryFoldersTab.tsx`, `LibrarySourcePicker.tsx`, `LibrarySourcesAndMissingModal.tsx`, `ParametricEqPanel.tsx`, `RemoteLibraryBrowser.tsx`, `NowPlayingPage.tsx`.
- **Tác động**: Khi mở dropdown trên Windows, popup bung ra giao diện hệ điều hành thô cứng, highlight xanh dương `#0078D7` thay vì màu nhấn và chất liệu kính/bo góc của NỐT.

### F-UI-06 (P2 · Source Verified) — `DesktopMiniPlayerApp.tsx` bỏ qua `onAccentText` trên nút Play/Pause
- **Bằng chứng**: `DesktopMiniPlayerApp.tsx` dòng 154 & 324 hardcode `color: '#FFFFFF'` trên nền `accent`, dễ mất tương phản nếu người dùng chọn accent sáng (vàng, xanh ngọc nhạt).

### F-UI-07 (P2 · Source Verified) — `VinylStoryboardPage.tsx` và một số điểm lẻ hardcode hex màu
- **Bằng chứng**: `VinylStoryboardPage.tsx` hardcode `#F5F6F8`, `#B9BEC8`; `TopHeader.tsx` dòng 84–86 hardcode `text-emerald-400` / `text-sky-400` thay vì semantic status token; `ProfilePage.tsx` dòng 534 fallback `#8B5CF6`.

### F-UI-08 (P2 · Source Verified) — Thiếu đồng nhất Empty / Loading / Error states giữa các trang
- **Bằng chứng**: `PlaylistsPage.tsx` (`10-playlists-protected.png`) có thẻ empty state đẹp nhưng nằm đè lên nền chữ `YOUR MUSIC / YOUR WORLD` với viền mảnh; `LibraryPage` và `ServerPage` dùng nhiều kiểu banner/card khác nhau.
