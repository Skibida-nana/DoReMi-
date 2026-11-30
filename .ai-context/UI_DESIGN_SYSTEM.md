# Hệ thống giao diện DoReMi

- Dùng React, Tailwind CSS và biến CSS từ [styles/index.css](../src/renderer/src/styles/index.css). Màu nền, chữ, viền, accent, hover và glass dùng token ngữ nghĩa. Bảng sáng/tối và preset lấy từ [theme-presets.ts](../src/renderer/src/utils/theme-presets.ts) và `ui-store.ts`. Typography dùng biến `--font-display`, `--font-sans`, `--font-lyrics` và chữ số tabular cho tiến độ.
- Tái sử dụng nút, panel, tooltip, dialog, input và toggle của màn hình hiện tại. Giữ thứ bậc khoảng cách, radius, shadow và blur theo component cùng nhóm. Giữ keyboard focus, `aria-label`, reduced motion và High Performance Mode.
- Home giữ gallery Editorial bảy thẻ, chuyển động hai chiều và Giant Typography trong `EditorialPlaylistGallery.tsx`, `HomeEditorialTypography.tsx` và `gallery-motion.ts`. Now Playing và Focus Vinyl dùng `NowPlayingPage.tsx`, `VinylTurntable.tsx` và các helper hình học. Giữ style và tốc độ Vinyl khi sửa lỗi phát Remote trong Phase 7.3.
- Kiểm tra visual regression bằng ảnh `capturePage`, đối chiếu cùng theme, viewport, fixture và màn hình. Loại artwork, thời gian, progress và chỉ số động khỏi so sánh cứng. [Manifest baseline](../qa/ui-baseline/rc9-uat-fix.3/manifest.json).

| Khu vực | Tệp chính trong `src/renderer/src` |
|---|---|
| Home | `pages/HomePage.tsx`, `components/EditorialPlaylistGallery.tsx`, `components/HomeEditorialTypography.tsx` |
| Library, Album, Artist | `pages/LibraryPage.tsx`, `pages/AlbumDetailPage.tsx`, `pages/ArtistDetailPage.tsx`, `components/LibrarySidebar.tsx` |
| Playlist, Search | `pages/PlaylistDetailPage.tsx`, `pages/SearchPage.tsx` |
| Now Playing, Focus Vinyl | `pages/NowPlayingPage.tsx`, `components/VinylTurntable.tsx` |
| Queue, Sidebar, Mini Player | `components/QueueDrawer.tsx`, `components/PlaybackQueuePanel.tsx`, `components/Sidebar.tsx`, `components/MiniPlayer.tsx` |
| Settings, Server, Profile | `pages/SettingsPage.tsx`, `pages/ServerPage.tsx`, `pages/ProfilePage.tsx` |
| About, User Guide | `features/about/AboutSection.tsx`, `features/user-guide/UserGuideSection.tsx` |
