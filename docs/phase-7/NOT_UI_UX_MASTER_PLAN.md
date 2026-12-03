# NOT_UI_UX_MASTER_PLAN.md — Kế hoạch Tổng thể Tinh chỉnh & Tái thiết kế UI/UX NỐT (Stage 01)

> **Trạng thái**: `STAGE_01_COMPLETE · DESIGN_APPROVAL_REQUIRED` · **Ngày**: 2026-12-03  
> **Phạm vi**: Research, Audit & Planning ONLY (không sửa code production, không đổi schema/audio/network/appId).  
> **Nền tảng tham chiếu**: Working tree `feature/phase-6.5-resource-power-management` (HEAD `0f9d5e8` + thay đổi RC5 chưa commit), `1.0.0-rc.9`, Electron `45.4.1`, SQLite `v10`.

---

## 1. Triết lý sản phẩm & Tuyên ngôn thiết kế

NỐT (`nốt.`) là trình phát nhạc cá nhân offline trên Windows (**Music Player First · Local First · Offline First**):
- **Less, but better** — **Preserve the identity. Improve the experience.**
- Giao diện phải lùi lại nhường chỗ cho âm nhạc, không biến thành dashboard dày đặc số liệu, thẻ, badge hay gradient trang trí dư thừa.
- Ưu tiên **Progressive Disclosure** (tiết lộ theo ngữ cảnh): mọi thành phần hiển thị phải có mục đích chức năng hoặc trải nghiệm rõ ràng.

---

## 2. Kết quả điều phối kỹ năng (Skill Orchestration)

| Kỹ năng | Vai trò trong Stage 01 | Kết quả thực tế |
|---|---|---|
| **UI/UX Pro Max** (`search.py`) | Nghiên cứu hệ thống thiết kế, contrast, accessibility & UX rules | Truy vấn `--design-system` ("desktop music player minimalist editorial"), `--domain ux` ("keyboard focus modal dropdown"). Làm rõ quy tắc contrast 4.5:1 trên cả Light/Dark, `:focus-visible`, và chống che khuất focus bởi thanh nổi (`Focus Not Obscured`). |
| **Appllama App Design Skill** | Đánh giá hành trình người dùng, tính nhất quán bề mặt & anti-slop | Áp dụng **One accent locked**, **Shape lock**, **No emoji as iconography**, **Ship full state cycles**. *Giới hạn*: Appllama MCP (`mcp.appllama.io`) không kết nối trong phiên này nên không kéo ảnh tham chiếu từ MCP; bù lại đã kiểm tra trực quan 14 ảnh runtime RC5 thực tế. |
| **Logo Design Skill** (`svg_audit.py`, `search_library.py`) | Kiểm toán SVG thương hiệu & định hướng nhận diện `nốt.` | Chạy `svg_audit.py` trên `build/brand/*.svg` (phát hiện `wordmark-light.svg` dùng `<text>` sống `FAIL`, `icon-primary-light.svg` dùng 6 màu + 2 gradient `80/100`) và `search_library.py --industry media-entertainment` (30 mẫu chuẩn ngành). |
| **Codex / Repo Inspection** | Kiểm toán mã nguồn, kiến trúc bảo vệ, test baseline & roadmap | Xác minh `lint`, `build`, `docs:sync --check`, `codecs:verify`, `smoke:electron`, `phase710-brand-glass-rc5.test.ts` (`5/5`), `phase710-accessibility-and-refinement.test.ts` (`2/2`), đối chiếu `DOREMI_UX_MASTER_SPECIFICATION.md` & `.ai-context/*`. |

---

## 3. Ba phương án chiến lược giao diện (Design Directions)

### Direction A — Editorial Minimalism *(Khuyến nghị mặc định)*
- **Triết lý**: Giao diện biên tập tĩnh lặng, lấy khoảng thở (whitespace/negative space), phân cấp typography rõ ràng và bề mặt sạch làm trung tâm.
- **Màu sắc & Bề mặt**: Giữ nền `--bg-deep`/`--bg-base` thuần khiết, giảm độ đục kính dư thừa ở các thẻ nội dung phụ; chỉ dùng glass cho lớp nổi thực sự (Mini Player, Popover, Drawer, Modal). Tương thích hoàn toàn với 6 accent preset + custom accent và Light/Dark mode.
- **Typography**: Giữ `--font-display` / `--font-sans` (`Segoe UI Variable`) và `--font-mono` (`tabular-nums`), tinh chỉnh scale tiêu đề và khoảng cách dòng cho tiếng Việt có dấu.
- **Tương thích vùng bảo vệ**: Bảo toàn 100% Editorial Playlist Gallery 7 thẻ, Giant Typography, Album Coverflow, Dual-Tone Now Playing và Focus Vinyl.
- **Ưu điểm**: Nhẹ nhất cho laptop dòng U 8 GB RAM / iGPU, độ tương phản cao nhất ở Light Mode, dễ bảo trì, ít xung đột với ảnh nền tùy chỉnh.
- **Nhược điểm**: Ít hiệu ứng "kính mờ phô diễn" hơn ở màn hình Home mặc định nếu người dùng thích phong cách glassmorphism đậm.

### Direction B — Analog Hi-Fi
- **Triết lý**: Mang cảm hứng thiết bị âm thanh hi-fi cổ điển (độ chính xác cơ học, vạch chia analog, chất liệu mờ ấm như giấy/nhôm phay) ra toàn bộ shell.
- **Màu sắc & Bề mặt**: Viền sắc nét `1px`, bề mặt mờ lì (matte), tận dụng `AnalogResourceGauge` và tông kim loại ấm (`--metallic-warm: #B89874`).
- **Ưu điểm**: Đồng điệu mạnh mẽ với Dual-Tone Now Playing & Focus Vinyl.
- **Nhược điểm**: Dễ nặng nề hoặc "kỹ thuật hóa" các màn hình duyệt nhạc nhẹ nhàng như Home/Search/Playlists nếu lạm dụng đường kẻ và đồng hồ đo.

### Direction C — Refined Editorial Glass
- **Triết lý**: Giữ hệ thống Shared Glass Material của RC5 (`--glass-opacity`, blur presets) nhưng chuẩn hóa scrim tương phản, loại bỏ glass chồng glass và thay thế toàn bộ native `<select>` bằng custom glass popover.
- **Ưu điểm**: Tận dụng tối đa hạ tầng RC5 vừa xây dựng (`AppearancePresets`, 3 thanh trượt cá nhân hóa).
- **Nhược điểm**: Trên Light Mode có ảnh nền sặc sỡ (`09-home-custom-bg-light.png`), nếu không tăng scrim hoặc độ đục bề mặt thẻ, chữ phụ (`--text-muted`) vẫn có nguy cơ tụt contrast dưới `4.5:1`.

### Khuyến nghị chính thức: **Direction A (Editorial Minimalism) làm nền tảng + Chọn lọc tinh hoa của Direction C (Refined Glass chỉ cho lớp nổi & scrim an toàn)**
- **Lý do**: Giữ trọn bản sắc hiện tại của NỐT ("trở thành phiên bản tinh tế hơn của chính mình"), đảm bảo khả năng đọc hoàn hảo ở cả Dark & Light Mode, tối ưu cho iGPU/8 GB RAM, và sửa triệt để lỗi text bleed-through dưới Mini Player & lỗi tương phản Light Mode.

---

## 4. Vùng bảo vệ bất biến (Protected Design Areas)

10 bề mặt sau **không được thay đổi bố cục, typography đặc trưng, hình học hay mô hình tương tác** nếu chưa có phê duyệt riêng của chủ dự án:
1. Editorial Playlist Gallery (`EditorialPlaylistGallery.tsx`)
2. Bố cục 7 thẻ Editorial Gallery (`gallery-motion.ts`)
3. Dual-Tone Now Playing (`NowPlayingPage.tsx`)
4. Focus Vinyl (`FocusMinimalLyrics.tsx`, `VinylTurntable.tsx`)
5. Editorial Home identity & Giant Typography (`HomeEditorialTypography.tsx`)
6. Album Coverflow (`AlbumCoverflow.tsx`, `EditorialAlbumGallery.tsx`)
7. Trình bày ảnh bìa album hiện có
8. Chuyển động đĩa than (`lp-vinyl-spin` 1.8s/vòng)
9. Hình học & hành vi cần kim (`vinyl-geometry.ts`)
10. Radial Lyrics (`focus-radial-layout.ts`)

---

## 5. Tài liệu đồng bộ trong bộ hồ sơ Stage 01

- Kiểm toán UI/UX toàn ứng dụng: [`NOT_UI_UX_AUDIT.md`](./NOT_UI_UX_AUDIT.md)
- Kiểm toán Design System: [`NOT_DESIGN_SYSTEM_AUDIT.md`](./NOT_DESIGN_SYSTEM_AUDIT.md)
- Bản đồ hành trình người dùng: [`NOT_USER_JOURNEY_MAP.md`](./NOT_USER_JOURNEY_MAP.md)
- Định hướng thương hiệu `nốt.`: [`NOT_BRAND_DIRECTION.md`](./NOT_BRAND_DIRECTION.md)
- Backlog ưu tiên P0–P3: [`NOT_UI_REDESIGN_BACKLOG.md`](./NOT_UI_REDESIGN_BACKLOG.md)
- Lộ trình triển khai 8 giai đoạn: [`NOT_UI_IMPLEMENTATION_ROADMAP.md`](./NOT_UI_IMPLEMENTATION_ROADMAP.md)
