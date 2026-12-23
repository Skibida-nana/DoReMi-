# NOT_GITHUB_RELEASE_GUIDE.md — Quy trình Phát hành qua GitHub Releases

## 1. Cấu trúc phân phối hiện tại (IUR-03, IUR-15)

- **Repository:** `https://github.com/Skibida-nana/DoReMi-` (hiện đang ở chế độ **Public**).
- **Nếu chuyển source sang Private:** Không nhúng PAT vào NỐT; hãy tạo một repository **Public** riêng chỉ chứa GitHub Releases (ví dụ `Skibida-nana/not-releases`) và cập nhật `owner`/`repo` trong `electron-builder.yml` + `DEFAULT_GITHUB_UPDATE_FEED`.
- **Quy tắc bất biến:**
  - Không ghi đè artifact của version đã public.
  - Luôn giữ lại `.exe`, `.blockmap`, và `.yml` của các phiên bản trước để Differential Download hoạt động cho cả người dùng nhảy cóc phiên bản (Scenario E).
  - Workflow [`.github/workflows/release-windows.yml`](../../.github/workflows/release-windows.yml) **luôn tạo Draft Release**; chỉ Product Owner mới có quyền chuyển Draft → Published.

---

## 2. Quy trình tạo bản cập nhật mới (Step-by-Step)

1. **Cập nhật version trong `package.json`** theo SemVer:
   - Stable: `1.2.0` → file metadata `latest.yml`
   - Beta: `1.2.0-beta.1` → file metadata `beta.yml` (đánh dấu `Pre-release` trên GitHub)
   - Dev/Internal: `1.2.0-dev.1` → file metadata `dev.yml` (đánh dấu `Pre-release` trên GitHub)
2. **Tạo tag hoặc chạy thủ công GitHub Actions:**
   - Cách A: Push tag `git tag v1.2.0 && git push origin v1.2.0`
   - Cách B: Vào GitHub → **Actions → Release Windows (Draft) → Run workflow**, chọn channel (`stable` / `beta` / `dev`).
3. **Kiểm tra Draft Release được tạo tự động:**
   - Xác nhận đủ 5 loại artifact:
     - `NOT-<version>-x64-setup.exe`
     - `NOT-<version>-x64-setup.exe.blockmap`
     - `NOT-<version>-x64-portable.zip`
     - `latest.yml` (hoặc `beta.yml` / `dev.yml`)
     - `SHA256SUMS.txt`
4. **Kiểm tra Release Notes** (chỉ giữ nội dung an toàn, rõ ràng).
5. **Thử nghiệm trên máy nội bộ** (đặc biệt với kênh `dev`/`beta`) trước khi bấm **Publish release** cho `stable`.
