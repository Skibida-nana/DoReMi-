# UNIFIED R19 — Playback Design Refinement (R19-03 & R19-04)

## 1. Tinh chỉnh thanh Transport của Now Playing (`NowPlayingPage.tsx`)
Giữ nguyên bố cục chính được phê duyệt của Now Playing (cột trái tiêu đề + lời bài hát, cột phải artwork, spectrum tràn ngang phía trên thanh điều khiển) và chỉ tái cấu trúc thanh `now-playing-bottom-bar`:

- **Kiến trúc 3 vùng cân bằng (`h-[84px]`, CSS Grid `grid-cols-[minmax(190px,1fr)_minmax(340px,1.45fr)_minmax(210px,1fr)]`)**:
  - **Vùng trái (Track Identity)**: Thumbnail album, tên bài hát, nghệ sĩ với không gian rộng hơn để giảm cắt chữ sớm, đi kèm nút Yêu thích (`Favorite`).
  - **Vùng giữa (Primary Playback)**: Cụm `Shuffle` · `Previous` · `Play/Pause` (nút tâm điểm) · `Next` · `Playback Options` căn tâm quang học theo toàn cửa sổ, phía dưới là thanh tiến trình tuyến tính sạch kèm mốc thời gian `font-mono-tabular` chống giật layout.
  - **Vùng phải (Playback Utilities)**: `Quick EQ`, `Fade/Transition` (`PlaybackTransitionControl`), `Spectrum Toggle`, `Queue`, `Volume / Mute`, và `Fullscreen`.

## 2. Tính nhất quán hệ thống giao diện (R19-04)
- Các popover (`playback-options-menu`, `now-playing-quick-eq-popover`, `now-playing-fade-popover`, `now-playing-queue-popover`, `now-playing-more-menu`) dùng chung bề mặt `.lp-menu-surface` bán đục cao, không viền thẻ lồng thừa.
- `PlaybackTransitionControl` thay thế 4 thẻ thời lượng rời rạc bằng `SegmentedControl` thống nhất.
- Đồng bộ kích thước hit-area, icon, trạng thái hover/active/selected qua Dark Mode, Light Mode và cửa sổ Maximized (đã chụp và kiểm tra trực quan tại `qa/logs/r19-visual/03`, `04`, `08`, `09`).
