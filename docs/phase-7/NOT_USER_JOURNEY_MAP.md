# NOT_USER_JOURNEY_MAP.md — Phân tích Hành trình Người dùng NỐT

> **Ngày**: 2026-12-03 · **Kế thừa & Mở rộng**: Bổ sung góc nhìn ma sát trải nghiệm (UX Friction) trên nền [`DOREMI_USER_JOURNEY_MAP.md`](./DOREMI_USER_JOURNEY_MAP.md) (`J01–J42`).

---

## 1. Đánh giá các hành trình cốt lõi

| Hành trình | Luồng hiện tại trong code | Ma sát / Vấn đề UX phát hiện | Hướng tinh giản đề xuất |
|---|---|---|---|
| **1. Mở app lần đầu & Thêm nhạc** | Home trống → nút `Mở Thư viện` / Sidebar → `Library` → `Thêm & Quản lý` → Modal chọn thư mục | Người mới phải qua 2–3 bước chuyển trang mới tới được nút chọn thư mục nhạc. | Giữ Home sạch, nhưng khi thư viện local = 0 bài, CTA chính trên thẻ Khám phá mở thẳng hộp thoại chọn thư mục (hoặc modal nguồn) thay vì đẩy sang tab rỗng. |
| **2. Tìm một bài hát & Tiếp tục khám phá** | `SearchPage` (gõ từ khóa) → phát 1 bài → Auto Continue cùng nguồn | Đã hoạt động tốt (Phase 6.6.7 + 7.4). Tuy nhiên khi gõ tiếng Việt hoặc đổi bộ lọc nhanh trong Library/Search, dropdown `<select>` dùng menu OS lạc tông. | Thay `<select>` bằng `CustomSelect` theo theme; giữ nguyên hành vi Auto Continue & Manual Queue. |
| **3. Duyệt Nghệ sĩ / Album & Tạo Playlist** | `LibraryPage` (6 tab + toolbar `Bộ lọc & Sắp xếp` + `Chọn nhiều` + `+ Tạo playlist`) | Thanh công cụ `LibraryPage` (`05-library-frosted.png`) có 2 hàng nút dày đặc (6 tab + 4 nút công cụ + 3 nút góc trên phải = 13 điểm bấm trước khi tới bài hát đầu tiên). | Nhóm gọn thao tác phụ vào menu `...` hoặc chỉ hiện hàng công cụ lọc khi bật; giữ `Phát tất cả` / `Ngẫu nhiên` / `Tìm nhanh` nổi bật nhất. |
| **4. Quản lý Hàng đợi phát** | Nút Queue ở Mini Player → `QueueDrawer` trượt phải; hoặc trong `NowPlayingPage` cột trái | Hoạt động mượt, có `Safe Undo` khi xóa. Cần bổ sung `scroll-padding-bottom` ở `<main>` để nút dưới cùng không bị Mini Player che. | Tăng độ đục Mini Player & thêm khoảng đệm đáy cho toàn bộ trang cuộn. |
| **5. Đọc Lyrics & Chuyển Focus Vinyl** | Mini Player / Sidebar → `NowPlayingPage` → nút `Focus Vinyl` góc trên phải | `11-now-playing-dual-tone.png` & `12-now-playing-focus-vinyl.png` chuyển đổi rất mượt và rõ ràng. | Bảo toàn nguyên trạng; chỉ theo dõi các bài instrumental / LRC đặc biệt theo `UI-BACKLOG-05`. |
| **6. Kết nối Host ↔ Client (LAN / Remote) & Khôi phục lỗi** | `ServerPage.tsx` chứa cả Overview Host, Shared Folders, Devices, Client Connect, Transport Mode & Gauges | Dù RC3 đã cải tổ theo trạng thái (`ready`/`recovery`/`onboarding`), `ServerPage.tsx` vẫn rất dài (~2000+ dòng), gộp nhiều vai trò kỹ thuật chung một trang. | Tiến tới tách rõ 2 tab hoặc 2 chế độ: **Kết nối & Nghe** (Client/Pair/Mode) và **Chia sẻ máy này** (Host/Shared/Devices), đẩy chi tiết kỹ thuật sâu vào phần *Nâng cao*. |
| **7. Chỉnh âm thanh & Cá nhân hóa giao diện** | `AudioLabPage.tsx` (EQ) tách biệt với `ProfilePage.tsx` (Theme/Accent/Background) và `SettingsPage.tsx` (7 nhóm) | Người dùng hay nhầm giữa `ProfilePage` (chỉnh Theme/Accent/Background) và `SettingsPage → Giao diện` (cũng có link sang cá nhân hóa). | Rà soát nhãn điều hướng: giữ 1 điểm chỉnh chính rõ ràng, đặt link chéo 1 chạm nhất quán, không nhân bản thanh trượt ở 2 nơi. |
| **8. Mở lại phiên nghe cũ (Session Restore)** | Phase 7.5 `session-restore.v1.json` khôi phục bài/vị trí/queue ở trạng thái `paused` | An toàn, không tự phát bất ngờ. Cần đảm bảo nếu nguồn Remote đang offline khi mở lại, thông báo trên Mini Player dễ hiểu và có nút thử kết nối lại 1 chạm. | Giữ cơ chế `paused` hiện tại; tinh chỉnh thông điệp trạng thái trên Mini Player khi nguồn chưa sẵn sàng. |

---

## 2. Nguyên tắc đơn giản hóa
- **Không xóa tính năng cần thiết**: Mọi quyền chọn nguồn, EQ, ReplayGain, Sleep Timer, Connect đều giữ nguyên.
- **Giảm số điểm nhìn đầu tiên**: Thu gọn các nút ít dùng vào Progressive Disclosure (`Bộ lọc`, `Nâng cao`), giữ tối đa 1–2 CTA chính mỗi khối.
