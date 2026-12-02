# Checklist Nghiệm thu Windows — Phase 6.6.7 UAT-FIX4-R2 (Machine A/B Vinyl & Playback Diagnostics)

- **Ứng viên kiểm thử**: `release/v1.0.0-rc.9-phase66-uat-fix.4-r2/`
- **Mã bản dựng (`build.buildId`)**: `phase66.7-uat-fix4-r2-20261202` (xem trực tiếp trong **Cài đặt → Giới thiệu**)
- **Tài liệu tham chiếu**: [Hướng dẫn Playback Diagnostics](../diagnostics/PLAYBACK_DIAGNOSTICS.md), [Báo cáo FIX4-R2](./PHASE_6.6.7_UAT_FIX4_R2_REPORT.md)

> Không yêu cầu thử lại toàn bộ 18 mục FIX3 và không xóa `%APPDATA%\Lossless Player`. Chỉ thực hiện theo thứ tự dưới đây.

---

## Test 1 — Profile Bình thường (Trên cả Máy A và Máy B)

1. Mở đúng bản `phase66.7-uat-fix4-r2-20261202` (vào **Cài đặt → Giới thiệu** để xác nhận đúng `Build ID`).
2. Vào **Cài đặt → Cá nhân hóa** kiểm tra: *Chế độ hiệu năng cao* **Tắt**, *Animation đĩa than* **Bật**.
3. Mở **Cài đặt → Chẩn đoán phát nhạc** (hoặc bấm nút **Mở Chẩn đoán phát nhạc** ngay ở cuối tab **Cài đặt → Phát nhạc**).
4. Bấm **Bắt đầu ghi**.
5. Phát **1 bài nhạc Local**, mở màn hình **Focus Vinyl**.
6. Để phát **10 giây** → bấm **Tạm dừng (Pause)** chờ **3 giây** → bấm **Phát tiếp (Resume)** phát tiếp **10 giây**.
7. Quay lại **Cài đặt → Chẩn đoán phát nhạc**, bấm **Dừng ghi** → **Xuất JSON**:
   - Máy A lưu: `Machine-A-Vinyl-Normal-FIX4-R2.json`
   - Máy B lưu: `Machine-B-Vinyl-Normal-FIX4-R2.json`

---

## Test 2 — Profile Sạch Độc lập trên Máy B *(Chỉ chạy nếu Test 1 đĩa vẫn đứng)*

1. Đóng DoReMi đang mở (nếu cần).
2. Chạy tệp **`Run-Vinyl-Diagnostic-Clean-Profile.cmd`** trong thư mục `release/v1.0.0-rc.9-phase66-uat-fix.4-r2/` (tự động tạo profile tạm biệt lập `--diagnostic-profile`, tuyệt đối không đụng dữ liệu `%APPDATA%\Lossless Player`).
3. Chọn phát 1 bài Local, vào **Cài đặt → Chẩn đoán phát nhạc**, ghi và xuất: `Machine-B-Vinyl-Clean-Profile-FIX4-R2.json`.

---

## Test 3 — Chế độ Tắt GPU Chẩn đoán trên Máy B *(Chỉ chạy nếu cả Test 1 và Test 2 đĩa vẫn đứng)*

1. Chạy tệp **`Run-Vinyl-Diagnostic-GPU-Off.cmd`** (`--diagnostic-profile --diagnostic-disable-gpu`).
2. Chọn phát 1 bài Local, ghi và xuất: `Machine-B-Vinyl-GPU-Off-FIX4-R2.json`.

---

## Test 4 — Smoke Bảo toàn Thành quả FIX3 & FIX4

- Bố cục vòng cung Focus Vinyl, Lyrics nhiều dòng (`Em Vẫn Cần Anh`), Auto Continue và tốc độ chuyển bài Remote (~1 giây) / độ ổn định kết nối FIX4 giữ nguyên, không phát sinh giật/kẹt mới.
