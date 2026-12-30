# NOT_M07_FEATURE_FLAG_REPORT & VALUE VALIDATION PLAN (X08 + M07)

## 1. Feature Gates (`moments_mvp`, `adaptive_library_mvp`)
- **Mặc định candidate:** Cả hai cờ đều `false` (`src/shared/contracts/feature-gates.ts`, `tauri-m04` `ExperimentalGatesState`, `not-connect` `moments_mvp_enabled`, Android `MainActivity` `momentsMvpEnabled` / `adaptiveLibraryMvpEnabled`).
- **Thực thi đa tầng (6 lớp):** UI (`MomentsSheet`, `AdaptiveSourceBadge`), Routes/Menu (`np-menu-moments-btn`), Renderer hooks (`use-track-moments.ts`), Tauri/Android Bridge (`FEATURE_DISABLED`), Host HTTP API (`403 FEATURE_DISABLED`), và SQLite storage (tắt cờ không xóa dữ liệu đã lưu).
- **Kiểm thử âm tính X08:** `tests/m07-moments-and-gates.test.ts` (Windows & Android) xác nhận throw `FEATURE_DISABLED` khi tắt cờ và bật/tắt sạch sẽ.

## 2. Kế hoạch Product Validation (`NOT_M07_FEATURES_VALUE_TEST.md`)
- **Trạng thái hiện tại:** `OWNER_ONLY_VALIDATION_PENDING` (**Chưa chứng minh market demand / USP**).
- **Kế hoạch thử nghiệm 7 ngày cho Product Owner / 5–8 người thử nghiệm:**
  1. Bật cờ trong `Cài đặt -> Chẩn đoán phát nhạc -> Thử nghiệm M07 (Hồ sơ UAT cô lập)`.
  2. Đo số thao tác lưu và nhảy lại Moment so với Favorite + tua thủ công.
  3. Theo dõi tỷ lệ tự nguyện dùng lại (mục tiêu đề xuất: >= 3/5 người thử nghiệm dùng lại, >= 2 người quay lại Moment đã lưu).
  4. Kiểm tra Adaptive Library khi cùng bài có cả trên PC Host lẫn Android Local vs khác bản thu/master.
  5. Ghi nhận quyết định cuối (`BUILD` / `DEFER`) sau UAT.
